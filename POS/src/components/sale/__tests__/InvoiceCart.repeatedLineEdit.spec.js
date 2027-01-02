// @vitest-environment jsdom
// #822: the edit dialog must save to the line that was opened, never to the
// first cart line with the same item and unit. Covers both line orders,
// editing either line, two batches and two serial numbers.
import { flushPromises, mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { describe, expect, it, vi } from "vitest"
import { watch } from "vue"

vi.hoisted(() => {
	globalThis.__ = (s, args) => (args ? s.replace(/\{(\d+)\}/g, (_, i) => args[i]) : s)
})
vi.mock("frappe-ui", () => ({
	FeatherIcon: { template: "<i />" },
	Button: { template: '<button v-bind="$attrs"><slot /></button>' },
	Dialog: { template: "<div><slot /></div>" },
	createResource: () => ({ submit: vi.fn(), reload: vi.fn(), fetch: vi.fn(), data: null }),
	call: vi.fn(async () => ({})),
}))
vi.mock("@/utils/apiWrapper", () => ({ call: vi.fn(async () => ({})) }))
vi.mock("@/composables/useToast", async () => {
	const { ref } = await import("vue")
	const showToast = ref(false)
	return {
		useToast: () => ({ showToast, showSuccess: vi.fn(), showError: vi.fn(), showWarning: vi.fn(), showInfo: vi.fn() }),
	}
})
vi.mock("@/utils/offline", () => ({ isOffline: () => false, getCachedItem: vi.fn() }))
vi.mock("@/utils/offline/workerClient", () => ({
	offlineWorker: new Proxy({}, { get: () => vi.fn(async () => []) }),
}))

const { default: InvoiceCart } = await import("../InvoiceCart.vue")
const { usePOSCartStore } = await import("@/stores/posCart")
const { usePOSSettingsStore } = await import("@/stores/posSettings")

const line = (overrides = {}) => ({
	item_code: "ITEM-1",
	item_name: "Item One",
	uom: "Nos",
	stock_uom: "Nos",
	uom_whole_map: { Nos: 0 },
	quantity: 1,
	rate: 100,
	price_list_rate: 100,
	...overrides,
})

async function mountCart(items) {
	setActivePinia(createPinia())
	const cart = usePOSCartStore()
	usePOSSettingsStore().settings = { allow_user_to_edit_item_discount: 1, max_discount_allowed: 0 }
	for (const item of items) cart.addItem(item, item.quantity, false, cart.posProfile)
	const wrapper = mount(InvoiceCart, {
		props: { items: cart.invoiceItems, subtotal: 0, grandTotal: 0, posProfile: "Test POS", currency: "EGP" },
		attrs: {
			onRemoveItem: (code, uom, lineId) => cart.removeItem(code, uom, lineId),
			onUpdateQuantity: (code, qty, uom, lineId) => cart.updateItemQuantity(code, qty, uom, lineId),
		},
		global: { mocks: { __: globalThis.__ }, stubs: { EditItemDialog: true, Teleport: true } },
	})
	const stop = watch(() => cart.invoiceItems, (rows) => wrapper.setProps({ items: rows }), { flush: "sync" })
	return { wrapper, cart, stop }
}

// Opens the edit dialog on the cart row at `index` and saves `changes`, the
// way EditItemDialog emits them (a typed price carries is_rate_manually_edited).
async function editRow(wrapper, cart, index, changes) {
	const target = cart.invoiceItems[index]
	await wrapper.findAll('[class*="hover:border-blue-300"]').at(index).trigger("click")
	const dialog = wrapper.findComponent({ name: "EditItemDialog" })
	dialog.vm.$emit("update-item", { ...target, ...changes })
	await flushPromises()
}

const lineTotal = (row) => row.quantity * row.rate

describe("#822 edit dialog saves to the opened repeated line", () => {
	it.each([
		{ order: "100 then 10", rates: [100, 10], edit: 1, expected: [100, 20] },
		{ order: "100 then 10", rates: [100, 10], edit: 0, expected: [200, 10] },
		{ order: "10 then 100", rates: [10, 100], edit: 1, expected: [10, 200] },
		{ order: "10 then 100", rates: [10, 100], edit: 0, expected: [20, 100] },
	])("cart $order, quantity 2 on row $edit", async ({ rates, edit, expected }) => {
		const { wrapper, cart, stop } = await mountCart(rates.map((rate) => line({ rate, price_list_rate: rate })))
		expect(cart.invoiceItems).toHaveLength(2)
		const before = cart.invoiceItems.map((row) => row._cart_line_id)
		await editRow(wrapper, cart, edit, { quantity: 2 })
		expect(cart.invoiceItems.map((row) => row._cart_line_id)).toEqual(before)
		expect(cart.invoiceItems.map(lineTotal)).toEqual(expected)
		expect(cart.invoiceItems[1 - edit].quantity).toBe(1)
		stop()
		wrapper.unmount()
	})

	it("keeps the issue example: 100 and 10, second line to 2 makes 120, not 30", async () => {
		const { wrapper, cart, stop } = await mountCart([line(), line({ rate: 10, price_list_rate: 10 })])
		await editRow(wrapper, cart, 1, { quantity: 2 })
		const total = cart.invoiceItems.reduce((sum, row) => sum + lineTotal(row), 0)
		expect(total).toBe(120)
		stop()
		wrapper.unmount()
	})

	it("changes the price of the opened line only", async () => {
		// Row 1, not row 0: the first row is also the first match by item and unit.
		const { wrapper, cart, stop } = await mountCart([line(), line({ rate: 10, price_list_rate: 10 })])
		await editRow(wrapper, cart, 1, { rate: 12, is_rate_manually_edited: 1, original_rate: 10 })
		expect(cart.invoiceItems.map((row) => row.rate)).toEqual([100, 12])
		stop()
		wrapper.unmount()
	})

	it("edits the second of two batches, not the first", async () => {
		const { wrapper, cart, stop } = await mountCart([
			line({ batch_no: "B-1", has_batch_no: 1 }),
			line({ batch_no: "B-2", has_batch_no: 1 }),
		])
		expect(cart.invoiceItems).toHaveLength(2)
		await editRow(wrapper, cart, 1, { quantity: 3 })
		expect(cart.invoiceItems.map((row) => [row.batch_no, row.quantity])).toEqual([["B-1", 1], ["B-2", 3]])
		stop()
		wrapper.unmount()
	})

	it("edits the second of two serial numbers, not the first", async () => {
		const { wrapper, cart, stop } = await mountCart([
			line({ serial_no: "SN-A", has_serial_no: 1 }),
			line({ serial_no: "SN-B", has_serial_no: 1, rate: 90, price_list_rate: 90 }),
		])
		expect(cart.invoiceItems).toHaveLength(2)
		await editRow(wrapper, cart, 1, { rate: 80, is_rate_manually_edited: 1, original_rate: 90 })
		expect(cart.invoiceItems.map((row) => [row.serial_no, row.rate])).toEqual([["SN-A", 100], ["SN-B", 80]])
		stop()
		wrapper.unmount()
	})

	it("refuses to save when the opened line is gone, instead of editing another line", async () => {
		const { wrapper, cart, stop } = await mountCart([line(), line({ rate: 10, price_list_rate: 10 })])
		const second = cart.invoiceItems[1]
		await wrapper.findAll('[class*="hover:border-blue-300"]').at(1).trigger("click")
		cart.removeItem("ITEM-1", "Nos", second._cart_line_id)
		const dialog = wrapper.findComponent({ name: "EditItemDialog" })
		dialog.vm.$emit("update-item", { ...second, quantity: 5 })
		await flushPromises()
		expect(cart.invoiceItems).toHaveLength(1)
		expect(cart.invoiceItems[0].quantity).toBe(1)
		stop()
		wrapper.unmount()
	})
})
