import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { setReloadDeferred, startPwaAutoUpdate } from "@/utils/pwaAutoUpdate";

const mocks = vi.hoisted(() => ({
	subscriber: null,
	syncOfflineInvoices: vi.fn(),
	isOffline: true,
}));

vi.mock("@/utils/offline", () => ({
	cacheCustomersFromServer: vi.fn(), cachePaymentMethodsFromServer: vi.fn(),
	cacheSalesPersonsFromServer: vi.fn(), syncOfflineInvoices: mocks.syncOfflineInvoices,
	cacheInvoiceHistory: vi.fn(), cacheUnpaidInvoices: vi.fn(), cacheUnpaidSummary: vi.fn(),
}));
vi.mock("@/utils/offline/offlineState", () => ({
	offlineState: {
		get isOffline() { return mocks.isOffline; },
		getConnectionQuality: () => ({}),
		subscribe: (callback) => { mocks.subscriber = callback; },
	},
}));
vi.mock("@/utils/offline/workerClient", () => ({
	offlineWorker: { getOfflineInvoiceCount: vi.fn().mockResolvedValue(0) },
}));
vi.mock("@/utils/apiWrapper", () => ({ call: vi.fn() }));
vi.mock("@/utils/logger", () => ({ logger: { create: () => ({ info() {}, error() {}, debug() {} }) } }));
vi.mock("@/utils/offlineLabel", () => ({ getSyncedToastCount: () => 0 }));
vi.mock("@/composables/useToast", () => ({ useToast: () => ({ showSuccess() {}, showError() {}, showWarning() {} }) }));

describe("POS sync reload deferral", () => {
	let updater, reload, sw;
	beforeEach(() => {
		setActivePinia(createPinia());
		mocks.subscriber = null;
		mocks.isOffline = true;
		mocks.syncOfflineInvoices.mockReset();
		setReloadDeferred(false);
		reload = vi.fn();
		sw = new EventTarget();
		sw.controller = { scriptURL: "https://pos.test/sw.js" };
		sw.register = vi.fn().mockResolvedValue({ update: vi.fn() });
		sw.getRegistrations = vi.fn().mockResolvedValue([]);
		vi.stubGlobal("navigator", { serviceWorker: sw, onLine: true });
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ version: "100" }) }));
	});
	afterEach(() => {
		updater?.cleanup();
		updater = undefined;
		setReloadDeferred(false);
		vi.unstubAllGlobals();
	});
	it("holds a controller reload until reconnect syncPending finishes", async () => {
		let finishSync;
		mocks.syncOfflineInvoices.mockReturnValue(new Promise((resolve) => { finishSync = resolve; }));
		updater = startPwaAutoUpdate({ buildVersion: "100", reload });
		await updater.ready;
		const { usePOSSyncStore } = await import("@/stores/posSync");
		usePOSSyncStore();
		const reconnect = mocks.subscriber({ isOffline: false, quality: {} });
		sw.dispatchEvent(new Event("controllerchange"));
		expect(reload).not.toHaveBeenCalled();
		finishSync({ success: 0, failed: 0, errors: [] });
		await reconnect;
		expect(reload).toHaveBeenCalledOnce();
	});
	it("syncs queued invoices when the POS store starts already online", async () => {
		mocks.isOffline = false;
		mocks.syncOfflineInvoices.mockResolvedValue({ success: 1, failed: 0, errors: [] });
		const { usePOSSyncStore } = await import("@/stores/posSync");
		usePOSSyncStore();
		await vi.waitFor(() => expect(mocks.syncOfflineInvoices).toHaveBeenCalledOnce());
	});
});
