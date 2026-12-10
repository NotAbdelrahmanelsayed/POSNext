import { describe, expect, it } from "vitest";
import { cleanWarehouseLabel, formatProfileLabel, isInternalCode } from "../profileLabel";

describe("profileLabel", () => {
	describe("isInternalCode", () => {
		it("detects hex hashes and UUIDs", () => {
			expect(isInternalCode("a1b2c3d4")).toBe(true);
			expect(isInternalCode("deadbeef01234567")).toBe(true);
			expect(isInternalCode("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
		});

		it("detects POS naming series and docname IDs", () => {
			expect(isInternalCode("POS-OPE-2026-00001")).toBe(true);
			expect(isInternalCode("POS-CLO-2026-00012")).toBe(true);
			expect(isInternalCode("SHF-2026-0001")).toBe(true);
		});

		it("does not flag normal branch or profile names", () => {
			expect(isInternalCode("الفرع الرئيسي")).toBe(false);
			expect(isInternalCode("Main branch POS")).toBe(false);
			expect(isInternalCode("Branch 1")).toBe(false);
			expect(isInternalCode("")).toBe(false);
		});
	});

	describe("cleanWarehouseLabel", () => {
		it("strips trailing ERPNext company abbreviation suffix", () => {
			expect(cleanWarehouseLabel("الفرع الرئيسي - RC")).toBe("الفرع الرئيسي");
			expect(cleanWarehouseLabel("Main Store - COMP")).toBe("Main Store");
		});

		it("leaves plain warehouse names untouched", () => {
			expect(cleanWarehouseLabel("الفرع الرئيسي")).toBe("الفرع الرئيسي");
			expect(cleanWarehouseLabel("  فرع الرياض  ")).toBe("فرع الرياض");
		});
	});

	describe("formatProfileLabel", () => {
		it("prefers branch over warehouse and profile name", () => {
			expect(
				formatProfileLabel({
					name: "Main branch POS",
					warehouse: "الفرع الرئيسي - RC",
					branch: "فرع العليا",
				})
			).toBe("فرع العليا");
		});

		it("prefers cleaned warehouse name over raw profile name", () => {
			expect(
				formatProfileLabel({
					name: "Main branch POS",
					warehouse: "الفرع الرئيسي - RC",
				})
			).toBe("الفرع الرئيسي");
		});

		it("falls back to profile name when branch and warehouse are absent", () => {
			expect(formatProfileLabel({ name: "نقطة البيع الأولى" })).toBe("نقطة البيع الأولى");
		});

		it("never returns hex hashes or POS-OPE docnames", () => {
			expect(
				formatProfileLabel(
					{ name: "a1b2c3d4e5f6", warehouse: "POS-OPE-2026-00001" },
					"فرع نقطة البيع"
				)
			).toBe("فرع نقطة البيع");
			expect(formatProfileLabel("POS-OPE-2026-00042", "فرع نقطة البيع")).toBe(
				"فرع نقطة البيع"
			);
			expect(formatProfileLabel("9f8e7d6c5b4a", "فرع نقطة البيع")).toBe("فرع نقطة البيع");
		});

		it("handles null, undefined, and empty inputs with fallback", () => {
			expect(formatProfileLabel(null, "فرع نقطة البيع")).toBe("فرع نقطة البيع");
			expect(formatProfileLabel(undefined)).toBe("POS Branch");
			expect(formatProfileLabel({})).toBe("POS Branch");
		});
	});
});
