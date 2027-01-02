/**
 * Figures for «عرض الوردية»: the open shift so far, read from the same
 * closing preview the close screen uses, so both screens show one truth.
 * Nothing here closes or changes the shift.
 */

const num = (value) => {
	const n = Number.parseFloat(value);
	return Number.isFinite(n) ? n : 0;
};

export function summarizeShift(data, { hideExpectedAmount = false } = {}) {
	if (!data) return null;
	const transactions = Array.isArray(data.pos_transactions) ? data.pos_transactions : [];
	const salesCount = data.sales_count || transactions.filter((t) => !t.is_return).length;
	const rows = Array.isArray(data.payment_reconciliation) ? data.payment_reconciliation : [];
	const cashRows = rows.filter((row) => row.is_cash_drawer);
	return {
		profile: data.pos_profile || "",
		startedAt: data.period_start_date || null,
		sales: num(data.sales_total ?? data.grand_total),
		salesCount,
		returns: Math.abs(num(data.returns_total)),
		returnsCount: num(data.returns_count),
		netSales: num(data.grand_total),
		expenses: num(data.expenses_total),
		expensesCount: num(data.expenses_count),
		// The cash expected in the drawer right now. Hidden when the shop counts
		// the drawer blind at closing, exactly like the close screen.
		cashInDrawer: hideExpectedAmount || cashRows.length === 0
			? null
			: cashRows.reduce((sum, row) => sum + num(row.expected_amount), 0),
	};
}
