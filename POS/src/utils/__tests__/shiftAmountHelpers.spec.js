import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import {
	calculateDenominationTotal,
	canSubmitClosingAmounts,
	denominationClosingAmount,
	emptyOpeningBalances,
	isCashPayment,
} from "../shiftAmountHelpers"

describe("shift amount helpers", () => {
	it("requires an explicit counted cash value while accepting confirmed zero", () => {
		const cash = {
			mode_of_payment: "Cash",
			closing_amount: "",
			_touched: false,
		}
		expect(canSubmitClosingAmounts([cash])).toBe(false)
		expect(
			canSubmitClosingAmounts([
				{ mode_of_payment: "Cash", closing_amount: 0, _touched: false },
			]),
		).toBe(false)
		cash.closing_amount = 0
		cash._touched = true
		expect(canSubmitClosingAmounts([cash])).toBe(true)
	})

	it("requires valid touched amounts across every configured payment method", () => {
		const rows = [
			{ mode_of_payment: "Cash", closing_amount: "0", _touched: true },
			{ mode_of_payment: "Card", closing_amount: 12.5, _touched: true },
			{ mode_of_payment: "Voucher", closing_amount: 0, _touched: true },
		]
		expect(canSubmitClosingAmounts(rows)).toBe(true)
		rows[1]._touched = false
		expect(canSubmitClosingAmounts(rows)).toBe(false)
		expect(isCashPayment(rows[0])).toBe(true)
		expect(isCashPayment(rows[1])).toBe(false)
	})

	it("totals denomination counts and supports applying the total as a cash count", () => {
		expect(calculateDenominationTotal({ 1: 2, 5: 3, 20: 1 }, [1, 5, 20])).toBe(
			37,
		)
		expect(calculateDenominationTotal({ 5: 1.8 }, [5])).toBe(5)
		expect(denominationClosingAmount({ 1: 2, 5: 3, 20: 1 }, [1, 5, 20])).toBe(
			"37.00",
		)
	})

	it("sets every opening payment method to zero for an empty drawer", () => {
		expect(
			emptyOpeningBalances([
				{ mode_of_payment: "Cash" },
				{ mode_of_payment: "Card" },
			]),
		).toEqual({ Cash: 0, Card: 0 })
		const openingDialog = readFileSync(
			new URL("../../components/ShiftOpeningDialog.vue", import.meta.url),
			"utf8",
		)
		expect(openingDialog).toContain('@click="startWithEmptyDrawer"')
		expect(openingDialog).toContain("openingBalances.value = emptyOpeningBalances(paymentMethods.value)")
		expect(openingDialog).toContain("openShift()")
	})

	it("keeps shift expense action visible with a large touch target", () => {
		const invoiceCart = readFileSync(
			new URL("../../components/sale/InvoiceCart.vue", import.meta.url),
			"utf8",
		)
		const action = invoiceCart.match(
			/<button(?=[^>]*data-testid="pos-expense-action")[\s\S]*?<\/button>/,
		)?.[0]
		expect(action).toContain("min-h-[52px]")
		expect(action).toContain("$emit('show-expense')")
	})
})
