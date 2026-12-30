import { describe, expect, it } from "vitest"
import {
	buildQuickCashPayment,
	canStartQuickCash,
	isPhoneWidth,
	pickCashMethod,
	quickSaleBlocker,
	pickDefaultPaymentMethod,
	inStockFirst,
	profileDefaultCustomer,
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
	it("rejects flagged wallets and bank types even with cash account metadata", () => {
		expect(pickCashMethod([{ ...CASH, is_wallet_payment: true }])).toBeNull()
		expect(pickCashMethod([{ ...CASH, type: "Bank" }])).toBeNull()
	})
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

describe("quick cash submission guard", () => {
	it("rejects a second tap while the first payment is pending", () => {
		const firstTap = { busy: true, isSubmitting: false, pendingPayment: true, isOffline: false }
		expect(canStartQuickCash(firstTap)).toBe(false)
		expect(canStartQuickCash({ ...firstTap, busy: false, pendingPayment: false })).toBe(true)
	})

	it("rejects offline quick payments and an existing checkout submit", () => {
		expect(canStartQuickCash({ busy: false, isSubmitting: false, pendingPayment: false, isOffline: true })).toBe(false)
		expect(canStartQuickCash({ busy: false, isSubmitting: true, pendingPayment: false, isOffline: false })).toBe(false)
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

describe("pickDefaultPaymentMethod", () => {
	it("prefers drawer cash over a wallet that is the profile default", () => {
		expect(pickDefaultPaymentMethod([VODAFONE, CASH])).toBe(CASH)
	})
	it("falls back to the profile default, then the first method", () => {
		const a = { mode_of_payment: "A", default: 0, account_type: "Bank" }
		const b = { mode_of_payment: "B", default: 1, account_type: "Bank" }
		expect(pickDefaultPaymentMethod([a, b])).toBe(b)
		expect(pickDefaultPaymentMethod([a])).toBe(a)
		expect(pickDefaultPaymentMethod([])).toBeNull()
	})
})

describe("inStockFirst", () => {
	it("puts in-stock items first and keeps each group's order", () => {
		const items = [
			{ item_code: "a", actual_qty: 0 },
			{ item_code: "b", actual_qty: 3 },
			{ item_code: "c", stock_qty: -1 },
			{ item_code: "d", actual_qty: 1 },
		]
		expect(inStockFirst(items).map((i) => i.item_code)).toEqual(["b", "d", "a", "c"])
	})
	it("returns the same array when nothing needs to move", () => {
		const items = [{ actual_qty: 1 }, { actual_qty: 2 }]
		expect(inStockFirst(items)).toBe(items)
		expect(inStockFirst(null)).toEqual([])
	})
})

describe("profileDefaultCustomer", () => {
	it("uses the profile customer only when the cart has none", () => {
		expect(profileDefaultCustomer(null, "Walk-in")).toEqual({ name: "Walk-in", customer_name: "Walk-in" })
		expect(profileDefaultCustomer({ name: "X" }, "Walk-in")).toBeNull()
		expect(profileDefaultCustomer("X", "Walk-in")).toBeNull()
		expect(profileDefaultCustomer(null, null)).toBeNull()
	})
})
