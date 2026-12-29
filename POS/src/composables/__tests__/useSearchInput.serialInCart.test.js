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
		await vi.waitFor(() => expect(onItemFound).toHaveBeenCalledWith(newItem, false, "NEW-SERIAL-999", expect.any(Function)));

		expect(showWarning).not.toHaveBeenCalled();
		cleanup();
	});
});
