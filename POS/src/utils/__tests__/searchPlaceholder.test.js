import { describe, expect, it } from "vitest";
import { resolveSearchPlaceholder } from "@/utils/searchPlaceholder";

const PLACEHOLDERS = Object.freeze({
	auto: "Auto-Add ON - Type or scan barcode",
	scanner: "Scanner ON - Enable Auto for automatic addition",
	default: "Search by item code, name, item group or scan barcode",
});

const PHONE_DEFAULT = "Search by name or barcode";

describe("resolveSearchPlaceholder", () => {
	it("uses the short placeholder on phones in default mode", () => {
		expect(
			resolveSearchPlaceholder({
				mode: "default",
				isPhone: true,
				placeholders: PLACEHOLDERS,
				phoneDefault: PHONE_DEFAULT,
			})
		).toBe(PHONE_DEFAULT);
	});

	it("keeps the full desktop placeholder on non-phone viewports", () => {
		expect(
			resolveSearchPlaceholder({
				mode: "default",
				isPhone: false,
				placeholders: PLACEHOLDERS,
				phoneDefault: PHONE_DEFAULT,
			})
		).toBe(PLACEHOLDERS.default);
	});

	it("keeps scanner and auto mode placeholders unchanged on phones", () => {
		expect(
			resolveSearchPlaceholder({
				mode: "scanner",
				isPhone: true,
				placeholders: PLACEHOLDERS,
				phoneDefault: PHONE_DEFAULT,
			})
		).toBe(PLACEHOLDERS.scanner);
		expect(
			resolveSearchPlaceholder({
				mode: "auto",
				isPhone: true,
				placeholders: PLACEHOLDERS,
				phoneDefault: PHONE_DEFAULT,
			})
		).toBe(PLACEHOLDERS.auto);
	});
});
