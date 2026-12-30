import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setReloadDeferred, startPwaAutoUpdate } from "../pwaAutoUpdate";
import posSaleSource from "../../pages/POSSale.vue?raw";

// Execute the real checkout handler with controlled stores, without mounting
// POSSale's unrelated dialogs, initialization, sockets, and background workers.
function checkoutHandler(dependencies) {
	const start = posSaleSource.indexOf("async function handlePaymentCompleted(");
	const end = posSaleSource.indexOf("\nfunction handleClearCart(", start);
	return new Function(...Object.keys(dependencies), `
		let editingOfflineContext = null;
		let previousCartHash = "";
		${posSaleSource.slice(start, end)}
		return handlePaymentCompleted;
	`)(...Object.values(dependencies));
}

describe("PWA automatic updates", () => {
	let sw, reg, reload, updater, fetchMock, cacheDelete, idbDelete;
	const respond = (version) => fetchMock.mockResolvedValue({ ok: true, json: async () => ({ version }) });
	const start = async () => {
		updater = startPwaAutoUpdate({ buildVersion: "100", reload });
		await updater.ready;
	};
	beforeEach(() => {
		vi.useFakeTimers();
		sessionStorage.clear();
		setReloadDeferred(false);
		sw = new EventTarget();
		sw.controller = { scriptURL: "https://pos.test/pos-sw.js" };
		reg = { scope: "https://pos.test/", active: sw.controller, update: vi.fn().mockResolvedValue() };
		sw.register = vi.fn().mockResolvedValue(reg);
		sw.getRegistrations = vi.fn().mockResolvedValue([reg]);
		vi.stubGlobal("navigator", { serviceWorker: sw, onLine: true });
		fetchMock = vi.fn();
		respond("100");
		vi.stubGlobal("fetch", fetchMock);
		cacheDelete = vi.fn().mockResolvedValue(true);
		vi.stubGlobal("caches", {
			keys: vi.fn().mockResolvedValue([
				"pos-assets-cache", "workbox-precache-v1-https://pos.test/assets/pos_next/pos/",
				"workbox-precache-v2-https://pos.test/", "workbox-precache-v2-https://pos.test/other-app/",
				"api-cache", "offline-sales", "product-images-cache",
			]),
			delete: cacheDelete,
		});
		idbDelete = vi.fn();
		vi.stubGlobal("indexedDB", { deleteDatabase: idbDelete });
		vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
		reload = vi.fn();
	});
	afterEach(() => {
		updater?.cleanup();
		updater = undefined;
		setReloadDeferred(false);
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});
	it("updates all registrations, deletes only obsolete static caches, and reloads once per target", async () => {
		const assetReg = {
			scope: "https://pos.test/assets/pos_next/pos/",
			active: { scriptURL: "https://pos.test/assets/pos_next/pos/sw.js" },
			update: vi.fn().mockResolvedValue(),
		};
		sw.getRegistrations.mockResolvedValue([reg, assetReg]);
		caches.keys.mockResolvedValue([
			"pos-assets-cache", "workbox-precache-v1-https://pos.test/assets/pos_next/pos/",
			"workbox-precache-v2-https://pos.test/assets/pos_next/pos/", "api-cache", "offline-sales",
		]);
		respond("200");
		await start();
		expect(reg.update).toHaveBeenCalledOnce();
		expect(assetReg.update).toHaveBeenCalledOnce();
		expect(sw.register).toHaveBeenCalledWith("https://pos.test/pos-sw.js", {
			scope: "https://pos.test/", updateViaCache: "none",
		});
		expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/version.json\?t=\d+$/), { cache: "no-store" });
		expect(cacheDelete.mock.calls.map(([name]) => name)).toEqual([
			"pos-assets-cache", "workbox-precache-v1-https://pos.test/assets/pos_next/pos/",
		]);
		expect(idbDelete).not.toHaveBeenCalled();
		expect(sessionStorage.getItem("pwa-reloaded-version:200")).toBe("1");
		expect(reload).toHaveBeenCalledOnce();
		await updater.checkForUpdates();
		expect(reload).toHaveBeenCalledOnce();
		expect(cacheDelete).toHaveBeenCalledTimes(2);
	});
	it.each(["100", "99"])("does not reload or clear caches for current/older version %s", async (version) => {
		respond(version);
		await start();
		expect(reload).not.toHaveBeenCalled();
		expect(cacheDelete).not.toHaveBeenCalled();
	});
	it("does not loop when the server keeps returning an already reloaded version", async () => {
		sessionStorage.setItem("pwa-reloaded-version:200", "1");
		fetchMock.mockResolvedValue({ ok: true, json: async () => ({ buildVersion: "200" }) });
		await start();
		await updater.checkForUpdates();
		expect(reload).not.toHaveBeenCalled();
		expect(cacheDelete).not.toHaveBeenCalled();
	});
	it("reloads only once on controller replacement", async () => {
		await start();
		sw.dispatchEvent(new Event("controllerchange"));
		sw.dispatchEvent(new Event("controllerchange"));
		expect(reload).toHaveBeenCalledOnce();
		expect(sessionStorage.getItem("pwa-reloaded-version:100")).toBe("1");
	});
	it.each(["100", "200"])("does not reload again for late activation after version reload (boot %s)", async (buildVersion) => {
		respond("200");
		await start();
		expect(reload).toHaveBeenCalledOnce();
		// A real reload creates a fresh updater; keep sessionStorage as the browser does.
		updater.cleanup();
		updater = startPwaAutoUpdate({ buildVersion, reload });
		await updater.ready;
		sw.dispatchEvent(new Event("controllerchange"));
		sw.dispatchEvent(new Event("controllerchange"));
		expect(reload).toHaveBeenCalledOnce();
	});
	it("guards late activation with the current build when version.json is unavailable", async () => {
		respond("200");
		await start();
		updater.cleanup();
		fetchMock.mockRejectedValue(new Error("unavailable"));
		updater = startPwaAutoUpdate({ buildVersion: "200", reload });
		await updater.ready;
		sw.dispatchEvent(new Event("controllerchange"));
		expect(reload).toHaveBeenCalledOnce();
	});
	it.each(["100", ""])("persists controller-only reload guards across page boots (build %s)", async (buildVersion) => {
		fetchMock.mockRejectedValue(new Error("unavailable"));
		for (let boot = 0; boot < 2; boot++) {
			updater?.cleanup();
			updater = startPwaAutoUpdate({ buildVersion, reload });
			await updater.ready;
			sw.dispatchEvent(new Event("controllerchange"));
		}
		expect(reload).toHaveBeenCalledOnce();
		expect(sessionStorage.getItem(`pwa-reloaded-version:${buildVersion || "unknown-build"}`)).toBe("1");
	});
	it("uses the detected version when activation arrives during an update check", async () => {
		sw.register.mockImplementation(async () => {
			sw.dispatchEvent(new Event("controllerchange"));
			return reg;
		});
		// Only trigger during the check, after initial registration finishes.
		sw.register.mockResolvedValueOnce(reg);
		respond("200");
		await start();
		expect(reload).toHaveBeenCalledOnce();
		expect(sessionStorage.getItem("pwa-reloaded-version:200")).toBe("1");
		expect(sessionStorage.getItem("pwa-reloaded-version:100")).toBeNull();
	});
	it("does not fall back to the cached build key when controllerchange races a reloaded target", async () => {
		sessionStorage.setItem("pwa-reloaded-version:200", "1");
		let finishVersion;
		fetchMock.mockReturnValue(new Promise((resolve) => {
			finishVersion = () => resolve({ ok: true, json: async () => ({ version: "200" }) });
		}));
		updater = startPwaAutoUpdate({ buildVersion: "100", reload });
		await Promise.resolve();
		await Promise.resolve();
		sw.dispatchEvent(new Event("controllerchange"));
		finishVersion();
		await updater.ready;
		await Promise.resolve();
		expect(reload).not.toHaveBeenCalled();
		expect(sessionStorage.getItem("pwa-reloaded-version:100")).toBeNull();
	});
	it("does not reload on first install but reloads on a subsequent replacement", async () => {
		sw.controller = null;
		await start();
		sw.controller = reg.active;
		sw.dispatchEvent(new Event("controllerchange"));
		expect(reload).not.toHaveBeenCalled();
		sw.dispatchEvent(new Event("controllerchange"));
		expect(reload).toHaveBeenCalledOnce();
	});
	it.each(["version", "controller"])("defers a %s reload until checkout is finished", async (trigger) => {
		setReloadDeferred(true);
		if (trigger === "version") respond("200");
		await start();
		if (trigger === "controller") sw.dispatchEvent(new Event("controllerchange"));
		expect(reload).not.toHaveBeenCalled();
		expect(sessionStorage.getItem("pwa-reloaded-version:200")).toBeNull();
		setReloadDeferred(false);
		expect(reload).toHaveBeenCalledOnce();
	});
	it("waits for all overlapping checkout operations before reloading", async () => {
		setReloadDeferred(true);
		setReloadDeferred(true);
		respond("200");
		await start();
		setReloadDeferred(false);
		expect(reload).not.toHaveBeenCalled();
		setReloadDeferred(false);
		expect(reload).toHaveBeenCalledOnce();
	});
	it.each(["online", "offline", "failure"])("holds updates through real %s submission and result handling", async (mode) => {
		let finishSave, finishPrint;
		const save = new Promise((resolve, reject) => {
			finishSave = mode === "failure" ? () => reject(new Error("submit failed")) : resolve;
		});
		const print = new Promise((resolve) => { finishPrint = resolve; });
		const printInvoice = vi.fn(() => print);
		const showError = vi.fn();
		const clearCart = vi.fn();
		const checkout = checkoutHandler({
			setReloadDeferred,
			cartStore: {
				customer: "Customer", invoiceItems: [], grandTotal: 10,
				submitInvoice: () => save, formatItemsForSubmission: () => [], clearCart,
			},
			shiftStore: { autoPrintEnabled: true },
			offlineStore: { isOffline: mode === "offline", saveInvoiceOffline: () => save },
			uiStore: { clearLastOfflinePrintDoc: vi.fn(), setLastOfflinePrintDoc: vi.fn(), showError },
			posSettingsStore: {},
			mobileCartSheetRef: { value: null },
			tabAfterSale: () => null,
			stockStore: { refresh: async () => {} },
			loadInvoiceHistoryData: async () => {},
			cacheOfflineReceiptPayload: vi.fn(),
			handlePrintInvoice: printInvoice,
			shortInvoiceNo: (name) => name,
			showSuccess: vi.fn(), showWarning: vi.fn(),
			showError: vi.fn(),
			parseError: () => ({ type: "error", message: "submit failed" }),
			log: { error: vi.fn() },
			__: (text) => text,
		});
		await start();
		const submission = checkout({ payments: [], paid_amount: 10 });
		respond("200");
		await updater.checkForUpdates();
		sw.dispatchEvent(new Event("controllerchange"));
		expect(reload).not.toHaveBeenCalled();
		finishSave({ name: "INV-1", offline_id: "pos_offline_1", grand_total: 10 });
		// Let result handling reach its pending print, still inside checkout.
		await Promise.resolve();
		if (mode !== "failure") {
			expect(printInvoice).toHaveBeenCalledOnce();
			expect(clearCart).toHaveBeenCalledOnce();
			expect(reload).not.toHaveBeenCalled();
			finishPrint();
		}
		await submission;
		if (mode === "failure") expect(showError).toHaveBeenCalledOnce();
		expect(reload).toHaveBeenCalledOnce();
		expect(sessionStorage.getItem("pwa-reloaded-version:200")).toBe("1");
	});
	it("does not fetch or reload offline", async () => {
		navigator.onLine = false;
		await start();
		expect(fetchMock).not.toHaveBeenCalled();
		expect(reload).not.toHaveBeenCalled();
	});
	it("silently handles failed fetches and worker operations", async () => {
		fetchMock.mockRejectedValue(new Error("offline"));
		sw.register.mockRejectedValue(new Error("blocked"));
		sw.getRegistrations.mockRejectedValue(new Error("blocked"));
		await start();
		await expect(updater.checkForUpdates()).resolves.toBeUndefined();
		expect(reload).not.toHaveBeenCalled();
	});
	it("still updates workers when changing registration options fails", async () => {
		sw.register.mockRejectedValue(new Error("blocked"));
		respond("200");
		await start();
		expect(reg.update).toHaveBeenCalledOnce();
		expect(reload).toHaveBeenCalledOnce();
	});
	it("preserves unrelated workers' registration settings", async () => {
		reg.active = { scriptURL: "https://pos.test/other-app/module-worker.js" };
		await start();
		expect(sw.register).toHaveBeenCalledTimes(1);
		expect(reg.update).toHaveBeenCalledOnce();
	});
	it("works without service worker support", async () => {
		delete navigator.serviceWorker;
		await start();
		expect(fetchMock).toHaveBeenCalledOnce();
		expect(reload).not.toHaveBeenCalled();
	});

	it.each(["version", "controller"])("does not loop on %s updates when session storage is blocked", async (trigger) => {
		vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
		if (trigger === "version") respond("200");
		await start();
		if (trigger === "controller") sw.dispatchEvent(new Event("controllerchange"));
		await updater.checkForUpdates();
		expect(reload).not.toHaveBeenCalled();
	});
	it("handles cache storage failures without interrupting an update", async () => {
		caches.keys.mockRejectedValue(new Error("blocked"));
		respond("200");
		await start();
		expect(reload).toHaveBeenCalledOnce();
	});
	it("checks on visible, online and five minute timer, and removes all hooks on cleanup", async () => {
		await start();
		expect(sw.register).toHaveBeenCalledWith("/assets/pos_next/pos/sw.js", {
			scope: "/assets/pos_next/pos/", updateViaCache: "none",
		});
		fetchMock.mockClear();
		document.dispatchEvent(new Event("visibilitychange"));
		await updater.checkForUpdates();
		window.dispatchEvent(new Event("online"));
		await updater.checkForUpdates();
		await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
		expect(fetchMock).toHaveBeenCalledTimes(3);
		vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
		document.dispatchEvent(new Event("visibilitychange"));
		await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
		expect(fetchMock).toHaveBeenCalledTimes(3);
		updater.cleanup();
		vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
		document.dispatchEvent(new Event("visibilitychange"));
		window.dispatchEvent(new Event("online"));
		sw.dispatchEvent(new Event("controllerchange"));
		await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
		expect(fetchMock).toHaveBeenCalledTimes(3);
		expect(reload).not.toHaveBeenCalled();
		expect(vi.getTimerCount()).toBe(0);
	});
});
