// Display-only ordering of payment rows in the close-shift dialog.
// Never changes amounts, only which rows are shown first or collapsed.

const CASH_NAMES = new Set(["cash", "نقد", "نقدي", "نقدا", "نقداً", "كاش"]);

export function isCashMethod(name) {
	return CASH_NAMES.has(String(name || "").trim().toLowerCase());
}

function num(v) {
	const n = Number.parseFloat(v);
	return Number.isFinite(n) ? n : 0;
}

export function hasActivity(row, paymentModes = new Set()) {
	return (
		num(row.expected_amount) !== 0 ||
		num(row.opening_amount) !== 0 ||
		num(row.expense_amount) !== 0 ||
		num(row.loan_amount) !== 0 ||
		num(row.closing_amount) !== 0 ||
		paymentModes.has(row.mode_of_payment)
	);
}

/**
 * Returns { primary, others }: cash first, then methods with activity;
 * `others` are idle methods to hide under a toggle. Same row objects, same order otherwise.
 * @param {Array} rows payment_reconciliation rows
 * @param {Array} extraModes mode names with transactions (e.g. pos_payments)
 */
export function splitPaymentRows(rows, extraModes = []) {
	const modes = new Set(extraModes);
	const list = Array.isArray(rows) ? rows : [];
	const cash = list.filter((r) => isCashMethod(r.mode_of_payment));
	const rest = list.filter((r) => !isCashMethod(r.mode_of_payment));
	return {
		primary: [...cash, ...rest.filter((r) => hasActivity(r, modes))],
		others: rest.filter((r) => !hasActivity(r, modes)),
	};
}
