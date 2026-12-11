import { describe, expect, it, vi } from "vitest";
import { scrollInputIntoViewOnPhone } from "../phoneScroll";

describe("scrollInputIntoViewOnPhone", () => {
	it("scrolls target to center on phone viewports", () => {
		const scrollIntoView = vi.fn();
		const result = scrollInputIntoViewOnPhone({ scrollIntoView }, 390);
		expect(result).toBe(true);
		expect(scrollIntoView).toHaveBeenCalledWith({ block: "center", behavior: "smooth" });
	});

	it("does not scroll on desktop viewports", () => {
		const scrollIntoView = vi.fn();
		const result = scrollInputIntoViewOnPhone({ scrollIntoView }, 1024);
		expect(result).toBe(false);
		expect(scrollIntoView).not.toHaveBeenCalled();
	});

	it("returns false when target has no scrollIntoView", () => {
		expect(scrollInputIntoViewOnPhone(null, 390)).toBe(false);
		expect(scrollInputIntoViewOnPhone({}, 390)).toBe(false);
	});
});
