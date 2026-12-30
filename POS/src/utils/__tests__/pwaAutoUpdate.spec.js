import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setReloadDeferred, startPwaAutoUpdate } from "../pwaAutoUpdate";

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

	it("does not loop when session storage is blocked", async () => {
		vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
		respond("200");
		await start();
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
