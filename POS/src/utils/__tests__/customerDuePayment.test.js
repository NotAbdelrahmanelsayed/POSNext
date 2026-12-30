import { describe, expect, it } from "vitest"
import { prepareDuePayment } from "@/utils/customerDuePayment"

describe("customer due payment overpayment handling", () => {
	it("applies 350 from a 500 cash tender and preserves 150 change", () => {
		const payload = {
			payments: [{ mode_of_payment: "Cash", amount: 500, type: "Cash" }],
			change_amount: 150,
		}
		const result = prepareDuePayment(payload, 350)
		expect(result.payments[0].amount).toBe(350)
		expect(result.change_amount).toBe(150)
	})

	it.each([
		{ mode_of_payment: "Card", type: "Bank", amount: 500 },
		{ mode_of_payment: "Wallet", type: "Cash", amount: 500, is_wallet_payment: true },
	])("blocks non-cash 500 against 350 debt: $mode_of_payment", (payment) => {
		expect(prepareDuePayment({ payments: [payment], change_amount: 0 }, 350)).toBeNull()
	})

	it("caps each tender path against the same invoice or aggregate outstanding balance", () => {
		const payload = {
			payments: [{ mode_of_payment: "Cash", amount: 500, type: "Cash" }],
			change_amount: 150,
		}
		expect(prepareDuePayment(payload, 350).payments[0].amount).toBe(350)
		expect(prepareDuePayment(payload, 350).payments[0].amount).toBe(350)
	})
})


describe("due tender validation", () => {
	it("keeps Card 200 and caps Cash 200 to 150 with 50 change", () => {
		const payments = [{ mode_of_payment: "Card", type: "Bank", amount: 200 }, { mode_of_payment: "Cash", type: "Cash", amount: 200 }]
		const result = prepareDuePayment({ payments }, 350)
		expect(result.payments.map((row) => row.amount)).toEqual([200, 150])
		expect(result.change_amount).toBe(50)
		expect(payments[1].amount).toBe(200)
	})
	it("rejects 400 Card plus zero Cash", () => {
		expect(prepareDuePayment({ payments: [{ mode_of_payment: "Card", type: "Bank", amount: 400 }, { mode_of_payment: "Cash", type: "Cash", amount: 0 }] }, 350)).toBeNull()
	})
	it.each([0, -1, NaN, Infinity, 'invalid'])("rejects invalid tender %s", (amount) => {
		expect(prepareDuePayment({ payments: [{ amount, type: "Cash" }] }, 350)).toBeNull()
	})
	it.each([0, -1, NaN, Infinity])("rejects invalid outstanding %s", (outstanding) => {
		expect(prepareDuePayment({ payments: [{ amount: 350, type: "Cash" }] }, outstanding)).toBeNull()
	})
	it.each([350.004, 349.999])("normalizes currency rounding %s", (amount) => {
		const result = prepareDuePayment({ payments: [{ amount, type: "Bank" }] }, 350)
		expect(result.payments[0].amount).toBe(350)
		expect(result.change_amount).toBe(0)
	})
	it("rejects Vodafone Cash even with Cash metadata or a wallet flag", () => {
		for (const type of ['Bank', 'Cash']) expect(prepareDuePayment({ payments: [{ mode_of_payment: 'Vodafone Cash', type, is_wallet_payment: true, amount: 500 }] }, 350)).toBeNull()
	})
})
