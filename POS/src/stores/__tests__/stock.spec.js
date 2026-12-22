import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

const call = vi.fn();
const updateStockQuantities = vi.fn(async () => {});

vi.mock("@/utils/apiWrapper", () => ({ call: (...args) => call(...args) }));
vi.mock("@/utils/offline/workerClient", () => ({
	offlineWorker: { updateStockQuantities: (...args) => updateStockQuantities(...args) },
}));
vi.mock("@/stores/posEvents", () => ({ usePOSEventsStore: () => ({ on: () => {} }) }));

const { useStockStore } = await import("../stock");

const line = (quantity, extra = {}) => ({ item_code: "ITEM", quantity, ...extra });
const row = (actual_qty) => [{ item_code: "ITEM", actual_qty, warehouse: "Main" }];

describe("stock store refresh", () => {
	let stock;
	let requests;

	beforeEach(() => {
		setActivePinia(createPinia());
		requests = [];
		updateStockQuantities.mockClear();
		call.mockReset();
		call.mockImplementation(
			() => new Promise((resolve, reject) => requests.push({ resolve, reject }))
		);
		stock = useStockStore();
		stock.setWarehouse("Main");
		stock.init([{ item_code: "ITEM", actual_qty: 20 }]);
	});

	it("does not count a sold cart twice when it is cleared during the refresh", async () => {
		stock.reserve([line(1)]);
		const refresh = stock.refresh(["ITEM"]);
		stock.reserve([]);
		requests[0].resolve(row(19));
		await refresh;
		expect(stock.getDisplayStock("ITEM")).toBe(19);
	});

	it("keeps the reservation of a new cart started during the refresh", async () => {
		stock.reserve([line(1)]);
		const refresh = stock.refresh(["ITEM"]);
		stock.reserve([]);
		stock.reserve([line(2, { conversion_factor: 3 })]);
		requests[0].resolve(row(19));
		await refresh;
		expect(stock.getDisplayStock("ITEM")).toBe(13);
	});

	it("keeps sold units unavailable when the refresh fails", async () => {
		stock.reserve([line(1)]);
		const deductSoldStock = stock.trackSale([line(1)]);
		deductSoldStock();
		const refresh = stock.refresh(["ITEM"]);
		stock.reserve([]);
		requests[0].reject(new Error("network"));
		await refresh;
		expect(stock.getDisplayStock("ITEM")).toBe(19);

		stock.reserve([line(4)]);
		expect(stock.getDisplayStock("ITEM")).toBe(15);
	});

	it("does not deduct a sale the realtime update already counted", () => {
		const deductSoldStock = stock.trackSale([line(1)]);
		stock.update(row(19));
		deductSoldStock();
		expect(stock.getDisplayStock("ITEM")).toBe(19);
	});

	it("ignores an older refresh that finishes after a newer one", async () => {
		const older = stock.refresh(["ITEM"]);
		const newer = stock.refresh(["ITEM"]);
		requests[1].resolve(row(18));
		await newer;
		requests[0].resolve(row(19));
		await older;
		expect(stock.getDisplayStock("ITEM")).toBe(18);
		expect(updateStockQuantities).toHaveBeenLastCalledWith([]);
	});

	it("keeps an offline sale's deduction when an earlier refresh finishes later", async () => {
		const refresh = stock.refresh(["ITEM"]);
		stock.update(row(19));
		requests[0].resolve(row(20));
		await refresh;
		expect(stock.getDisplayStock("ITEM")).toBe(19);
	});
});
