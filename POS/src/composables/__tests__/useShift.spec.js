/**
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const resources = vi.hoisted(() => []);

vi.mock("frappe-ui", () => ({
	createResource: (options) => {
		const resource = { options };
		resources.push(resource);
		return resource;
	},
}));

import { useShift } from "../useShift";

describe("useShift create opening shift params", () => {
	beforeEach(() => {
		resources.length = 0;
	});

	function createParams(input) {
		useShift();
		const resource = resources.find(
			({ options }) => options.url === "pos_next.api.shifts.create_opening_shift"
		);
		return resource.options.makeParams(input);
	}

	it("passes the shift identity when joining an open shift", () => {
		const params = createParams({
			pos_profile: "Counter A",
			company: "Test Company",
			balance_details: [],
			join_shift: "SHIFT-001",
		});

		expect(params).toEqual({
			pos_profile: "Counter A",
			company: "Test Company",
			balance_details: "[]",
			join_shift: "SHIFT-001",
		});
	});

	it("omits the shift identity for a normal opening and keeps balances", () => {
		const balanceDetails = [{ mode_of_payment: "Cash", opening_amount: 250.5 }];
		const params = createParams({
			pos_profile: "Counter A",
			company: "Test Company",
			balance_details: balanceDetails,
		});

		expect(params).toEqual({
			pos_profile: "Counter A",
			company: "Test Company",
			balance_details: JSON.stringify(balanceDetails),
		});
		expect(params).not.toHaveProperty("join_shift");
	});
});
