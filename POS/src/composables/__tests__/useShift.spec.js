/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from "vitest";

const resources = vi.hoisted(() => []);

vi.mock("frappe-ui", () => ({
	createResource: (options) => {
		const resource = { options };
		resources.push(resource);
		return resource;
	},
}));

import { shiftState, useShift } from "../useShift";

describe("useShift timer baseline", () => {
	beforeEach(() => {
		resources.length = 0;
		shiftState.value = {};
		localStorage.clear();
	});

	it("keeps the elapsed baseline stable across the 2026 daylight-saving change", () => {
		const { checkOpeningShift } = useShift();
		checkOpeningShift.options.onSuccess({
			server_now: "2026-03-29 03:30:00.123456",
			pos_opening_shift: {
				period_start_date: "2026-03-29 01:30:00.123456",
			},
		});

		expect(shiftState.value._initialElapsedMs).toBe(2 * 60 * 60 * 1000);
	});
});
