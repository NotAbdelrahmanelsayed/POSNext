import { describe, expect, it } from "vitest";
import { findCachedBarcodeItem } from "../barcodeLookup";

describe("findCachedBarcodeItem", () => {
	const cached = [
		{ item_code: "ITEM-1", item_name: "Exact barcode", item_barcode: [{ barcode: "12345", uom: "Box" }] },
		{ item_code: "ITEM-2", item_name: "Barcode name 12345", item_barcode: [{ barcode: "67890", uom: "Unit" }] },
	];

	it("returns the exact cached barcode and its mapped unit", () => {
		expect(findCachedBarcodeItem(cached, "12345")).toEqual({ ...cached[0], uom: "Box" });
	});

	it("does not fall back to a name or partial barcode match", () => {
		expect(findCachedBarcodeItem(cached, "1234")).toBeNull();
		expect(findCachedBarcodeItem(cached, "12345 ")).toBeNull();
	});
});
