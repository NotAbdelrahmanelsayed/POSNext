import { roundCurrency } from "@/utils/currency"

/** Prepare due collection rows while keeping cash change out of the server payment. */
export function prepareDuePayment(paymentData, outstandingAmount) {
	const payments = (paymentData?.payments || []).map((payment) => ({ ...payment }))
	const outstanding = Math.max(0, roundCurrency(outstandingAmount))
	const tendered = roundCurrency(
		payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0),
	)
	if (tendered <= outstanding) return { ...paymentData, payments }

	const cashOnly = payments.length > 0 && payments.every((payment) =>
		String(payment.type || "").toLowerCase() === "cash" && !payment.is_wallet_payment,
	)
	if (!cashOnly || roundCurrency(paymentData?.change_amount || 0) <= 0) return null

	let excess = roundCurrency(tendered - outstanding)
	for (let index = payments.length - 1; index >= 0 && excess > 0; index--) {
		const amount = roundCurrency(payments[index].amount || 0)
		const reduction = Math.min(amount, excess)
		payments[index].amount = roundCurrency(amount - reduction)
		excess = roundCurrency(excess - reduction)
	}
	return { ...paymentData, payments }
}
