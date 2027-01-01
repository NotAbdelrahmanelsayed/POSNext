import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("frappe-ui", () => ({ createResource: vi.fn() }));
import { translate } from "../translation";

describe("Arabic fallback for payment and cash count labels", () => {
	beforeEach(() => {
		window.translatedMessages = {};
		localStorage.setItem("pos_next_language", "ar");
	});

	it("translates the English source keys when the server dictionary omits them", () => {
		expect(translate("Remaining:")).toBe("المتبقي:");
		expect(translate("Count denominations (optional)")).toBe(
			"عدّ الفئات النقدية (اختياري)",
		);
	});

	it("uses a server translation when one is available and leaves English screens unchanged", () => {
		window.translatedMessages = { "Remaining:": "المتبقي:" };
		expect(translate("Remaining:")).toBe("المتبقي:");
		localStorage.setItem("pos_next_language", "en");
		expect(translate("Count denominations (optional)")).toBe(
			"Count denominations (optional)",
		);
	});
});
