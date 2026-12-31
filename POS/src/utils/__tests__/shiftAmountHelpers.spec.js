import { describe, expect, it } from "vitest"
import {
	calculateDenominationTotal,
	canSubmitClosingAmounts,
	denominationClosingAmount,
	emptyOpeningBalances,
	initializeClosingPayments,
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

	it("initializes serialized closing rows as unconfirmed until the cashier enters zero", () => {
		const apiResponse = [
			{
				mode_of_payment: "نقدي",
				payment_type: "Cash",
				closing_amount: 0.0,
				expected_amount: 100,
			},
			{
				mode_of_payment: "Vodafone Cash",
				payment_type: "Bank",
				closing_amount: 0.0,
				expected_amount: 50,
			},
		]
		const rows = initializeClosingPayments(apiResponse)
		expect(rows.map(({ closing_amount, _touched }) => [closing_amount, _touched])).toEqual([
			["", false],
			["", false],
		])
		expect(canSubmitClosingAmounts(rows)).toBe(false)

		rows[0].closing_amount = 0
		rows[0]._touched = true
		rows[1].closing_amount = "0"
		rows[1]._touched = true
		expect(canSubmitClosingAmounts(rows)).toBe(true)
		expect(isCashPayment(rows[0])).toBe(true)
		expect(isCashPayment(rows[1])).toBe(false)
	})

	it("accepts an unused method's empty count as a saved zero", () => {
		const rows = initializeClosingPayments([
			{ mode_of_payment: "نقدي", opening_amount: 0, expected_amount: 0, closing_amount: 0 },
			{ mode_of_payment: "فودافون كاش", opening_amount: 0, expected_amount: 0, closing_amount: 0 },
		])
		expect(rows[0].closing_amount).toBe("")
		expect(rows[1]).toMatchObject({ closing_amount: 0, _touched: true })
		expect(canSubmitClosingAmounts(rows)).toBe(false)
		rows[0].closing_amount = "4408"
		rows[0]._touched = true
		expect(canSubmitClosingAmounts(rows)).toBe(true)
	})

	it("requires a typed count for a custom-named cash drawer", () => {
		const [row] = initializeClosingPayments([
			{ mode_of_payment: "Till", is_cash_drawer: true, opening_amount: 0, expected_amount: 0, closing_amount: 0 },
		])
		expect(row).toMatchObject({ closing_amount: "", _touched: false })
	})

	it("auto-confirms zero for an idle Cash-named method explicitly marked as non-drawer", () => {
		const [row] = initializeClosingPayments([
			{ mode_of_payment: "Cash", is_cash_drawer: false, opening_amount: 0, expected_amount: 0, closing_amount: 0 },
		])
		expect(row).toMatchObject({ closing_amount: 0, _touched: true })
		expect(canSubmitClosingAmounts([row])).toBe(true)
	})

	it("requires a typed count for a used Cash-named method explicitly marked as non-drawer", () => {
		const [row] = initializeClosingPayments([
			{ mode_of_payment: "Cash", is_cash_drawer: false, expected_amount: 10, closing_amount: 0 },
		])
		expect(row).toMatchObject({ closing_amount: "", _touched: false })
		expect(canSubmitClosingAmounts([row])).toBe(false)
	})

	it.each(["نقدي", "Cash"])("requires a count for idle %s when the drawer flag is null", (mode) => {
		const [row] = initializeClosingPayments([
			{ mode_of_payment: mode, is_cash_drawer: null, opening_amount: 0, expected_amount: 0, closing_amount: 0 },
		])
		expect(row).toMatchObject({ closing_amount: "", _touched: false })
		expect(canSubmitClosingAmounts([row])).toBe(false)
	})

	it("accepts an idle Vodafone Cash wallet at zero when drawer flag is null", () => {
		const [row] = initializeClosingPayments([
			{ mode_of_payment: "Vodafone Cash", is_cash_drawer: null, opening_amount: 0, expected_amount: 0, closing_amount: 0 },
		])
		expect(row).toMatchObject({ closing_amount: 0, _touched: true })
		expect(canSubmitClosingAmounts([row])).toBe(true)
	})

	it.each([
		["expected amount", { expected_amount: 50 }],
		["opening amount", { opening_amount: 25 }],
		["net zero invoice movement", { has_movement: true }],
		["expense movement", { expense_amount: 10 }],
		["collection movement", {}, ["Wallet"]],
	])("requires a typed count for %s", (_, changes, modes = []) => {
		const [row] = initializeClosingPayments([
			{ mode_of_payment: "Wallet", opening_amount: 0, expected_amount: 0, closing_amount: 0, ...changes },
		], modes)
		expect(row).toMatchObject({ closing_amount: "", _touched: false })
		expect(canSubmitClosingAmounts([row])).toBe(false)
	})

	it("keeps a real shortage visible after a confirmed count", () => {
		const [row] = initializeClosingPayments([
			{ mode_of_payment: "Card", expected_amount: 100, closing_amount: 0 },
		])
		row.closing_amount = 80
		row._touched = true
		expect(canSubmitClosingAmounts([row])).toBe(true)
		expect(Number(row.closing_amount) - Number(row.expected_amount)).toBe(-20)
	})

	it("uses payment type for localized cash names and excludes wallet names containing cash", () => {
		expect(isCashPayment({ mode_of_payment: "نقدي", payment_type: "Cash" })).toBe(true)
		expect(isCashPayment({ mode_of_payment: "Till", payment_type: "Cash" })).toBe(true)
		expect(isCashPayment({ mode_of_payment: "Vodafone Cash", payment_type: "Bank" })).toBe(false)
		expect(isCashPayment({ mode_of_payment: "Cash", payment_type: "Phone" })).toBe(false)
	})

	it("requires valid touched amounts across every configured payment method", () => {
		const rows = [
			{ mode_of_payment: "Till", payment_type: "Cash", closing_amount: "0", _touched: true },
			{ mode_of_payment: "Card", payment_type: "Bank", closing_amount: 12.5, _touched: true },
			{ mode_of_payment: "Voucher", payment_type: "Phone", closing_amount: 0, _touched: true },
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
	})
})
