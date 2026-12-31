import { describe, expect, it, vi, beforeEach } from "vitest";
import { ref } from "vue";
import { useSearchInput } from "@/composables/useSearchInput";

describe("useSearchInput — duplicate serial in cart", () => {
	beforeEach(() => {
		globalThis.__ = (str) => str;
	});

	it("warns and clears search when scanning a serial already in the cart", () => {
		const itemStore = {
			searchTerm: "COUNT-TRANSFER-2abb338d",
			filteredItems: [],
			clearSearch: vi.fn(),
			searchByBarcode: vi.fn(),
		};
		const onItemFound = vi.fn();
		const showWarning = vi.fn();
		const cartItems = [
			{ item_code: "PHONE-1", has_serial_no: 1, serial_no: "COUNT-TRANSFER-2abb338d" },
		];

		const { searchInputRef, handleKeyDown, cleanup } = useSearchInput({
			itemStore,
			onItemFound,
			showWarning,
			isAnyDialogOpen: ref(false),
			isDesktop: false,
			getCartItems: () => cartItems,
		});
		searchInputRef.value = { value: "COUNT-TRANSFER-2abb338d", focus: vi.fn() };

		handleKeyDown({ key: "Enter", preventDefault: vi.fn() });

		expect(showWarning).toHaveBeenCalledWith("This device is already in the cart");
		expect(itemStore.clearSearch).toHaveBeenCalled();
		expect(searchInputRef.value.value).toBe("");
		expect(itemStore.searchByBarcode).not.toHaveBeenCalled();
		expect(onItemFound).not.toHaveBeenCalled();
		cleanup();
	});

	it("proceeds normally when scanning a new serial not in the cart", async () => {
		const newItem = { item_code: "PHONE-1", has_serial_no: 1, serial_no: "NEW-SERIAL-999" };
		const itemStore = {
			searchTerm: "NEW-SERIAL-999",
			filteredItems: [],
			clearSearch: vi.fn(),
			searchByBarcode: vi.fn().mockResolvedValue(newItem),
		};
		const onItemFound = vi.fn();
		const showWarning = vi.fn();
		const cartItems = [
			{ item_code: "PHONE-1", has_serial_no: 1, serial_no: "COUNT-TRANSFER-2abb338d" },
		];

		const { searchInputRef, handleKeyDown, cleanup } = useSearchInput({
			itemStore,
			onItemFound,
			showWarning,
			isAnyDialogOpen: ref(false),
			isDesktop: false,
			getCartItems: () => cartItems,
		});
		searchInputRef.value = { value: "NEW-SERIAL-999", focus: vi.fn() };

		handleKeyDown({ key: "Enter", preventDefault: vi.fn() });
		await vi.waitFor(() => expect(onItemFound).toHaveBeenCalledWith(newItem, false, "NEW-SERIAL-999"));

		expect(showWarning).not.toHaveBeenCalled();
		cleanup();
	});
});

describe("useSearchInput — Enter routing", () => {
	beforeEach(() => { globalThis.__ = (str) => str; });

	it.each([
		{ label: "visible result with scanner off", query: "widget", scanner: false, result: true },
		{ label: "exact barcode with scanner off", query: "123456789012", scanner: false, result: false },
		{ label: "unknown barcode with scanner off", query: "999999999999", scanner: false, result: false },
		{ label: "visible result with scanner on", query: "widget", scanner: true, result: true },
		{ label: "exact barcode with scanner on", query: "123456789012", scanner: true, result: false },
		{ label: "unknown barcode with scanner on", query: "999999999999", scanner: true, result: false },
	])("handles Enter on $label", async ({ query, scanner, result }) => {
		const item = { item_code: "ITEM-1" };
		const itemStore = {
			searchTerm: query,
			filteredItems: result ? [item] : [],
			clearSearch: vi.fn(),
			searchByBarcode: vi.fn().mockResolvedValue(result ? null : item),
		};
		const onItemFound = vi.fn();
		const composable = useSearchInput({
			itemStore, onItemFound, showWarning: vi.fn(), isAnyDialogOpen: ref(false),
			isDesktop: false, initialScannerEnabled: scanner,
		});
		composable.searchInputRef.value = { value: query, focus: vi.fn() };

		expect(() => composable.handleKeyDown({ key: "Enter", preventDefault: vi.fn() })).not.toThrow();
		if (result && !scanner) {
			expect(onItemFound).toHaveBeenCalledWith(item, false, query);
		} else {
			await vi.waitFor(() => expect(itemStore.searchByBarcode).toHaveBeenCalledWith(query));
		}
		composable.cleanup();
	});
});
