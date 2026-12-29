import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";

vi.mock("@/utils/scanSound", () => ({
	beepOk: vi.fn(),
	beepError: vi.fn(),
}));

import { beepError, beepOk } from "@/utils/scanSound";
import { useSearchInput } from "@/composables/useSearchInput";

describe("useSearchInput — scan sound", () => {
	beforeEach(() => {
		globalThis.__ = (str) => str;
		vi.clearAllMocks();
	});

	it("calls beepOk when a barcode scan adds an item", async () => {
		const item = { item_code: "ITEM-1", item_name: "Cable" };
		const itemStore = {
			searchTerm: "1234567890123",
			filteredItems: [],
			clearSearch: vi.fn(),
			searchByBarcode: vi.fn().mockResolvedValue(item),
		};
		const onItemFound = vi.fn(() => true);
		const showWarning = vi.fn();

		const { searchInputRef, handleKeyDown, cleanup } = useSearchInput({
			itemStore,
			onItemFound,
			showWarning,
			isAnyDialogOpen: ref(false),
			isDesktop: false,
		});
		searchInputRef.value = { value: "1234567890123", focus: vi.fn() };

		handleKeyDown({ key: "Enter", preventDefault: vi.fn() });
		await vi.waitFor(() => expect(beepOk).toHaveBeenCalledTimes(1));

		expect(beepError).not.toHaveBeenCalled();
		cleanup();
	});

	it("calls beepError when a barcode scan finds nothing", async () => {
		const itemStore = {
			searchTerm: "9999999999999",
			filteredItems: [],
			clearSearch: vi.fn(),
			searchByBarcode: vi.fn().mockResolvedValue(null),
		};
		const onItemFound = vi.fn();
		const showWarning = vi.fn();

		const { searchInputRef, handleKeyDown, cleanup } = useSearchInput({
			itemStore,
			onItemFound,
			showWarning,
			isAnyDialogOpen: ref(false),
			isDesktop: false,
		});
		searchInputRef.value = { value: "9999999999999", focus: vi.fn() };

		handleKeyDown({ key: "Enter", preventDefault: vi.fn() });
		await vi.waitFor(() => expect(beepError).toHaveBeenCalledTimes(1));

		expect(beepOk).not.toHaveBeenCalled();
		expect(showWarning).toHaveBeenCalled();
		cleanup();
	});

	it("calls beepError when a scanned item is refused (out of stock)", async () => {
		const item = { item_code: "ITEM-OOS", item_name: "Case" };
		const itemStore = {
			searchTerm: "1234567890124",
			filteredItems: [],
			clearSearch: vi.fn(),
			searchByBarcode: vi.fn().mockResolvedValue(item),
		};
		const onItemFound = vi.fn(() => false);
		const showWarning = vi.fn();

		const { searchInputRef, handleKeyDown, cleanup } = useSearchInput({
			itemStore,
			onItemFound,
			showWarning,
			isAnyDialogOpen: ref(false),
			isDesktop: false,
		});
		searchInputRef.value = { value: "1234567890124", focus: vi.fn() };

		handleKeyDown({ key: "Enter", preventDefault: vi.fn() });
		await vi.waitFor(() => expect(beepError).toHaveBeenCalledTimes(1));

		expect(beepOk).not.toHaveBeenCalled();
		cleanup();
	});
});
