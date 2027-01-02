import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";

const mocks = vi.hoisted(() => ({
	call: vi.fn(),
	searchCachedItems: vi.fn(),
}));

vi.mock("@/utils/apiWrapper", () => ({ call: mocks.call }));
vi.mock("@/utils/offline", () => ({ isOffline: () => false }));
vi.mock("@/utils/offline/workerClient", () => ({
	offlineWorker: {
		searchCachedItems: mocks.searchCachedItems,
		searchCachedItemsByGroup: vi.fn().mockResolvedValue([]),
		searchCachedItemsByBrand: vi.fn().mockResolvedValue([]),
		cacheItems: vi.fn().mockResolvedValue(undefined),
		getCacheStats: vi.fn().mockResolvedValue({ items: 0, cacheReady: false }),
		setShowVariantsAsItems: vi.fn(),
		removeItemsByGroups: vi.fn(),
		clearItemsCache: vi.fn(),
	},
}));
vi.mock("@/utils/offline/items", () => ({ updateItemBatchSerialData: vi.fn() }));
vi.mock("@/utils/offline/barcodeLookup", () => ({ findCachedBarcodeItem: vi.fn() }));
vi.mock("@/utils/performanceConfig", () => ({ performanceConfig: { get: () => 20 } }));
vi.mock("@/utils/logger", () => ({
	logger: {
		create: () => ({
			info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), success: vi.fn(),
		}),
	},
}));
vi.mock("frappe-ui", () => ({
	createResource: () => ({ reload: vi.fn(), data: null, loading: false }),
}));
vi.mock("../stock", () => ({ useStockStore: () => ({ init: vi.fn(), reserve: vi.fn(), applyUpdates: vi.fn(), refresh: vi.fn(), refreshFromServer: vi.fn() }) }));
vi.mock("../posSettings", () => ({ usePOSSettingsStore: () => ({ showVariantsAsItems: false }) }));
vi.mock("../posShift", () => ({ usePOSShiftStore: () => ({ profileWarehouse: null }) }));
vi.mock("@/composables/useRealtimePosProfile", () => ({ useRealtimePosProfile: () => ({ onPosProfileUpdate: vi.fn() }) }));

const metreItem = {
	item_code: "FABRIC-1",
	item_name: "قماش",
	uom: "Meter",
	stock_uom: "Meter",
	uom_whole_map: { Meter: 0 },
	actual_qty: 10,
};

async function freshStoreAndRules() {
	vi.resetModules();
	const { useItemSearchStore } = await import("../itemSearch");
	const quantity = await import("@/utils/quantity");
	const store = useItemSearchStore();
	store.posProfile = "Test POS";
	return { store, quantity };
}

beforeEach(() => {
	setActivePinia(createPinia());
	localStorage.clear();
	mocks.call.mockReset();
	mocks.searchCachedItems.mockReset();
});

describe("unit rules taught by the item search store", () => {
	it("never learns a rule from cached items", async () => {
		const { store, quantity } = await freshStoreAndRules();
		store.cacheReady = true;
		mocks.searchCachedItems.mockResolvedValue([metreItem]);

		await store.fetchPage(2);

		expect(quantity.uomMustBeWhole({ uom: "Meter" })).toBe(true);
	});

	it("learns the rule from server items", async () => {
		const { store, quantity } = await freshStoreAndRules();
		store.cacheReady = false;
		mocks.searchCachedItems.mockResolvedValue([]);
		mocks.call.mockResolvedValue({ message: [metreItem] });

		await store.fetchPage(1);

		expect(quantity.uomMustBeWhole({ uom: "Meter" })).toBe(false);
	});
});
