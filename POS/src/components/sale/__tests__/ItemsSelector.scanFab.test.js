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
import { useItemSearchStore } from "@/stores/itemSearch";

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
			company: ref("Main Store"),
		})),
	};
});

describe("ItemsSelector phone camera/scan FAB", () => {
	let wrapper;
	let pinia;
	let uiStore;

	beforeEach(() => {
		document.documentElement.dir = "rtl";
		pinia = createPinia();
		setActivePinia(pinia);
		uiStore = usePOSUIStore();
		uiStore.resetAllDialogs();
		uiStore.showShortcutsDialog = false;
		uiStore.setMobileTab("items");
		uiStore.setWindowWidth(390);
	});

	it("shortens the search placeholder only below the sm breakpoint", async () => {
		const w = mountSelector();
		const input = w.find("#item-search");
		expect(input.attributes("placeholder")).toBe("Search or scan a barcode");
		uiStore.setWindowWidth(1280);
		await nextTick();
		expect(input.attributes("placeholder")).toBe(
			"Search by item code, name, item group or scan barcode",
		);
	});

	afterEach(() => {
		uiStore?.resetAllDialogs();
		wrapper?.unmount();
		wrapper = null;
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
		expect(fab.classes()).toContain("bottom-[calc(var(--pos-footer-h,24px)+env(safe-area-inset-bottom)+76px)]");
		expect(fab.classes()).toContain("md:bottom-[calc(1rem+env(safe-area-inset-bottom,0px))]");
		expect(fab.classes()).toContain("right-4");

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

	it("opens the camera scanner, decodes a barcode, and releases camera tracks on close", async () => {
		const w = mountSelector();
		const itemStore = useItemSearchStore();
		const barcodeLookup = vi.spyOn(itemStore, "searchByBarcode");
		const track = { stop: vi.fn() };
		const stream = { getTracks: () => [track] };
		Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: vi.fn().mockResolvedValue(stream) } });
		let detect;
		let frameCallback;
		window.BarcodeDetector = class { constructor() { detect = vi.fn().mockResolvedValue([{ rawValue: "123456" }]); } detect(...args) { return detect(...args); } };
		window.requestAnimationFrame = vi.fn((callback) => { frameCallback = callback; return 1; });
		window.cancelAnimationFrame = vi.fn();
		vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
		const fab = w.find('button[aria-label="Scan with camera"]');
		await fab.trigger("click");
		await nextTick();
		expect(w.find('[data-testid="camera-scanner"]').exists()).toBe(true);
		frameCallback();
		await vi.waitFor(() => expect(barcodeLookup).toHaveBeenCalledWith("123456"));
		expect(track.stop).toHaveBeenCalledOnce();
		expect(w.find('[data-testid="camera-scanner"]').exists()).toBe(false);
	});

	it("releases active camera tracks when unmounted", async () => {
		const track = { stop: vi.fn() };
		Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [track] }) } });
		window.BarcodeDetector = class { detect = vi.fn().mockResolvedValue([]); };
		window.requestAnimationFrame = vi.fn(() => 1);
		vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
		const w = mountSelector();
		await w.find('[data-testid="phone-camera-scan-fab"]').trigger("click");
		await nextTick();
		w.unmount();
		expect(track.stop).toHaveBeenCalledOnce();
	});

	it("stops a stream that resolves for an obsolete open-close-reopen session", async () => {
		let resolveFirst;
		const firstStreamTrack = { stop: vi.fn() };
		const secondTrack = { stop: vi.fn() };
		const firstStream = { getTracks: () => [firstStreamTrack] };
		const secondStream = { getTracks: () => [secondTrack] };
		const getUserMedia = vi.fn()
			.mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }))
			.mockResolvedValueOnce(secondStream);
		Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
		window.BarcodeDetector = class { detect = vi.fn().mockResolvedValue([]); };
		window.requestAnimationFrame = vi.fn(() => 1);
		window.cancelAnimationFrame = vi.fn();
		vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
		const w = mountSelector();
		const fab = w.find('button[aria-label="Scan with camera"]');
		await fab.trigger("click");
		await w.find('[data-testid="camera-close"]').trigger("click");
		await fab.trigger("click");
		await nextTick();
		resolveFirst(firstStream);
		await vi.waitFor(() => expect(firstStreamTrack.stop).toHaveBeenCalledOnce());
		expect(getUserMedia).toHaveBeenCalledTimes(2);
		expect(w.find('[data-testid="camera-scanner"]').exists()).toBe(true);
	});

	it("ignores a barcode decode that resolves after the camera closes", async () => {
		let resolveDetect;
		const itemStore = useItemSearchStore();
		const barcodeLookup = vi.spyOn(itemStore, "searchByBarcode");
		const track = { stop: vi.fn() };
		Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [track] }) } });
		window.BarcodeDetector = class { detect = vi.fn(() => new Promise((resolve) => { resolveDetect = resolve; })); };
		let frameCallback;
		window.requestAnimationFrame = vi.fn((callback) => { frameCallback = callback; return 1; });
		window.cancelAnimationFrame = vi.fn();
		vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
		const w = mountSelector();
		await w.find('[data-testid="phone-camera-scan-fab"]').trigger("click");
		await nextTick();
		frameCallback();
		await vi.waitFor(() => expect(resolveDetect).toBeTypeOf("function"));
		await w.find('[data-testid="camera-close"]').trigger("click");
		resolveDetect([{ rawValue: "123456" }]);
		await nextTick();
		expect(barcodeLookup).not.toHaveBeenCalled();
		expect(w.emitted("item-selected")).toBeUndefined();
	});

	it("keeps the FAB in a consistent right thumb position in RTL", () => {
		const w = mountSelector();
		const fab = w.find('button[aria-label="Scan with camera"]');

		expect(fab.exists()).toBe(true);
		expect(fab.classes()).toContain("right-4");
	});
});
