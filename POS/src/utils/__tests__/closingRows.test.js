import { describe, expect, it } from "vitest";
import { splitPaymentRows, isCashDrawer, isCashMethod } from "../closingRows";

const r = (m, o = {}) => ({ mode_of_payment: m, expected_amount: 0, opening_amount: 0, ...o });

describe("splitPaymentRows", () => {
	it("puts cash first even when listed later", () => {
		const { primary } = splitPaymentRows([r("Card", { expected_amount: 5 }), r("Cash")]);
		expect(primary.map((x) => x.mode_of_payment)).toEqual(["Cash", "Card"]);
	});
	it("collapses idle methods but keeps cash visible when idle", () => {
		const { primary, others } = splitPaymentRows([r("Cash"), r("Card"), r("Wallet", { expected_amount: 10 })]);
		expect(primary.map((x) => x.mode_of_payment)).toEqual(["Cash", "Wallet"]);
		expect(others.map((x) => x.mode_of_payment)).toEqual(["Card"]);
	});
	it("keeps methods with transactions, entered amounts or expenses", () => {
		const rows = [r("A"), r("B", { closing_amount: 3 }), r("C", { expense_amount: 1 }), r("D"), r("E", { has_movement: true })];
		const { primary, others } = splitPaymentRows(rows, ["A"]);
		expect(primary.map((x) => x.mode_of_payment)).toEqual(["A", "B", "C", "E"]);
		expect(others.map((x) => x.mode_of_payment)).toEqual(["D"]);
	});
	it("keeps the same row objects and handles empty input", () => {
		const row = r("Cash");
		expect(splitPaymentRows([row]).primary[0]).toBe(row);
		expect(splitPaymentRows(undefined)).toEqual({ primary: [], others: [] });
	});
	it("does not treat wallets named cash as the cash drawer", () => {
		expect(isCashMethod("Vodafone Cash")).toBe(false);
		expect(isCashMethod("نقدي")).toBe(true);
	});
	it("obeys an explicit drawer flag and uses the name only when the flag is missing", () => {
		expect(isCashDrawer(r("Cash", { is_cash_drawer: false }))).toBe(false);
		expect(isCashDrawer(r("Cash", { is_cash_drawer: 0 }))).toBe(false);
		expect(isCashDrawer(r("Custom till", { is_cash_drawer: true }))).toBe(true);
		expect(isCashDrawer(r("Custom till", { is_cash_drawer: 1 }))).toBe(true);
		expect(isCashDrawer(r("Cash"))).toBe(true);
		expect(isCashDrawer(r("نقدي", { is_cash_drawer: null }))).toBe(true);
		expect(isCashDrawer(r("Cash", { is_cash_drawer: null }))).toBe(true);
		expect(isCashDrawer(r("Vodafone Cash", { is_cash_drawer: null }))).toBe(false);
	});
	it("groups an explicitly non-drawer Cash method with other idle methods", () => {
		const { primary, others } = splitPaymentRows([
			r("Till", { is_cash_drawer: true }),
			r("Cash", { is_cash_drawer: false }),
		]);
		expect(primary.map((x) => x.mode_of_payment)).toEqual(["Till"]);
		expect(others.map((x) => x.mode_of_payment)).toEqual(["Cash"]);
	});
});
