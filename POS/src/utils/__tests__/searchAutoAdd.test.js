import { describe, expect, it } from "vitest"
import { pickAutoAddItem } from "@/utils/searchAutoAdd"

const out = { item_name: "out", actual_qty: 0 }
const inStock = { item_name: "in", actual_qty: 3 }
const service = { item_name: "svc", actual_qty: 0, is_stock_item: 0 }

describe("pickAutoAddItem", () => {
	it("skips an out-of-stock first hit for an in-stock one", () => {
		expect(pickAutoAddItem([out, inStock], "abc")).toBe(inStock)
	})
	it("keeps the first hit when it is in stock", () => {
		expect(pickAutoAddItem([inStock, { actual_qty: 5 }], "abc")).toBe(inStock)
	})
	it("keeps the first hit when nothing is in stock", () => {
		expect(pickAutoAddItem([out, { actual_qty: -1 }], "abc")).toBe(out)
	})
	it("counts non-stock items as available", () => {
		expect(pickAutoAddItem([out, service, inStock], "abc")).toBe(service)
	})
	it("keeps an exact barcode match even when out of stock", () => {
		const exact = { actual_qty: 0, barcode: "6221" }
		expect(pickAutoAddItem([exact, inStock], "6221")).toBe(exact)
		expect(pickAutoAddItem([{ ...exact, barcode: "62210" }, inStock], "6221")).toBe(inStock)
	})
	it("handles empty input", () => {
		expect(pickAutoAddItem([], "x")).toBeNull()
		expect(pickAutoAddItem(null, "x")).toBeNull()
	})
})

describe("pickAutoAddItem exact identifier", () => {
	it("picks an exact barcode match even when it is not the first hit", () => {
		const items = [
			{ item_name: "A", actual_qty: 5, barcode: "111" },
			{ item_name: "B", actual_qty: 0, barcode: "222" },
		]
		expect(pickAutoAddItem(items, "222")).toBe(items[1])
	})
	it("picks an exact raff_imei match over other hits", () => {
		const items = [
			{ item_name: "A", actual_qty: 5 },
			{ item_name: "Phone", actual_qty: 1, raff_imei: "350136201757869" },
		]
		expect(pickAutoAddItem(items, "350136201757869")).toBe(items[1])
	})
})

