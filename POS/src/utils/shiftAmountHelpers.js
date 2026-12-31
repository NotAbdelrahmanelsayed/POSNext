import { hasActivity, isCashDrawer } from "./closingRows"

export const DEFAULT_CASH_DENOMINATIONS = [1, 2, 5, 10, 20, 50, 100, 200, 500]

export function isCashPayment(payment) {
	return payment?.payment_type === "Cash" || payment?.type === "Cash"
}

// Frappe serializes an unset currency field as zero. Only an idle method may
// use that zero without a count; the cash drawer always needs a typed count.
export function initializeClosingPayments(payments, extraModes = []) {
	const modes = new Set(extraModes)
	return (payments || []).map((payment) => {
		const amount = payment.closing_amount
		const hasSavedCount =
			amount !== null && amount !== undefined && amount !== "" && Number(amount) !== 0
		const isIdle = !isCashDrawer(payment) && !hasActivity(payment, modes)
		return {
			...payment,
			closing_amount: hasSavedCount ? amount : isIdle ? 0 : "",
			_touched: Boolean(hasSavedCount || isIdle),
		}
	})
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
		payments.every(isConfirmedClosingCount)
	)
}

export function isConfirmedClosingCount(payment) {
	return Boolean(payment._touched) && isValidClosingCount(payment.closing_amount)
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
