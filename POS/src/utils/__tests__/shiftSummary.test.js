import { describe, expect, it } from "vitest";
import { summarizeShift } from "../shiftSummary";

const preview = (over = {}) => ({
	pos_profile: "Main",
	period_start_date: "2027-01-02 09:00:00",
	sales_total: 920,
	sales_count: 3,
	grand_total: 770,
	returns_total: -150,
	returns_count: 1,
	expenses_total: 40,
	expenses_count: 1,
	pos_transactions: [
		{ sales_invoice: "A" }, { sales_invoice: "B" }, { sales_invoice: "C" }, { sales_invoice: "R", is_return: 1 },
	],
	payment_reconciliation: [
		{ mode_of_payment: "Cash", expected_amount: 530, is_cash_drawer: 1 },
		{ mode_of_payment: "Wallet", expected_amount: 200, is_cash_drawer: 0 },
	],
	...over,
});

describe("summarizeShift", () => {
	it("shows sales, returns, net sales, expenses and the cash expected in the drawer", () => {
		expect(summarizeShift(preview())).toEqual({
			profile: "Main",
			startedAt: "2027-01-02 09:00:00",
			sales: 920,
			salesCount: 3,
			returns: 150,
			returnsCount: 1,
			netSales: 770,
			expenses: 40,
			expensesCount: 1,
			cashInDrawer: 530,
		});
	});

	it("hides the expected cash when the shop counts the drawer blind", () => {
		expect(summarizeShift(preview(), { hideExpectedAmount: true }).cashInDrawer).toBeNull();
	});

	it("counts sale rows when the preview has no sales count, and falls back to net sales", () => {
		const s = summarizeShift(preview({ sales_count: 0, sales_total: undefined }));
		expect(s.salesCount).toBe(3);
		expect(s.sales).toBe(770);
	});

	it("handles an empty shift and a missing preview", () => {
		expect(summarizeShift(null)).toBeNull();
		const empty = summarizeShift({ period_start_date: "2027-01-02 09:00:00", payment_reconciliation: [] });
		expect(empty).toMatchObject({ sales: 0, salesCount: 0, returns: 0, netSales: 0, expenses: 0, cashInDrawer: null });
	});
});
