import { describe, expect, it } from "vitest";
import { normaliseQuantityText, parseQuantity, uomMustBeWhole } from "../quantity";

describe("quantity text helpers", () => {
	it("accepts Arabic-Indic digits and both decimal signs", () => {
		expect(normaliseQuantityText("٢٫٥")).toBe("2.5");
		expect(normaliseQuantityText("۱,۲۵")).toBe("1.25");
		expect(parseQuantity("٢٫٥", 3)).toBe(2.5);
	});

	it("respects the site precision without floating point garbage", () => {
		expect(parseQuantity("0.1", 3)).toBe(0.1);
		expect(parseQuantity(0.1 + 0.2, 3)).toBe(0.3);
		expect(parseQuantity("1.2349", 3)).toBe(1.235);
		expect(parseQuantity("1.2349", 2)).toBe(1.23);
	});

	it("returns NaN for unfinished or useless text", () => {
		expect(Number.isNaN(parseQuantity("."))).toBe(true);
		expect(Number.isNaN(parseQuantity(""))).toBe(true);
		expect(Number.isNaN(parseQuantity("abc"))).toBe(true);
	});

	it("reads the whole-unit rule from the item's UOM map", () => {
		expect(uomMustBeWhole({ uom: "Nos", uom_whole_map: { Nos: 1, Meter: 0 } })).toBe(true);
		expect(uomMustBeWhole({ uom: "Meter", uom_whole_map: { Nos: 1, Meter: 0 } })).toBe(false);
		expect(uomMustBeWhole({ uom: "Meter" })).toBe(false);
		expect(uomMustBeWhole(null)).toBe(false);
	});
});
