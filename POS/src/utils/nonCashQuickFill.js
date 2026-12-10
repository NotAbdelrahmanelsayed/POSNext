/**
 * One-tap non-cash payment fill when PaymentDialog is opened from «دفع آخر».
 *
 * Pure decision helpers only: amounts, rounding, change/tender and submit
 * logic stay in PaymentDialog. This only decides whether tapping a method row
 * fills the full remaining amount immediately instead of requiring a second
 * tap on «سداد».
 */

import { roundCurrency } from "@/utils/currency"

function lower(value) {
	return String(value || "").trim().toLowerCase()
}

/**
 * True when the method represents drawer cash (same precedence as
 * quickCashSale.pickCashMethod: linked account_type wins over Mode of Payment
 * type, so a wallet such as Vodafone Cash with type "Cash" and account_type
 * "Bank" is treated as non-cash).
 */
export function isDrawerCashMethod(method) {
	if (!method?.mode_of_payment) return false
	const accountType = lower(method.account_type)
	if (accountType) return accountType === "cash"
	const type = lower(method.type)
	if (type) return type === "cash"
	const name = lower(method.mode_of_payment)
	return name === "cash" || name === "نقدي" || name === "نقدى"
}

/**
 * True for customer-credit, receivable/AR, or loyalty-wallet methods that must
 * never be auto-filled on a single tap.
 */
export function isCreditOrAccountMethod(method, isWallet = false) {
	if (!method) return false
	if (isWallet || method.is_wallet_payment) return true
	if (method.is_customer_credit || method.is_credit_sale) return true
	if (lower(method.account_type) === "receivable") return true
	if (lower(method.type) === "credit") return true
	return false
}

/**
 * Decide whether tapping `method` should immediately fill the full remaining
 * amount on that method.
 *
 * Returns `{ mode_of_payment, amount }` when eligible, or `null` when the tap
 * should only select the method.
 */
export function resolveNonCashQuickFill({
	enabled = false,
	method = null,
	remainingAmount = 0,
	totalPaid = 0,
	paymentEntries = [],
	isWallet = false,
	selectedReceivableAccount = "",
} = {}) {
	if (!enabled) return null
	if (!method?.mode_of_payment) return null
	if (selectedReceivableAccount) return null
	if (isDrawerCashMethod(method)) return null
	if (isCreditOrAccountMethod(method, isWallet)) return null

	const amount = roundCurrency(remainingAmount)
	if (!(amount > 0)) return null

	if (roundCurrency(totalPaid) > 0) return null
	if (
		Array.isArray(paymentEntries) &&
		paymentEntries.some((entry) => roundCurrency(entry?.amount || 0) > 0)
	) {
		return null
	}

	return {
		mode_of_payment: method.mode_of_payment,
		amount,
	}
}
