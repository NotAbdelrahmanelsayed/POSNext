import { describe, expect, it } from "vitest"
import {
	buildQuickCashPayment,
	isPhoneWidth,
	pickCashMethod,
	quickSaleBlocker,
} from "@/utils/quickCashSale"

const CASH = {
	mode_of_payment: "Cash",
	default: 0,
	type: "Cash",
	account_type: "Cash",
}
const VODAFONE = {
	mode_of_payment: "فودافون كاش",
	default: 1,
	type: "Cash",
	account_type: "Bank",
}
const INSTAPAY = {
	mode_of_payment: "انستا باي",
	default: 0,
	type: "Bank",
	account_type: "Bank",
}

describe("isPhoneWidth", () => {
	it.each([
		[390, true],
		[639, true],
		[640, false],
		[1024, false],
		[0, false],
	])("width %i -> %s", (width, expected) => {
		expect(isPhoneWidth(width)).toBe(expected)
	})
})

describe("pickCashMethod", () => {
	it("skips a default wallet whose account is a bank account", () => {
		expect(pickCashMethod([VODAFONE, CASH, INSTAPAY])).toBe(CASH)
	})

	it("prefers the default among drawer cash methods", () => {
		const shopCash = { ...CASH, mode_of_payment: "نقدي", default: 1 }
		expect(pickCashMethod([CASH, shopCash])).toBe(shopCash)
	})

	it("falls back to the Mode of Payment type when the account type is unknown", () => {
		const legacy = { mode_of_payment: "Cash", type: "Cash" }
		expect(pickCashMethod([INSTAPAY, legacy])).toBe(legacy)
	})

	it("returns null when the profile has no cash method", () => {
		expect(pickCashMethod([INSTAPAY, VODAFONE])).toBeNull()
		expect(pickCashMethod([])).toBeNull()
		expect(pickCashMethod(undefined)).toBeNull()
	})
})

describe("quickSaleBlocker", () => {
	const ready = {
		itemCount: 2,
		grandTotal: 240,
		targetDoctype: "Sales Invoice",
		salesPersonsRequired: false,
		isOffline: false,
		isSubmitting: false,
		cashMethod: CASH,
	}

	it("allows a normal cash sale", () => {
		expect(quickSaleBlocker(ready)).toBeNull()
	})

	it.each([
		[{ itemCount: 0 }, "empty"],
		[{ isSubmitting: true }, "busy"],
		[{ grandTotal: 0 }, "zero_total"],
		[{ grandTotal: 0.001 }, "zero_total"],
		[{ targetDoctype: "Sales Order" }, "not_invoice"],
		[{ salesPersonsRequired: true }, "sales_person"],
		[{ cashMethod: null }, "no_cash_method"],
	])("blocks %o as %s", (change, reason) => {
		expect(quickSaleBlocker({ ...ready, ...change })).toBe(reason)
	})

	it("does not require a sales person offline, like PaymentDialog", () => {
		expect(
			quickSaleBlocker({
				...ready,
				salesPersonsRequired: true,
				isOffline: true,
			}),
		).toBeNull()
	})
})

describe("buildQuickCashPayment", () => {
	it("pays the exact rounded total in cash with no change or credit", () => {
		const data = buildQuickCashPayment(CASH, 149.999)
		expect(data.payments).toEqual([
			{
				mode_of_payment: "Cash",
				amount: 150,
				type: "Cash",
				is_wallet_payment: false,
			},
		])
		expect(data.paid_amount).toBe(150)
		expect(data.change_amount).toBe(0)
		expect(data.outstanding_amount).toBe(0)
		expect(data.is_partial_payment).toBe(false)
		expect(data.is_credit_sale).toBe(false)
		expect(data.receivable_account).toBeNull()
		expect(data.write_off_amount).toBe(0)
	})
})
