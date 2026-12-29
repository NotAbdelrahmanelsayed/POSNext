export const DEFAULT_CASH_DENOMINATIONS = [1, 2, 5, 10, 20, 50, 100, 200, 500]

export function isCashPayment(payment) {
	return String(payment?.mode_of_payment || "")
		.toLowerCase()
		.includes("cash")
}

export function isValidClosingCount(value) {
	return (
		value !== null &&
		value !== undefined &&
		value !== "" &&
		Number.isFinite(Number(value)) &&
		Number(value) >= 0
	)
}

export function canSubmitClosingAmounts(payments) {
	return (
		Array.isArray(payments) &&
		payments.every(
			(payment) =>
				payment._touched && isValidClosingCount(payment.closing_amount),
		)
	)
}

export function calculateDenominationTotal(
	counts,
	denominations = DEFAULT_CASH_DENOMINATIONS,
) {
	return denominations.reduce((total, denomination) => {
		const count = Number(counts?.[denomination])
		return (
			total +
			denomination *
				(Number.isFinite(count) && count > 0 ? Math.floor(count) : 0)
		)
	}, 0)
}

export function denominationClosingAmount(
	counts,
	denominations = DEFAULT_CASH_DENOMINATIONS,
) {
	return calculateDenominationTotal(counts, denominations).toFixed(2)
}

export function emptyOpeningBalances(methods) {
	return Object.fromEntries(
		methods.map((method) => [method.mode_of_payment, 0]),
	)
}
