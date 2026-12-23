/** @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { reactive } from "vue";
import { clearSelectedItemSearch } from "@/utils/selectionSearch";
import { useSearchInput } from "@/composables/useSearchInput";

vi.hoisted(() => {
	globalThis.__ = (s, args) => s.replace(/{(\d+)}/g, (_, n) => args?.[n] ?? _);
});

const chipsy = { item_code: "CHIPSY", item_name: "شيبسي" };
const lays = { item_code: "LAYS", item_name: "ليز" };

function setup({ results = [chipsy], barcodeItem = null, scannerEnabled = false,
	autoAddEnabled = false, searchByBarcode = vi.fn(async () => barcodeItem) } = {}) {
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
	const onItemFound = vi.fn((item, autoAdd, barcode, clearSubmittedSearch) => {
		clearSelectedItemSearch(search, clearSubmittedSearch);
		return true;
	});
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
		initialAutoAddEnabled: autoAddEnabled,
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
	it("adds the single visible result in scanner mode when an empty lookup misses", async () => {
		const { onItemFound, showWarning, type, press } = setup({
			scannerEnabled: true,
			searchByBarcode: vi.fn().mockResolvedValue({}),
		});
		type("شيبسي");
		press("Enter");
		await vi.waitFor(() => expect(onItemFound).toHaveBeenCalledWith(chipsy, false, "شيبسي", expect.any(Function)));
		expect(showWarning).not.toHaveBeenCalled();
	});

	it("adds the single visible result in scanner mode when lookup throws DoesNotExistError", async () => {
		const { onItemFound, showWarning, type, press } = setup({
			scannerEnabled: true,
			searchByBarcode: vi.fn().mockRejectedValue(Object.assign(new Error("missing"), {
				exc_type: "DoesNotExistError",
			})),
		});
		type("شيبسي");
		press("Enter");
		await vi.waitFor(() => expect(onItemFound).toHaveBeenCalledWith(chipsy, false, "شيبسي", expect.any(Function)));
		expect(showWarning).not.toHaveBeenCalled();
	});

	it("does not fall back to a visible item for barcode-like input in scanner mode", async () => {
		const { onItemFound, showWarning, type, press } = setup({
			scannerEnabled: true,
			searchByBarcode: vi.fn().mockResolvedValue({}),
		});
		type("1234567890123");
		press("Enter");
		await vi.waitFor(() => expect(showWarning).toHaveBeenCalledWith(
			"Item Not Found: No item found with barcode: 1234567890123"
		));
		expect(onItemFound).not.toHaveBeenCalled();
	});

	it("keeps a short scanned code miss out of visible name results and clears it", async () => {
		const cases = [
			[false, "Enter"], [true, "Enter"],
			[false, "Tab"], [true, "Tab"],
			[true, "timer"],
		];
		for (const [autoAddEnabled, submit] of cases) {
			if (submit === "timer") vi.useFakeTimers();
			const { onItemFound, showWarning, type, press, input, search } = setup({
				results: [chipsy],
				scannerEnabled: true,
				autoAddEnabled,
				searchByBarcode: vi.fn().mockResolvedValue({}),
			});
			try {
				type("P0751");
				if (submit === "timer") await vi.advanceTimersByTimeAsync(500);
				else press(submit);
				await vi.waitFor(() => expect(showWarning).toHaveBeenCalledWith(
					"Item Not Found: No item found with barcode: P0751"
				));
				expect(onItemFound).not.toHaveBeenCalled();
				expect(input.value).toBe("");
			} finally {
				search.cleanup();
				if (submit === "timer") vi.useRealTimers();
			}
		}
	});

	it("looks up the next short scan by itself after a short-code miss", async () => {
		const { type, press, itemStore, showWarning } = setup({
			results: [chipsy],
			scannerEnabled: true,
			searchByBarcode: vi.fn().mockResolvedValue({}),
		});
		type("P0751");
		press("Enter");
		await vi.waitFor(() => expect(showWarning).toHaveBeenCalledWith(
			"Item Not Found: No item found with barcode: P0751"
		));
		type("AB12");
		press("Enter");
		await vi.waitFor(() => expect(itemStore.searchByBarcode).toHaveBeenCalledTimes(2));
		expect(itemStore.searchByBarcode.mock.calls.map(([code]) => code)).toEqual(["P0751", "AB12"]);
	});

	it.each(["شيبسي", "samsung"])("still selects the single visible result for typed name %s", async (name) => {
		const { onItemFound, type, press } = setup({
			scannerEnabled: true,
			searchByBarcode: vi.fn().mockResolvedValue({}),
		});
		type(name);
		press("Enter");
		await vi.waitFor(() => expect(onItemFound).toHaveBeenCalledWith(
			chipsy, false, name, expect.any(Function)
		));
	});

	it("adds the single visible result when the barcode lookup misses", async () => {
		const { onItemFound, showWarning, type, press } = setup();
		type("شيبسي");
		press("Enter");
		await vi.waitFor(() => expect(onItemFound).toHaveBeenCalledWith(chipsy, false, "شيبسي", expect.any(Function)));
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
		await vi.waitFor(() => expect(onItemFound).toHaveBeenCalledWith(lays, false, "6221", expect.any(Function)));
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
	it("does not erase a next scan typed while a scanner-mode name lookup is pending", async () => {
		const pending = deferred();
		const { type, press, input, itemStore } = setup({
			scannerEnabled: true,
			searchByBarcode: vi.fn(() => pending.promise),
		});
		type("شيبسي");
		press("Enter");
		type("P0751");
		pending.resolve({});
		await vi.waitFor(() => expect(input.value).toBe("P0751"));
		expect(itemStore.searchTerm).toBe("P0751");
	});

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
		expect(onItemFound).toHaveBeenCalledWith(chipsy, false, "chips", expect.any(Function));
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

// Exercise the clear handler used by POSSale, including its revision ownership.
describe("parent selection clearing with overlapping scans", () => {
	it.each([
		[false, false, "Enter"], [false, true, "Enter"],
		[true, false, "Enter"], [true, true, "Enter"],
		[false, true, "timer"], [true, true, "timer"],
	])("preserves the next scan (scanner=%s, auto-add=%s, submit=%s)", async (scannerEnabled, autoAddEnabled, submit) => {
		vi.useFakeTimers();
		const first = deferred();
		const searchByBarcode = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue(lays);
		const { type, press, input, itemStore, onItemFound, search } = setup({
			scannerEnabled, autoAddEnabled, searchByBarcode,
		});
		try {
			type("1234567890123");
			if (submit === "timer") await vi.advanceTimersByTimeAsync(500);
			else press("Enter");
			await vi.advanceTimersByTimeAsync(0);
			expect(searchByBarcode).toHaveBeenCalledTimes(1);
			type("123");
			first.resolve(chipsy);
			await vi.advanceTimersByTimeAsync(0);
			expect(onItemFound).toHaveBeenCalledTimes(1);
			expect(input.value).toBe("123");
			expect(itemStore.searchTerm).toBe("123");
			// The older selection must not cancel the next scan's auto-add timer.
			type("1234567890124");
			if (autoAddEnabled) await vi.advanceTimersByTimeAsync(500);
			else press("Enter");
			await vi.advanceTimersByTimeAsync(0);
			expect(searchByBarcode.mock.calls.map(([code]) => code)).toEqual([
				"1234567890123", "1234567890124",
			]);
			expect(onItemFound).toHaveBeenCalledTimes(2);
			expect(input.value).toBe("");
		} finally {
			search.cleanup();
			vi.useRealTimers();
		}
	});

	it("guards a name fallback and a delayed parent clear when the next text is identical", async () => {
		const first = deferred();
		const { type, press, input, itemStore, onItemFound, search } = setup({
			searchByBarcode: vi.fn(() => first.promise),
		});
		type("chips");
		const clearClickedSearch = search.captureSearchClear();
		press("Enter");
		type("chips");
		first.resolve(null);
		await vi.waitFor(() => expect(onItemFound).toHaveBeenCalledTimes(1));
		clearSelectedItemSearch(search, clearClickedSearch);
		expect(input.value).toBe("chips");
		expect(itemStore.searchTerm).toBe("chips");
		clearSelectedItemSearch(search);
		expect(input.value).toBe("");
		search.cleanup();
	});
});
