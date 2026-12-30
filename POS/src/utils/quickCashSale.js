/**
 * Phone one-tap cash sale («ادفع نقدًا»).
 *
 * Pure helpers only: they pick the cash drawer method and build the same
 * payment-completed payload PaymentDialog emits for an exact cash payment.
 * The sale itself still goes through POSSale's handlePaymentCompleted, so the
 * online submit, offline queue, credit checks and discount caps are unchanged.
 */

import { roundCurrency } from "@/utils/currency"

/** Phone layout only; tablets and desktop keep the existing flow. */
export const QUICK_SALE_MAX_WIDTH = 640

export function isPhoneWidth(width) {
	return Number(width) > 0 && Number(width) < QUICK_SALE_MAX_WIDTH
}

/** Synchronous gate shared by quick-cash taps and the checkout submit guard. */
export function canStartQuickCash({ busy, isSubmitting, pendingPayment, isOffline }) {
	return !busy && !isSubmitting && !pendingPayment && !isOffline
}

function lower(value) {
	return String(value || "").toLowerCase()
}

/**
 * The drawer cash method of the profile, or null.
 *
 * The linked account type decides first: a wallet such as Vodafone Cash may
 * have Mode of Payment type "Cash" but a Bank account, and it is not drawer cash.
 * Only when the account type is unknown does the Mode of Payment type decide.
 * Among cash methods, the profile default wins.
 */
export function pickCashMethod(methods) {
	if (!Array.isArray(methods)) return null
	const cash = methods.filter((method) => {
		if (!method?.mode_of_payment) return false
		const accountType = lower(method.account_type)
		if (accountType) return accountType === "cash"
		return lower(method.type) === "cash"
	})
	return cash.find((method) => Number(method.default) === 1) || cash[0] || null
}

/**
 * Why a one-tap cash sale cannot run, or null when it can.
 * Every reason except "empty" and "busy" falls back to the normal payment dialog.
 */
export function quickSaleBlocker({
	itemCount,
	grandTotal,
	targetDoctype,
	salesPersonsRequired,
	isOffline,
	isSubmitting,
	cashMethod,
}) {
	if (!itemCount) return "empty"
	if (isSubmitting) return "busy"
	if (!(roundCurrency(grandTotal) > 0)) return "zero_total"
	if (targetDoctype && targetDoctype !== "Sales Invoice") return "not_invoice"
	// PaymentDialog requires a sales person when the feature is on (online only).
	if (salesPersonsRequired && !isOffline) return "sales_person"
	if (!cashMethod) return "no_cash_method"
	return null
}

/** Same shape PaymentDialog.completePayment() emits for one exact cash row. */
export function buildQuickCashPayment(cashMethod, grandTotal) {
	const amount = roundCurrency(grandTotal)
	return {
		payments: [
			{
				mode_of_payment: cashMethod.mode_of_payment,
				amount,
				type: cashMethod.type || "Cash",
				is_wallet_payment: false,
			},
		],
		change_amount: 0,
		is_partial_payment: false,
		paid_amount: amount,
		outstanding_amount: 0,
		sales_team: null,
		delivery_date: null,
		write_off_amount: 0,
		is_write_off: false,
		receivable_account: null,
		is_credit_sale: false,
	}
}

/**
 * The method the payment dialog selects first: the drawer cash method when the
 * profile has one, otherwise the profile default, otherwise the first method.
 * A wallet that is the profile default must not win over cash.
 */
export function pickDefaultPaymentMethod(methods) {
	if (!Array.isArray(methods) || !methods.length) return null
	return pickCashMethod(methods) || methods.find((m) => Number(m.default) === 1) || methods[0]
}

/**
 * Items with stock first, the rest after, each group keeping its order.
 * Client-side only: it reorders the page already loaded, never the server query.
 */
export function inStockFirst(items) {
	if (!Array.isArray(items)) return []
	const qty = (item) => Number(item?.actual_qty ?? item?.stock_qty ?? 0)
	const inStock = []
	const rest = []
	for (const item of items) (qty(item) > 0 ? inStock : rest).push(item)
	return rest.length && inStock.length ? [...inStock, ...rest] : items
}

/**
 * The cart customer to use when none is chosen: the profile's default customer,
 * or null when the profile has none (the caller then asks for a customer).
 */
export function profileDefaultCustomer(cartCustomer, profileCustomer) {
	if (cartCustomer?.name || (typeof cartCustomer === "string" && cartCustomer)) return null
	if (!profileCustomer) return null
	return { name: profileCustomer, customer_name: profileCustomer }
}
