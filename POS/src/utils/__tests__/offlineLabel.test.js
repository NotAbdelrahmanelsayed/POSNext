import { describe, expect, it } from "vitest";
import { formatOfflinePillLabel, getSyncedToastCount } from "../offlineLabel";

describe("formatOfflinePillLabel", () => {
	it("returns just the label when pending count is 0", () => {
		expect(formatOfflinePillLabel("Offline", 0)).toBe("Offline");
		expect(formatOfflinePillLabel("بدون إنترنت", 0)).toBe("بدون إنترنت");
	});

	it("appends pending count when pending count > 0", () => {
		expect(formatOfflinePillLabel("Offline", 1)).toBe("Offline · 1");
		expect(formatOfflinePillLabel("بدون إنترنت", 3)).toBe("بدون إنترنت · 3");
	});

	it("handles missing or negative pending count", () => {
		expect(formatOfflinePillLabel("Offline")).toBe("Offline");
		expect(formatOfflinePillLabel("Offline", -2)).toBe("Offline");
	});
});

describe("getSyncedToastCount", () => {
	it("returns N when result.success > 0 and not yet notified", () => {
		expect(getSyncedToastCount({ success: 2, failed: 0 })).toBe(2);
	});

	it("returns 0 when result.success is 0 or missing", () => {
		expect(getSyncedToastCount({ success: 0, failed: 0 })).toBe(0);
		expect(getSyncedToastCount(null)).toBe(0);
	});

	it("returns 0 when already notified to prevent double-toast", () => {
		expect(getSyncedToastCount({ success: 2, failed: 0 }, true)).toBe(0);
	});
});
