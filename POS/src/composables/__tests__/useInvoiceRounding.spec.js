import { createPinia, setActivePinia } from "pinia"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("frappe-ui", () => ({ createResource: () => ({ submit: vi.fn(), fetch: vi.fn(), reload: vi.fn(), data: null }), call: vi.fn() }))
vi.mock("@/utils/offline", () => ({ isOffline: () => true, getCachedItem: vi.fn() }))
vi.mock("@/stores/serialNumber", () => ({ useSerialNumberStore: () => ({ returnSerials: vi.fn() }) }))
const { useInvoice } = await import("../useInvoice")

function itemFor(qty) {
	const invoice = useInvoice()
	invoice.addItem({ item_code: `A-${qty}`, rate: 75.5, price_list_rate: 75.5, uom: "Nos", stock_uom: "Nos", conversion_factor: 1 }, qty)
	return { invoice, item: invoice.invoiceItems.value[0] }
}

describe("invoice rounding matches ERPNext unit-rate rounding", () => {
	beforeEach(() => setActivePinia(createPinia()))

	it.each([[1, 70.21], [3, 210.63], [7, 491.47]])("rounds 7% discount per unit for qty %i", (qty, expected) => {
		const { invoice, item } = itemFor(qty)
		item.discount_percentage = 7
		invoice.recalculateItem(item)
		expect(invoice.grandTotal.value).toBe(expected)
	})

	it("keeps amount and whole bill discounts in currency precision", () => {
		const { invoice, item } = itemFor(3)
		item.discount_amount = 10
		invoice.recalculateItem(item)
		expect(item.amount).toBe(216.5)
		invoice.applyDiscount({ discount_type: "Amount", discount_amount: 5, base_amount: 226.5 })
		expect(invoice.grandTotal.value).toBe(211.5)
	})

	it("applies the rounded unit amount before extracting inclusive tax", () => {
		const { invoice, item } = itemFor(3)
		invoice.taxRules.value = [{ charge_type: "On Net Total", rate: 7 }]
		invoice.setTaxInclusive(true)
		item.discount_percentage = 7
		invoice.recalculateItem(item)
		expect(invoice.grandTotal.value).toBe(210.63)
	})

	it("preserves the sign for a return of the same discounted line", () => {
		const { invoice, item } = itemFor(3)
		item.quantity = -3
		item.discount_percentage = 7
		invoice.recalculateItem(item)
		expect(item.amount).toBe(-210.63)
	})
})
