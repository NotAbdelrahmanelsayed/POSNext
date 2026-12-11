import { describe, expect, it } from "vitest";
import { getBranchLabel } from "../branchLabel";

describe("getBranchLabel", () => {
	it("returns warehouse_name when present", () => {
		expect(
			getBranchLabel({
				name: "Main branch POS",
				warehouse: "الفرع الرئيسي - ر",
				warehouse_name: "الفرع الرئيسي",
			}),
		).toBe("الفرع الرئيسي");
	});

	it("trims whitespace around warehouse_name", () => {
		expect(
			getBranchLabel({
				name: "Main branch POS",
				warehouse_name: "  Downtown Branch  ",
			}),
		).toBe("Downtown Branch");
	});

	it("falls back to profile name when warehouse_name is missing or blank", () => {
		expect(getBranchLabel({ name: "Main branch POS" })).toBe("Main branch POS");
		expect(getBranchLabel({ name: "Main branch POS", warehouse_name: null })).toBe(
			"Main branch POS",
		);
		expect(getBranchLabel({ name: "Main branch POS", warehouse_name: "   " })).toBe(
			"Main branch POS",
		);
	});

	it("returns empty string for null, undefined, or empty profile", () => {
		expect(getBranchLabel(null)).toBe("");
		expect(getBranchLabel(undefined)).toBe("");
		expect(getBranchLabel({})).toBe("");
	});
});
