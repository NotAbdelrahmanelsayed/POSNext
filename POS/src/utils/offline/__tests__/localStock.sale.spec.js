import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), item: vi.fn() }));
vi.mock("../db", () => ({ db: { stock: { get: mocks.get, put: mocks.put }, items: { get: mocks.item } } }));
vi.mock("@/utils/apiWrapper", () => ({ call: vi.fn() }));
vi.mock("../offlineState", () => ({ offlineState: {} }));
import { updateLocalStock } from "../sync";

beforeEach(() => { vi.clearAllMocks(); mocks.item.mockResolvedValue(undefined); });

describe("offline sale local stock", () => {
	it.each([1, 0])("selling one serialized phone with cached qty %s never stores -1", async (qty) => {
		mocks.get.mockResolvedValue({ qty });
		await updateLocalStock([{ item_code: "PHONE", warehouse: "Shop", qty: 1, serial_no: "IMEI-1" }]);
		expect(mocks.put).toHaveBeenCalledWith(expect.objectContaining({ qty: 0 }));
	});
	it("initializes a missing stock row from cached item metadata", async () => {
		mocks.get.mockResolvedValue(undefined);
		mocks.item.mockResolvedValue({ has_serial_no: 1, actual_qty: 2, warehouse: "Shop" });
		await updateLocalStock([{ item_code: "PHONE", warehouse: "Shop", qty: 1 }]);
		expect(mocks.put).toHaveBeenCalledWith(expect.objectContaining({ qty: 1 }));
	});
	it("uses stock UOM and preserves ordinary negative stock", async () => {
		mocks.get.mockResolvedValue({ qty: 1 });
		await updateLocalStock([{ item_code: "BOX", warehouse: "Shop", qty: 1, stock_qty: 6 }]);
		expect(mocks.put).toHaveBeenCalledWith(expect.objectContaining({ qty: -5 }));
	});
	it("increases stock on a serialized return", async () => {
		mocks.get.mockResolvedValue({ qty: 0 });
		await updateLocalStock([{ item_code: "PHONE", warehouse: "Shop", qty: -1, has_serial_no: 1 }]);
		expect(mocks.put).toHaveBeenCalledWith(expect.objectContaining({ qty: 1 }));
	});
	it("does not decrement non-stock services", async () => {
		await updateLocalStock([{ item_code: "SERVICE", warehouse: "Shop", qty: 1, is_stock_item: 0 }]);
		expect(mocks.put).not.toHaveBeenCalled();
	});
});
