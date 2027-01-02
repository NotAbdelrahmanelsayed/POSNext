import { describe, expect, it } from "vitest";
import {
	applyReturnPrecheck,
	clampReturnQty,
	getReturnableQty,
	getStartingReturnQty,
	shouldPrecheckReturnItems,
} from "../returnPrecheck";

describe("returnPrecheck", () => {
	it("pre-checks the single returnable line, starting at one unit", () => {
		const items = [
			{ item_code: "ITEM-1", original_qty: 5, already_returned: 0, remaining_qty: 5 },
		];
		expect(shouldPrecheckReturnItems(items)).toBe(true);
		const result = applyReturnPrecheck(items);
		expect(result).toHaveLength(1);
		expect(result[0].selected).toBe(true);
		expect(result[0].return_qty).toBe(1);
	});

	it("pre-checks a partially-returned single line, starting at one unit", () => {
		const items = [
			{ item_code: "ITEM-1", original_qty: 5, already_returned: 2, remaining_qty: 3 },
		];
		expect(shouldPrecheckReturnItems(items)).toBe(true);
		const result = applyReturnPrecheck(items);
		expect(result[0].selected).toBe(true);
		expect(result[0].return_qty).toBe(1);
	});

	it("leaves all lines unchecked when there are 2+ returnable lines", () => {
		const items = [
			{ item_code: "ITEM-1", remaining_qty: 2 },
			{ item_code: "ITEM-2", remaining_qty: 4 },
		];
		expect(shouldPrecheckReturnItems(items)).toBe(false);
		const result = applyReturnPrecheck(items);
		expect(result.map((i) => i.selected)).toEqual([false, false]);
		expect(result.map((i) => i.return_qty)).toEqual([1, 1]);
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
		expect(result[1]).toMatchObject({ item_code: "ITEM-2", selected: true, return_qty: 1 });
	});

	it("starts a line with less than one unit left at what is left", () => {
		const [half] = applyReturnPrecheck([{ item_code: "CABLE-M", remaining_qty: 0.5 }]);
		expect(half).toMatchObject({ selected: true, return_qty: 0.5 });
		expect(getStartingReturnQty({ remaining_qty: 2.5 })).toBe(1);
		expect(getStartingReturnQty({ remaining_qty: 0 })).toBe(0);
	});

	it("keeps a return quantity above zero and at most what is left", () => {
		expect(clampReturnQty(5, 2)).toBe(2);
		expect(clampReturnQty(0, 2)).toBe(1);
		expect(clampReturnQty(-3, 2)).toBe(1);
		expect(clampReturnQty(Number.NaN, 2)).toBe(1);
		expect(clampReturnQty(1, 0.5)).toBe(0.5);
		expect(clampReturnQty(3, 2.5)).toBe(2.5);
		expect(clampReturnQty(1.5, 2.5)).toBe(1.5);
	});

	it("starts a line with IMEIs in full, because the screen cannot pick an IMEI", () => {
		expect(getStartingReturnQty({ remaining_qty: 2, serial_no: "350136201757869\n359990000000001" })).toBe(2);
		expect(getStartingReturnQty({ remaining_qty: 2, has_serial_no: 1 })).toBe(2);
		expect(getStartingReturnQty({ remaining_qty: 2, serial_no: "" })).toBe(1);
	});

	it("keeps a typed half metre instead of turning it into a whole metre", () => {
		expect(clampReturnQty(0.5, 2.5)).toBe(0.5);
		expect(clampReturnQty(0.25, 3)).toBe(0.25);
	});

	it("rounds away float noise", () => {
		expect(clampReturnQty(2.3 - 1, 2.3)).toBe(1.3);
	});

	it("lets the cashier return the full rest when the server sends it unrounded", () => {
		const rest = 2.3 - 1; // 1.2999999999999998 from the server
		const [line] = applyReturnPrecheck([{ item_code: "CABLE-M", remaining_qty: rest }]);
		expect(getReturnableQty(line)).toBe(1.3);
		const max = getReturnableQty({ remaining_qty: rest });
		expect(clampReturnQty(1.3, max)).toBeLessThanOrEqual(max);
		expect(clampReturnQty(0.3 + 1, max)).toBe(max);
	});
});
