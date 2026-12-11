import { describe, expect, it } from "vitest";
import { formatSelectedItemsCount } from "../arabicCount";

describe("formatSelectedItemsCount", () => {
	it("returns empty string for zero or invalid counts", () => {
		expect(formatSelectedItemsCount(0)).toBe("");
		expect(formatSelectedItemsCount(-1)).toBe("");
		expect(formatSelectedItemsCount(NaN)).toBe("");
	});

	it("formats singular (1)", () => {
		expect(formatSelectedItemsCount(1)).toBe("تم اختيار صنف واحد");
	});

	it("formats dual (2)", () => {
		expect(formatSelectedItemsCount(2)).toBe("تم اختيار صنفين");
	});

	it("formats plural (3-10)", () => {
		expect(formatSelectedItemsCount(3)).toBe("تم اختيار 3 أصناف");
		expect(formatSelectedItemsCount(5)).toBe("تم اختيار 5 أصناف");
		expect(formatSelectedItemsCount(10)).toBe("تم اختيار 10 أصناف");
	});

	it("formats 11 and above", () => {
		expect(formatSelectedItemsCount(11)).toBe("تم اختيار 11 صنفًا");
		expect(formatSelectedItemsCount(25)).toBe("تم اختيار 25 صنفًا");
		expect(formatSelectedItemsCount(100)).toBe("تم اختيار 100 صنفًا");
	});
});
