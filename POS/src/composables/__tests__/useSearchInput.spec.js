/** @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { reactive } from "vue";
import { useSearchInput } from "@/composables/useSearchInput";

vi.hoisted(() => {
	globalThis.__ = (s, args) => s.replace(/{(\d+)}/g, (_, n) => args?.[n] ?? _);
});

const chipsy = { item_code: "CHIPSY", item_name: "شيبسي" };
const lays = { item_code: "LAYS", item_name: "ليز" };

function setup({ results = [chipsy], barcodeItem = null, scannerEnabled = false,
	searchByBarcode = vi.fn(async () => barcodeItem) } = {}) {
	const itemStore = reactive({
		searchTerm: "",
		filteredItems: [],
		setSearchTerm: vi.fn((t) => {
			itemStore.searchTerm = t;
			itemStore.filteredItems = t ? results : [];
		}),
		clearSearch: vi.fn(() => {
			itemStore.searchTerm = "";
			itemStore.filteredItems = [];
		}),
		searchByBarcode,
	});
	const onItemFound = vi.fn(() => true);
	const showWarning = vi.fn();
	const showError = vi.fn();
	const hideToast = vi.fn();
	const search = useSearchInput({
		itemStore,
		onItemFound,
		showWarning,
		showError,
		hideToast,
		isAnyDialogOpen: { value: false },
		initialScannerEnabled: scannerEnabled,
	});
	const input = document.createElement("input");
	document.body.appendChild(input);
	search.searchInputRef.value = input;
	const type = (text) => {
		input.value = text;
		search.handleSearchInput({ target: input });
	};
	const press = (key) => search.handleKeyDown(new KeyboardEvent("keydown", { key }));
	return { itemStore, onItemFound, showWarning, showError, hideToast, search, input, type, press };
}

function deferred() {
	let resolve;
	let reject;
	const promise = new Promise((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

describe("useSearchInput Enter on a name search", () => {
	it("adds the single visible result when the barcode lookup misses", async () => {
		const { onItemFound, showWarning, type, press } = setup();
		type("شيبسي");
		press("Enter");
		await vi.waitFor(() => expect(onItemFound).toHaveBeenCalledWith(chipsy, false, "شيبسي"));
		expect(showWarning).not.toHaveBeenCalled();
	});

	it("keeps the query and asks the cashier to pick when several results show", async () => {
		const { onItemFound, showWarning, type, press, input, itemStore } = setup({
			results: [chipsy, lays],
		});
		type("chips");
		press("Enter");
		await vi.waitFor(() => expect(showWarning).toHaveBeenCalled());
		expect(showWarning.mock.calls[0][0]).toContain("chips");
		expect(onItemFound).not.toHaveBeenCalled();
		expect(input.value).toBe("chips");
		expect(itemStore.searchTerm).toBe("chips");
	});

	it("still adds a barcode hit", async () => {
		const { onItemFound, type, press, hideToast } = setup({ results: [], barcodeItem: lays });
		type("6221");
		press("Enter");
		await vi.waitFor(() => expect(onItemFound).toHaveBeenCalledWith(lays, false, "6221"));
		expect(hideToast).not.toHaveBeenCalled();
	});

	it("treats the real API's DoesNotExistError rejection as not found", async () => {
		const { showWarning, showError, type, press } = setup({
			results: [],
			searchByBarcode: vi.fn().mockRejectedValue(Object.assign(new Error("search_by_barcode DoesNotExistError"), {
				exc_type: "DoesNotExistError",
			})),
		});
		type("1234567890123");
		press("Enter");
		await vi.waitFor(() => expect(showWarning).toHaveBeenCalledWith(
			"Item Not Found: No item found with barcode: 1234567890123"
		));
		expect(showError).not.toHaveBeenCalled();
	});

	it("treats an empty successful response from an older server as not found", async () => {
		const { showWarning, showError, type, press } = setup({ results: [], searchByBarcode: vi.fn().mockResolvedValue({}) });
		type("1234567890123");
		press("Enter");
		await vi.waitFor(() => expect(showWarning).toHaveBeenCalledWith(
			"Item Not Found: No item found with barcode: 1234567890123"
		));
		expect(showError).not.toHaveBeenCalled();
	});
});

describe("useSearchInput barcode scan outcomes", () => {
	it("does not report not found when found-item handling throws", async () => {
		const { onItemFound, showWarning, showError, type, press } = setup({ barcodeItem: lays });
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		onItemFound.mockImplementation(() => { throw new Error("callback failed"); });
		type("1234567890123");
		press("Enter");
		await vi.waitFor(() => expect(showError).toHaveBeenCalledWith(
			"The item was found, but could not be added. Please try again."
		));
		expect(showWarning).not.toHaveBeenCalled();
		error.mockRestore();
	});

	it("reports lookup rejection as an error, not as not found", async () => {
		const { showWarning, showError, type, press } = setup({
			searchByBarcode: vi.fn().mockRejectedValue(new Error("offline")),
		});
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		type("1234567890123");
		press("Enter");
		await vi.waitFor(() => expect(showError).toHaveBeenCalledWith(
			"Unable to search for the item. Please scan the barcode again."
		));
		expect(showWarning).not.toHaveBeenCalled();
		error.mockRestore();
	});

	it("shows not found only after a successful empty lookup", async () => {
		const { showWarning, showError, type, press } = setup({ results: [] });
		type("1234567890123");
		press("Enter");
		await vi.waitFor(() => expect(showWarning).toHaveBeenCalledWith(
			"Item Not Found: No item found with barcode: 1234567890123"
		));
		expect(showError).not.toHaveBeenCalled();
	});

	it("clears short scans immediately and looks them up in order", async () => {
		const first = deferred();
		const second = deferred();
		const searchByBarcode = vi.fn()
			.mockReturnValueOnce(first.promise)
			.mockReturnValueOnce(second.promise);
		const { type, press, input, onItemFound } = setup({ scannerEnabled: true, searchByBarcode });
		type("P0751");
		press("Enter");
		expect(input.value).toBe("");
		await vi.waitFor(() => expect(searchByBarcode).toHaveBeenCalledTimes(1));
		type("P0752");
		press("Enter");
		expect(input.value).toBe("");
		expect(searchByBarcode).toHaveBeenCalledTimes(1);
		first.resolve(chipsy);
		await vi.waitFor(() => expect(searchByBarcode).toHaveBeenCalledTimes(2));
		expect(searchByBarcode.mock.calls.map(([code]) => code)).toEqual(["P0751", "P0752"]);
		second.resolve(lays);
		await vi.waitFor(() => expect(onItemFound).toHaveBeenCalledTimes(2));
		expect(onItemFound.mock.calls.map(([, , code]) => code)).toEqual(["P0751", "P0752"]);
	});

	it("does not erase newer input when the earlier scan resolves", async () => {
		const pending = deferred();
		const { type, press, input } = setup({
			scannerEnabled: true,
			searchByBarcode: vi.fn(() => pending.promise),
		});
		type("1234567890123");
		press("Enter");
		type("P");
		pending.resolve(lays);
		await vi.waitFor(() => expect(input.value).toBe("P"));
	});

	it("clears short Enter scans and protects later input with scanner mode off", async () => {
		const first = deferred();
		const second = deferred();
		const searchByBarcode = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
		const { type, press, input, onItemFound } = setup({ searchByBarcode });
		type("P0751");
		press("Enter");
		expect(input.value).toBe("");
		type("P0752");
		press("Enter");
		expect(input.value).toBe("");
		first.resolve(chipsy);
		await vi.waitFor(() => expect(searchByBarcode).toHaveBeenCalledTimes(2));
		expect(input.value).toBe("");
		second.resolve(lays);
		await vi.waitFor(() => expect(onItemFound).toHaveBeenCalledTimes(2));
		expect(onItemFound.mock.calls.map(([, , code]) => code)).toEqual(["P0751", "P0752"]);
	});

	it("submits Tab and Enter suffixes in scanner mode", async () => {
		const { type, press, itemStore } = setup({ scannerEnabled: true });
		type("P0751");
		press("Tab");
		await vi.waitFor(() => expect(itemStore.searchByBarcode).toHaveBeenCalledWith("P0751"));
		expect(itemStore.searchTerm).toBe("");
		type("P0752");
		press("Enter");
		await vi.waitFor(() => expect(itemStore.searchByBarcode).toHaveBeenCalledWith("P0752"));
		expect(itemStore.searchByBarcode).toHaveBeenCalledTimes(2);
	});
});

describe("useSearchInput keyboard navigation", () => {
	it("leaves empty Tab and Shift+Tab navigation to the browser in scanner mode", () => {
		const { search, input } = setup({ scannerEnabled: true });
		const tab = new KeyboardEvent("keydown", { key: "Tab", cancelable: true });
		const shiftTab = new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, cancelable: true });
		search.handleKeyDown(tab);
		search.handleKeyDown(shiftTab);
		expect(tab.defaultPrevented).toBe(false);
		expect(shiftTab.defaultPrevented).toBe(false);
		expect(input.value).toBe("");
	});

	it("moves the highlight with the arrows and adds it on Enter", () => {
		const { search, onItemFound, type, press } = setup({ results: [chipsy, lays] });
		type("chips");
		press("ArrowDown");
		press("ArrowDown");
		expect(search.highlightedCode.value).toBe("LAYS");
		press("ArrowUp");
		expect(search.highlightedCode.value).toBe("CHIPSY");
		press("Enter");
		expect(onItemFound).toHaveBeenCalledWith(chipsy, false, "chips");
		expect(search.highlightedCode.value).toBe(null);
	});

	it("clears on Esc and selects the text on click instead of clearing", () => {
		const { search, itemStore, input, type, press } = setup();
		type("شيبسي");
		const select = vi.spyOn(input, "select");
		search.handleSearchClick();
		expect(select).toHaveBeenCalled();
		expect(itemStore.searchTerm).toBe("شيبسي");
		press("Escape");
		expect(itemStore.searchTerm).toBe("");
		expect(input.value).toBe("");
	});
});
