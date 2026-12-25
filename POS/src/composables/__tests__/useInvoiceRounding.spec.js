import { createPinia, setActivePinia } from "pinia"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { initPrecision, roundCurrency } from "@/utils/currency"

vi.mock("frappe-ui", () => ({ createResource: () => ({ submit: vi.fn(), fetch: vi.fn(), reload: vi.fn(), data: null }), call: vi.fn() }))
vi.mock("@/utils/offline", () => ({ isOffline: () => true, getCachedItem: vi.fn() }))
vi.mock("@/stores/serialNumber", () => ({ useSerialNumberStore: () => ({ returnSerials: vi.fn() }) }))
const { useInvoice } = await import("../useInvoice")

const BANKERS = "Banker's Rounding"
const LEGACY = "Banker's Rounding (legacy)"
const COMMERCIAL = "Commercial Rounding"

const usePrecision = (currency, rounding_method) => initPrecision({ currency, rounding_method })

function product(item_code, rate) {
	return { item_code, rate, price_list_rate: rate, uom: "Nos", stock_uom: "Nos", conversion_factor: 1 }
}

function cartLine(rate, qty) {
	const invoice = useInvoice()
	invoice.addItem(product("ITEM", rate), qty)
	return { invoice, item: invoice.invoiceItems.value[0] }
}

/** Unit rate in the payload. ERPNext saves this rate x qty, rounded: it must be the screen total. */
function submittedRate(invoice) {
	const [row] = invoice.formatItemsForSubmission(invoice.invoiceItems.value)
	expect(roundCurrency(row.rate * row.qty)).toBe(invoice.grandTotal.value)
	return row.rate
}

describe("invoice rounding matches ERPNext calculate_item_values", () => {
	beforeEach(() => {
		setActivePinia(createPinia())
		usePrecision(2, BANKERS)
	})
	afterEach(() => usePrecision(2, BANKERS))

	// Expected rate and total calculated with the rounding functions of frappe.utils.data:
	// flt(flt(price) * (1.0 - pct / 100.0)), then flt(rate * qty)
	it.each([
		[BANKERS, 2, 75.5, 1, 7, 70.22, 70.22],
		[BANKERS, 2, 75.5, 3, 7, 70.22, 210.66],
		[COMMERCIAL, 2, 75.5, 3, 7, 70.22, 210.66],
		[BANKERS, 2, 75.5, -3, 7, 70.22, -210.66],
		[BANKERS, 2, 1, 1, 12.5, 0.88, 0.88],
		[COMMERCIAL, 2, 1, 1, 12.5, 0.88, 0.88],
		[BANKERS, 2, 1, 1, 42.5, 0.58, 0.58],
		[COMMERCIAL, 2, 1, 1, 42.5, 0.58, 0.58],
		[BANKERS, 2, 1, 3, 37.5, 0.62, 1.86],
		[LEGACY, 2, 1, 3, 37.5, 0.63, 1.89],
		[COMMERCIAL, 2, 1, 3, 37.5, 0.63, 1.89],
		[BANKERS, 2, 1.125, 0.06, 40, 0.67, 0.04],
		[COMMERCIAL, 2, 1.125, 0.06, 40, 0.68, 0.04],
		[BANKERS, 0, 5, 3, 50, 2, 6],
		[LEGACY, 0, 5, 3, 50, 2, 6],
		[COMMERCIAL, 0, 5, 3, 50, 3, 9],
		[BANKERS, 3, 1, 1, 12.55, 0.874, 0.874],
		[LEGACY, 3, 1, 1, 12.55, 0.875, 0.875],
		[COMMERCIAL, 3, 1, 1, 12.55, 0.875, 0.875],
	])("%s, precision %i: price %f, qty %f, less %f percent", (method, precision, price, qty, pct, rate, total) => {
		usePrecision(precision, method)
		const { invoice, item } = cartLine(price, 1)
		item.quantity = qty
		invoice.rebuildIncrementalCache()
		invoice.updateItemDiscount("ITEM", pct)
		expect(submittedRate(invoice)).toBe(rate)
		expect(invoice.grandTotal.value).toBe(total)
	})

	it("submits the shown rate for a decimal quantity with tax included", () => {
		const { invoice } = cartLine(0.03, 0.5)
		invoice.taxRules.value = [{ charge_type: "On Net Total", rate: 14 }]
		invoice.setTaxInclusive(true)
		invoice.updateItemDiscount("ITEM", 20)
		expect(submittedRate(invoice)).toBe(0.02)
		expect(invoice.grandTotal.value).toBe(0.01)
	})

	// (3 x price - amount) / 3 rounded, then x 3
	it.each([
		[2, 75.5, 10, 72.17, 216.51],
		[0, 75, 10, 72, 216],
		[3, 1, 0.1, 0.967, 2.901],
	])("precision %i: 3 x %f less a fixed %f", (precision, price, amount, rate, total) => {
		usePrecision(precision, BANKERS)
		const { invoice, item } = cartLine(price, 3)
		item.discount_amount = amount
		invoice.recalculateItem(item)
		invoice.rebuildIncrementalCache()
		expect(submittedRate(invoice)).toBe(rate)
		expect(invoice.grandTotal.value).toBe(total)
	})

	it("takes a whole-bill discount off the rounded lines", () => {
		const { invoice } = cartLine(75.5, 3)
		invoice.updateItemDiscount("ITEM", 7)
		invoice.applyDiscount({ amount: 5, base_amount: 226.5 })
		expect(invoice.grandTotal.value).toBe(205.66)
	})

	it("rounds the sum of the lines' tax, not each line", () => {
		const { invoice } = cartLine(0.05, 1)
		invoice.addItem(product("OTHER", 0.05), 1)
		invoice.taxRules.value = [{ charge_type: "On Net Total", rate: 10 }]
		invoice.setTaxInclusive(false)
		expect(invoice.totalTax.value).toBe(0.01)
		expect(invoice.grandTotal.value).toBe(0.11)
	})

	// Total: net + round(net x rate / 100), from the lines that stay in the cart
	it.each([
		[15, 10.5, 999, 12.08],
		[15, 9.5, 999, 10.92],
		[15, 149.9, 4500, 172.38],
		[5, 99.5, 4500, 104.48],
	])("%i%% tax: %f stays exact after a line of %f comes and goes", (rate, kept, other, total) => {
		const { invoice } = cartLine(kept, 1)
		invoice.taxRules.value = [{ charge_type: "On Net Total", rate }]
		invoice.setTaxInclusive(false)
		expect(invoice.grandTotal.value).toBe(total)

		invoice.addItem(product("OTHER", other), 1)
		invoice.updateItemQuantity("OTHER", 3)
		invoice.updateItemDiscount("OTHER", 7)
		invoice.updateItemQuantity("ITEM", 3)
		invoice.updateItemQuantity("ITEM", 1)
		invoice.removeItem("OTHER")
		expect(invoice.subtotal.value).toBe(kept)
		expect(invoice.totalDiscount.value).toBe(0)
		expect(invoice.grandTotal.value).toBe(total)
	})

	it("sums the payments fresh", () => {
		const { invoice } = cartLine(10, 1)
		invoice.addPayment({ mode_of_payment: "Cash", amount: 0.1 })
		invoice.addPayment({ mode_of_payment: "Card", amount: 999.7 })
		invoice.removePayment(1)
		expect(invoice.totalPaid.value).toBe(0.1)
	})

	it.each([true, false])("submits a manually edited rate (tax included: %s)", (inclusive) => {
		const { invoice } = cartLine(100, 1)
		invoice.setTaxInclusive(inclusive)
		invoice.updateItemRate("ITEM", 80, true)
		invoice.addItem(product("ITEM", 100), 1)
		expect(submittedRate(invoice)).toBe(80)
		expect(invoice.grandTotal.value).toBe(160)
	})

	it("prices a restored line that has no discounted rate yet", () => {
		const { invoice, item } = cartLine(75.5, 3)
		item.discount_percentage = 7
		item.discounted_rate = undefined
		invoice.rebuildIncrementalCache()
		expect(submittedRate(invoice)).toBe(70.22)
	})
})

describe("roundCurrency matches frappe.utils.data", () => {
	afterEach(() => usePrecision(2, BANKERS))

	it.each([
		[BANKERS, 2, -0.035, -0.04],
		[LEGACY, 2, -0.035, -0.03],
		[COMMERCIAL, 2, -0.025, -0.03],
		[COMMERCIAL, 0, 4.5, 5],
		[COMMERCIAL, 0, 4.499999999999999, 4],
		[null, 2, 0.625, 0.63], // empty setting: Frappe uses the legacy method
	])("%s, precision %i: %f", (method, precision, value, expected) => {
		usePrecision(precision, method)
		expect(roundCurrency(value)).toBe(expected)
	})
})
