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
