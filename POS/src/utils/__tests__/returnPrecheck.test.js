import { describe, expect, it } from "vitest";
import {
	applyReturnPrecheck,
	getReturnableQty,
	shouldPrecheckReturnItems,
} from "../returnPrecheck";

describe("returnPrecheck", () => {
	it("pre-checks the line with full returnable qty when there is 1 returnable line", () => {
		const items = [
			{ item_code: "ITEM-1", original_qty: 5, already_returned: 0, remaining_qty: 5 },
		];
		expect(shouldPrecheckReturnItems(items)).toBe(true);
		const result = applyReturnPrecheck(items);
		expect(result).toHaveLength(1);
		expect(result[0].selected).toBe(true);
		expect(result[0].return_qty).toBe(5);
	});

	it("pre-checks a partially-returned single line with its remaining qty only", () => {
		const items = [
			{ item_code: "ITEM-1", original_qty: 5, already_returned: 2, remaining_qty: 3 },
		];
		expect(shouldPrecheckReturnItems(items)).toBe(true);
		const result = applyReturnPrecheck(items);
		expect(result[0].selected).toBe(true);
		expect(result[0].return_qty).toBe(3);
	});

	it("leaves all lines unchecked when there are 2+ returnable lines", () => {
		const items = [
			{ item_code: "ITEM-1", remaining_qty: 2 },
			{ item_code: "ITEM-2", remaining_qty: 4 },
		];
		expect(shouldPrecheckReturnItems(items)).toBe(false);
		const result = applyReturnPrecheck(items);
		expect(result.map((i) => i.selected)).toEqual([false, false]);
		expect(result.map((i) => i.return_qty)).toEqual([2, 4]);
	});

	it("does not pre-check when returnable qty is 0 or empty", () => {
		expect(shouldPrecheckReturnItems([])).toBe(false);
		expect(shouldPrecheckReturnItems(null)).toBe(false);
		expect(applyReturnPrecheck(undefined)).toEqual([]);

		const zeroItems = [{ item_code: "ITEM-1", remaining_qty: 0 }];
		expect(shouldPrecheckReturnItems(zeroItems)).toBe(false);
		const result = applyReturnPrecheck(zeroItems);
		expect(result[0].selected).toBe(false);
		expect(result[0].return_qty).toBe(0);
	});

	it("does not pre-check an already-fully-returned line", () => {
		const fullyReturned = [
			{ item_code: "ITEM-1", original_qty: 3, already_returned: 3, remaining_qty: 0 },
		];
		expect(shouldPrecheckReturnItems(fullyReturned)).toBe(false);
		expect(applyReturnPrecheck(fullyReturned)[0]).toMatchObject({
			selected: false,
			return_qty: 0,
		});

		const derivedFullyReturned = [
			{ item_code: "ITEM-1", original_qty: 3, already_returned: 3 },
		];
		expect(getReturnableQty(derivedFullyReturned[0])).toBe(0);
		expect(shouldPrecheckReturnItems(derivedFullyReturned)).toBe(false);
	});

	it("pre-checks the sole remaining line when another line is already fully returned", () => {
		const items = [
			{ item_code: "ITEM-1", original_qty: 2, already_returned: 2, remaining_qty: 0 },
			{ item_code: "ITEM-2", original_qty: 4, already_returned: 1, remaining_qty: 3 },
		];
		expect(shouldPrecheckReturnItems(items)).toBe(true);
		const result = applyReturnPrecheck(items);
		expect(result[0]).toMatchObject({ item_code: "ITEM-1", selected: false, return_qty: 0 });
		expect(result[1]).toMatchObject({ item_code: "ITEM-2", selected: true, return_qty: 3 });
	});
});
