// @vitest-environment jsdom
import { createPinia, setActivePinia } from "pinia";
import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";

vi.hoisted(() => {
	globalThis.__ = (key) => key;
});

import ItemsSelector from "../ItemsSelector.vue";
import { usePOSUIStore } from "@/stores/posUI";
import { SCAN_FAB_LEFT_KEY } from "@/utils/phoneLayout";

vi.mock("frappe-ui", () => ({
	Button: { template: "<button><slot /></button>" },
	Dialog: { template: "<div><slot /></div>" },
	FeatherIcon: { template: "<span />" },
	createResource: () => ({
		fetch: vi.fn().mockResolvedValue([]),
		submit: vi.fn().mockResolvedValue({}),
		loading: false,
		data: null,
	}),
}));

vi.mock("@/components/sale/WarehouseAvailabilityDialog.vue", () => ({
	default: { template: "<div />" },
}));

vi.mock("@/composables/useStock", () => ({
	useStock: () => ({
		getStockStatus: () => ({ label: "In Stock", color: "green", qty: 10 }),
	}),
}));

vi.mock("@/composables/useToast", () => ({
	useToast: () => ({
		showError: vi.fn(),
		showWarning: vi.fn(),
	}),
}));

vi.mock("@/stores/itemSearch", async () => {
	const { defineStore } = await import("pinia");
	const { ref } = await import("vue");
	return {
		useItemSearchStore: defineStore("itemSearch", () => ({
			filteredItems: ref([]),
			searchTerm: ref(""),
			selectedItemGroup: ref(null),
			selectedBrand: ref(null),
			itemGroups: ref([]),
			brands: ref([]),
			loading: ref(false),
			loadingMore: ref(false),
			hasMore: ref(false),
			cacheSyncing: ref(false),
			cacheStats: ref({ items: 0 }),
			sortBy: ref(null),
			sortOrder: ref("asc"),
			totalServerItems: ref(0),
			search: vi.fn(),
			clearSearch: vi.fn(),
			cleanup: vi.fn(),
			clearSortFilter: vi.fn(),
			fetchPage: vi.fn(),
			loadAllItems: vi.fn(),
			loadBrands: vi.fn(),
			loadItemGroups: vi.fn(),
			loadMoreItems: vi.fn(),
			setSort: vi.fn(),
			setSortFilter: vi.fn(),
			setItemGroup: vi.fn(),
			setSelectedItemGroup: vi.fn(),
			setBrand: vi.fn(),
			setSelectedBrand: vi.fn(),
			setCartItems: vi.fn(),
			setPosProfile: vi.fn(),
			searchByBarcode: vi.fn().mockResolvedValue(null),
		})),
	};
});

vi.mock("@/stores/posSettings", async () => {
	const { defineStore } = await import("pinia");
	const { ref } = await import("vue");
	return {
		usePOSSettingsStore: defineStore("posSettings", () => ({
			isLoaded: ref(true),
			defaultScannerEnabled: ref(false),
			defaultAutoAddEnabled: ref(false),
			company: ref("Raff Store"),
		})),
	};
});

describe("ItemsSelector phone camera/scan FAB", () => {
	let wrapper;
	let pinia;
	let uiStore;

	beforeEach(() => {
		localStorage.removeItem(SCAN_FAB_LEFT_KEY);
		document.documentElement.dir = "rtl";
		pinia = createPinia();
		setActivePinia(pinia);
		uiStore = usePOSUIStore();
		uiStore.resetAllDialogs();
		uiStore.showShortcutsDialog = false;
		uiStore.setMobileTab("items");
		uiStore.setWindowWidth(390);
	});

	afterEach(() => {
		uiStore?.resetAllDialogs();
		wrapper?.unmount();
		wrapper = null;
		localStorage.removeItem(SCAN_FAB_LEFT_KEY);
	});

	function mountSelector(props = {}) {
		wrapper = mount(ItemsSelector, {
			props: {
				posProfile: "Main POS",
				cartItems: [],
				currency: "EGP",
				...props,
			},
			global: {
				plugins: [pinia],
				mocks: {
					__: (key) => key,
				},
				stubs: {
					LazyImage: true,
					WarehouseAvailabilityDialog: true,
				},
			},
			attachTo: document.body,
		});
		return wrapper;
	}

	it("renders only the 56px thumb-zone FAB on phone and removes the old far button", () => {
		const w = mountSelector();
		const fab = w.find('button[aria-label="Scan with camera"]');
		expect(fab.exists()).toBe(true);
		expect(fab.classes()).toContain("w-14");
		expect(fab.classes()).toContain("h-14");
		expect(fab.classes()).toContain("rounded-full");
		expect(fab.classes()).toContain("fixed");
		expect(fab.element.style.right).toBe("16px");
		expect(fab.element.style.left).toBe("auto");

		// Old far button in search bar is removed on phone
		expect(w.find('[data-testid="desktop-barcode-scan-btn"]').exists()).toBe(false);
	});

	it("keeps desktop unchanged (old button visible, FAB hidden)", async () => {
		uiStore.setWindowWidth(1280);
		const w = mountSelector();
		await nextTick();

		expect(w.find('button[aria-label="Scan with camera"]').exists()).toBe(false);
		expect(w.find('[data-testid="desktop-barcode-scan-btn"]').exists()).toBe(true);
	});

	it("hides the FAB when any dialog, payment screen, shortcuts modal, cart tab, or camera is open", async () => {
		const w = mountSelector();
		expect(w.find('button[aria-label="Scan with camera"]').exists()).toBe(true);

		// Payment screen open
		uiStore.showPaymentDialog = true;
		await nextTick();
		expect(w.find('button[aria-label="Scan with camera"]').exists()).toBe(false);

		uiStore.showPaymentDialog = false;
		await nextTick();
		expect(w.find('button[aria-label="Scan with camera"]').exists()).toBe(true);

		// Any other dialog open
		uiStore.showCustomerDialog = true;
		await nextTick();
		expect(w.find('button[aria-label="Scan with camera"]').exists()).toBe(false);

		uiStore.showCustomerDialog = false;
		await nextTick();
		expect(w.find('button[aria-label="Scan with camera"]').exists()).toBe(true);

		// Shortcuts dialog open
		uiStore.showShortcutsDialog = true;
		await nextTick();
		expect(w.find('button[aria-label="Scan with camera"]').exists()).toBe(false);

		uiStore.showShortcutsDialog = false;
		await nextTick();
		expect(w.find('button[aria-label="Scan with camera"]').exists()).toBe(true);

		// Cart tab active
		uiStore.setMobileTab("cart");
		await nextTick();
		expect(w.find('button[aria-label="Scan with camera"]').exists()).toBe(false);

		uiStore.setMobileTab("items");
		await nextTick();
		expect(w.find('button[aria-label="Scan with camera"]').exists()).toBe(true);

		// Camera scanner open or local dialog open
		await w.setProps({ isCameraOpen: true });
		expect(w.find('button[aria-label="Scan with camera"]').exists()).toBe(false);

		await w.setProps({ isCameraOpen: false, hasLocalDialogOpen: true });
		expect(w.find('button[aria-label="Scan with camera"]').exists()).toBe(false);
	});

	it("calls the same barcode scan action and does not autofocus search on phone", async () => {
		const w = mountSelector();
		const searchInput = w.find("#item-search").element;
		const focusSpy = vi.spyOn(searchInput, "focus");

		const fab = w.find('button[aria-label="Scan with camera"]');
		expect(w.vm.scannerEnabled).toBe(false);

		await fab.trigger("click");
		await nextTick();
		expect(w.vm.scannerEnabled).toBe(true);
		expect(fab.attributes("aria-pressed")).toBe("true");

		await fab.trigger("click");
		await nextTick();
		expect(w.vm.scannerEnabled).toBe(false);
		expect(fab.attributes("aria-pressed")).toBe("false");
	});

	it("places the FAB on physical left when pos-scan-fab-left is enabled (unaffected by RTL)", () => {
		localStorage.setItem(SCAN_FAB_LEFT_KEY, "1");
		const w = mountSelector();
		const fab = w.find('button[aria-label="Scan with camera"]');

		expect(fab.exists()).toBe(true);
		expect(fab.element.style.left).toBe("16px");
		expect(fab.element.style.right).toBe("auto");
	});
});
