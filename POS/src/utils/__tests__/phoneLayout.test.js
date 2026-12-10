import { describe, expect, it } from "vitest";
import { defaultViewMode, tabAfterSale } from "@/utils/phoneLayout";

describe("defaultViewMode", () => {
	it("always defaults to list view on phone layout regardless of saved choice", () => {
		expect(defaultViewMode(false, "grid")).toBe("list");
		expect(defaultViewMode(false, "list")).toBe("list");
		expect(defaultViewMode(false, null)).toBe("list");
		expect(defaultViewMode(false, undefined)).toBe("list");
	});

	it("keeps the saved choice on desktop and defaults to grid", () => {
		expect(defaultViewMode(true, "list")).toBe("list");
		expect(defaultViewMode(true, "grid")).toBe("grid");
		expect(defaultViewMode(true, null)).toBe("grid");
		expect(defaultViewMode(true, undefined)).toBe("grid");
		expect(defaultViewMode(true, "unknown")).toBe("grid");
	});
});

describe("tabAfterSale", () => {
	it("returns 'items' on phone layout", () => {
		expect(tabAfterSale(false)).toBe("items");
	});

	it("returns null on desktop layout", () => {
		expect(tabAfterSale(true)).toBeNull();
	});
});
