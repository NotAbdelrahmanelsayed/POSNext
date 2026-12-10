import { describe, expect, it } from "vitest"
import {
	isCreditOrAccountMethod,
	isDrawerCashMethod,
	resolveNonCashQuickFill,
} from "@/utils/nonCashQuickFill"

const CASH = {
	mode_of_payment: "نقدي",
	type: "Cash",
	account_type: "Cash",
}
const VODAFONE = {
	mode_of_payment: "فودافون كاش",
	type: "Cash",
	account_type: "Bank",
}
const INSTAPAY = {
	mode_of_payment: "انستا باي",
	type: "Bank",
	account_type: "Bank",
}
const RECEIVABLE_METHOD = {
	mode_of_payment: "Customer Account",
	type: "General",
	account_type: "Receivable",
}
const CREDIT_METHOD = {
	mode_of_payment: "Store Credit",
	type: "Credit",
	account_type: "Bank",
}

describe("isDrawerCashMethod", () => {
	it("treats drawer cash as cash and Bank-backed Vodafone Cash as non-cash", () => {
		expect(isDrawerCashMethod(CASH)).toBe(true)
		expect(isDrawerCashMethod(VODAFONE)).toBe(false)
		expect(isDrawerCashMethod(INSTAPAY)).toBe(false)
	})

	it("falls back to Mode of Payment type when account_type is missing", () => {
		expect(isDrawerCashMethod({ mode_of_payment: "Cash", type: "Cash" })).toBe(true)
		expect(isDrawerCashMethod({ mode_of_payment: "Card", type: "Bank" })).toBe(false)
	})
})

describe("isCreditOrAccountMethod", () => {
	it("flags receivable, credit, customer-credit and loyalty-wallet methods", () => {
		expect(isCreditOrAccountMethod(RECEIVABLE_METHOD)).toBe(true)
		expect(isCreditOrAccountMethod(CREDIT_METHOD)).toBe(true)
		expect(isCreditOrAccountMethod({ mode_of_payment: "Credit", is_customer_credit: true })).toBe(true)
		expect(isCreditOrAccountMethod(INSTAPAY, true)).toBe(true)
		expect(isCreditOrAccountMethod(VODAFONE, false)).toBe(false)
		expect(isCreditOrAccountMethod(INSTAPAY, false)).toBe(false)
	})
})

describe("resolveNonCashQuickFill", () => {
	const base = {
		enabled: true,
		method: VODAFONE,
		remainingAmount: 150,
		totalPaid: 0,
		paymentEntries: [],
		isWallet: false,
		selectedReceivableAccount: "",
	}

	it("fills the full remaining amount for a non-cash method when nothing is paid yet", () => {
		expect(resolveNonCashQuickFill(base)).toEqual({
			mode_of_payment: "فودافون كاش",
			amount: 150,
		})
		expect(
			resolveNonCashQuickFill({ ...base, method: INSTAPAY, remainingAmount: 99.999 }),
		).toEqual({
			mode_of_payment: "انستا باي",
			amount: 100,
		})
	})

	it("still fills when only a zero-amount cash row is present", () => {
		expect(
			resolveNonCashQuickFill({
				...base,
				paymentEntries: [{ mode_of_payment: "نقدي", amount: 0 }],
			}),
		).toEqual({
			mode_of_payment: "فودافون كاش",
			amount: 150,
		})
	})

	it("does not fill when there is a partial existing payment (split payment)", () => {
		expect(
			resolveNonCashQuickFill({
				...base,
				remainingAmount: 100,
				totalPaid: 50,
				paymentEntries: [{ mode_of_payment: "نقدي", amount: 50 }],
			}),
		).toBeNull()

		expect(
			resolveNonCashQuickFill({
				...base,
				remainingAmount: 100,
				totalPaid: 0,
				paymentEntries: [{ mode_of_payment: "نقدي", amount: 50 }],
			}),
		).toBeNull()
	})

	it("does not fill for a cash method", () => {
		expect(resolveNonCashQuickFill({ ...base, method: CASH })).toBeNull()
		expect(
			resolveNonCashQuickFill({
				...base,
				method: { mode_of_payment: "Cash", type: "Cash" },
			}),
		).toBeNull()
	})

	it("does not fill when remaining/total is zero or negative", () => {
		expect(resolveNonCashQuickFill({ ...base, remainingAmount: 0 })).toBeNull()
		expect(resolveNonCashQuickFill({ ...base, remainingAmount: -10 })).toBeNull()
		expect(resolveNonCashQuickFill({ ...base, remainingAmount: 0.001 })).toBeNull()
	})

	it("excludes credit, customer-account, receivable and loyalty-wallet methods", () => {
		expect(resolveNonCashQuickFill({ ...base, method: RECEIVABLE_METHOD })).toBeNull()
		expect(resolveNonCashQuickFill({ ...base, method: CREDIT_METHOD })).toBeNull()
		expect(resolveNonCashQuickFill({ ...base, isWallet: true })).toBeNull()
		expect(
			resolveNonCashQuickFill({
				...base,
				selectedReceivableAccount: "Debtors - Shop",
			}),
		).toBeNull()
	})

	it("does nothing when not enabled (e.g. desktop / normal checkout)", () => {
		expect(resolveNonCashQuickFill({ ...base, enabled: false })).toBeNull()
	})
})
