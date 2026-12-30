import { roundCurrency } from "@/utils/currency"
import { isCashPaymentMode } from "@/utils/paymentMode"

/** Keep non-cash tender intact and return change only from drawer cash. */
export function prepareDuePayment(paymentData, outstandingAmount) {
	if (!Number.isFinite(Number(outstandingAmount)) || Number(outstandingAmount) <= 0) return null
	const outstanding = roundCurrency(Number(outstandingAmount))
	if (outstanding <= 0 || !Array.isArray(paymentData?.payments) || !paymentData.payments.length) return null
	const payments = []
	for (const payment of paymentData.payments) {
		const amount = Number(payment.amount)
		if (!Number.isFinite(amount) || amount < 0) return null
		payments.push({ ...payment, amount: roundCurrency(amount) })
	}
	const tendered = roundCurrency(payments.reduce((sum, payment) => sum + payment.amount, 0))
	if (tendered <= 0) return null
	const change = Math.max(0, roundCurrency(tendered - outstanding))
	const cash = roundCurrency(payments.filter(isCashPaymentMode).reduce((sum, payment) => sum + payment.amount, 0))
	if (cash < change) return null
	let excess = change
	for (let index = payments.length - 1; index >= 0 && excess > 0; index--) {
		if (!isCashPaymentMode(payments[index])) continue
		const reduction = Math.min(payments[index].amount, excess)
		payments[index].amount = roundCurrency(payments[index].amount - reduction)
		excess = roundCurrency(excess - reduction)
	}
	return { ...paymentData, payments: payments.filter((payment) => payment.amount > 0), change_amount: change }
}
