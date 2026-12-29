// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.hoisted(() => {
	globalThis.__ = (s, args) => (args ? s.replace(/\{(\d+)\}/g, (_, i) => args[i]) : s)
})
vi.mock("frappe-ui", () => ({
	FeatherIcon: { template: "<i />" },
	createResource: () => ({ submit: vi.fn(), reload: vi.fn(), fetch: vi.fn(), data: null }),
	call: vi.fn(async () => ({})),
}))
vi.mock("@/utils/apiWrapper", () => ({ call: vi.fn(async () => ({})) }))
vi.mock("@/composables/useToast", () => ({
	useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn(), showWarning: vi.fn(), showInfo: vi.fn() }),
}))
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
	quantity: 2,
	rate: 100,
	price_list_rate: 100,
	amount: 200,
	...overrides,
})

async function mountCart(items = [line()], props = {}) {
	setActivePinia(createPinia())
	const cart = usePOSCartStore()
	const settings = usePOSSettingsStore()
	settings.settings = { allow_user_to_edit_item_discount: 1, max_discount_allowed: 0 }
	for (const item of items) {
		cart.addItem(item, item.quantity, false, cart.posProfile)
		if (item.is_free_item) {
			const stored = cart.invoiceItems.find((row) => row.item_code === item.item_code)
			if (stored) stored.is_free_item = item.is_free_item
		}
		const updates = {}
		for (const key of ["discount_percentage", "discount_amount", "rate", "price_list_rate", "is_rate_manually_edited", "original_rate"]) {
			if (item[key] !== undefined) updates[key] = item[key]
		}
		if (Object.keys(updates).length) await cart.updateItemDetails(item.item_code, updates, item.uom)
	}
	const wrapper = mount(InvoiceCart, {
		props: { items: cart.invoiceItems, subtotal: 200, grandTotal: 200, posProfile: "Test POS", currency: "USD", ...props },
		attrs: { onRemoveItem: (code, uom) => cart.removeItem(code, uom) },
		global: { mocks: { __: globalThis.__ }, stubs: { EditItemDialog: true, Teleport: true } },
	})
	return { wrapper, cart, settings }
}

describe("InvoiceCart inline discounts and Undo", () => {
	beforeEach(() => vi.useFakeTimers())
	afterEach(() => vi.useRealTimers())

	it("applies quantity and percentage/amount discounts through the cart store, with permission and free-row guards", async () => {
		const { wrapper, cart, settings } = await mountCart([line()])
		const updateDetails = vi.spyOn(cart, "updateItemDetails").mockResolvedValue(true)
		await wrapper.get('[aria-label="Increase quantity"]').trigger("click")
		expect(wrapper.emitted("update-quantity")).toEqual([["ITEM-1", 3, "Nos"]])
		await wrapper.get('[aria-label="Edit discount"]').trigger("click")
		await wrapper.get('[aria-label="Discount value"]').setValue("15")
		await wrapper.get('[aria-label="Discount value"]').trigger("keydown.enter")
		expect(updateDetails).toHaveBeenLastCalledWith("ITEM-1", { discount_percentage: 15, discount_amount: 0 }, "Nos")

		await wrapper.get('[aria-label="Edit discount"]').trigger("click")
		await wrapper.get('[aria-label="Discount Type"]').setValue("amount")
		await wrapper.get('[aria-label="Discount value"]').setValue("12.5")
		await wrapper.get('[aria-label="Discount value"]').trigger("keydown.enter")
		expect(updateDetails).toHaveBeenLastCalledWith("ITEM-1", { discount_percentage: 0, discount_amount: 12.5 }, "Nos")

		settings.settings = { allow_user_to_edit_item_discount: 0 }
		await wrapper.get('[aria-label="Edit discount"]').trigger("click")
		expect(wrapper.find('[aria-label="Apply"]').exists()).toBe(false)
		wrapper.unmount()

		const locked = await mountCart([line({ is_free_item: 1, rate: 0, amount: 0 })])
		expect(locked.wrapper.find('[aria-label="Edit discount"]').exists()).toBe(false)
		locked.wrapper.unmount()
	})

	it("restores a removed normal line through the cart store and recomputes from the restored line", async () => {
		const { wrapper, cart } = await mountCart([line({ discount_percentage: 10 })], { subtotal: 180, grandTotal: 180 })
		await wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		expect(wrapper.get('[role="status"]').text()).toContain("Item removed")
		await wrapper.get('[role="status"] button').trigger("click")
		expect(cart.invoiceItems).toEqual(expect.arrayContaining([expect.objectContaining({ item_code: "ITEM-1", quantity: 2, discount_percentage: 10 })]))
		expect(wrapper.find('[role="status"]').exists()).toBe(false)
		wrapper.unmount()
	})

	it("blocks discounts above the configured cap and manual 100 percent", async () => {
		const { wrapper, cart, settings } = await mountCart([line()], { subtotal: 200, grandTotal: 200 })
		settings.settings.max_discount_allowed = 10
		await wrapper.get('[aria-label="Edit discount"]').trigger("click")
		await wrapper.get('[aria-label="Discount value"]').setValue("50")
		await wrapper.get('[aria-label="Discount value"]').trigger("keydown.enter")
		expect(wrapper.get('[role="alert"]').text()).toContain("exceeds maximum allowed")
		expect(cart.invoiceItems[0].discount_percentage).toBeFalsy()
		await wrapper.get('[aria-label="Discount value"]').setValue("100")
		await wrapper.get('[aria-label="Discount value"]').trigger("keydown.enter")
		expect(wrapper.get('[role="alert"]').text()).toContain("less than 100%")
		expect(cart.invoiceItems[0].discount_percentage).toBeFalsy()
		wrapper.unmount()
	})

	it("undo preserves manually edited rates and keeps a fixed discount at 20 after quantity doubles", async () => {
		const manual = line({ rate: 160, price_list_rate: 200, is_rate_manually_edited: 1, original_rate: 200 })
		const { wrapper, cart } = await mountCart([manual])
		await wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		await wrapper.get('[role="status"] button').trigger("click")
		expect(cart.invoiceItems[0].rate).toBe(160)
		wrapper.unmount()

		const fixed = line({ discount_amount: 20, discount_percentage: 0 })
		const second = await mountCart([fixed])
		expect(second.cart.invoiceItems[0].discount_mode).toBe("amount")
		await second.wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		await second.wrapper.get('[role="status"] button').trigger("click")
		await second.cart.updateItemQuantity("ITEM-1", 4, "Nos")
		expect(second.cart.invoiceItems[0].discount_mode).toBe("amount")
		expect(second.cart.invoiceItems[0].discount_amount).toBe(20)
		expect(second.cart.invoiceItems[0].discount_percentage).toBe(5)
		second.wrapper.unmount()
	})

	it("reopens a store-calculated fixed 20 discount in amount mode", async () => {
		const { wrapper, cart } = await mountCart([line({ discount_amount: 20, discount_percentage: 0 })])
		expect(cart.invoiceItems[0].discount_percentage).toBeGreaterThan(0)
		expect(cart.invoiceItems[0].discount_mode).toBe("amount")
		await wrapper.get('[aria-label="Edit discount"]').trigger("click")
		expect(wrapper.get('[aria-label="Discount Type"]').element.value).toBe("amount")
		expect(wrapper.get('[aria-label="Discount value"]').element.value).toBe("20")
		wrapper.unmount()
	})

	it("reopens a 10 percent line in percentage mode", async () => {
		const { wrapper } = await mountCart([line({ discount_percentage: 10, discount_amount: 20 })])
		await wrapper.get('[aria-label="Edit discount"]').trigger("click")
		expect(wrapper.get('[aria-label="Discount Type"]').element.value).toBe("percentage")
		expect(wrapper.get('[aria-label="Discount value"]').element.value).toBe("10")
		wrapper.unmount()
	})

	it("invalidates Undo on same-customer draft and shift changes, including store checkout", async () => {
		for (const mutate of [
			(cart) => { cart.currentDraftId = "other-draft" },
			(cart) => { cart.posOpeningShift = "other-shift" },
			(cart) => { cart.isSubmitting = true },
		]) {
			const { wrapper, cart } = await mountCart([line()], { customer: { name: "Customer A" } })
			cart.customer = { name: "Customer A" }
			await wrapper.get('[aria-label="Remove Item One"]').trigger("click")
			mutate(cart)
			await flushPromises()
			expect(wrapper.find('[role="status"]').exists()).toBe(false)
			wrapper.unmount()
		}
	})

	it("invalidates Undo as soon as the shared checkout handler opens payment while not submitting", async () => {
		const { wrapper, cart } = await mountCart([line()])
		await wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		expect(cart.isSubmitting).toBe(false)
		wrapper.vm.invalidateUndoForCheckout()
		await wrapper.setProps({ checkoutOpen: true })
		expect(wrapper.find('[role="status"]').exists()).toBe(false)
		wrapper.unmount()
	})

	it("expires after 4000ms and a repeated delete replaces the snapshot and restarts the timer", async () => {
		const { wrapper } = await mountCart([line(), line({ item_code: "ITEM-2", item_name: "Item Two" })])
		await wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		await vi.advanceTimersByTimeAsync(2500)
		await wrapper.get('[aria-label="Remove Item Two"]').trigger("click")
		expect(wrapper.get('[role="status"]').exists()).toBe(true)
		await vi.advanceTimersByTimeAsync(2500)
		expect(wrapper.get('[role="status"]').exists()).toBe(true)
		await vi.advanceTimersByTimeAsync(1500)
		expect(wrapper.find('[role="status"]').exists()).toBe(false)
		wrapper.unmount()

		const timed = await mountCart([line()])
		await timed.wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		await vi.advanceTimersByTimeAsync(3999)
		expect(timed.wrapper.find('[role="status"]').exists()).toBe(true)
		await vi.advanceTimersByTimeAsync(1)
		expect(timed.wrapper.find('[role="status"]').exists()).toBe(false)
		timed.wrapper.unmount()
	})

	it.each(["checkout", "hold", "clear", "customer reset"]) ("invalidates pending Undo on %s", async (action) => {
		const { wrapper } = await mountCart([line()], { customer: { name: "Customer A" } })
		await wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		if (action === "checkout") await wrapper.get('[aria-label="Proceed to payment"]').trigger("click")
		if (action === "hold") await wrapper.get('[aria-label="Hold"]').trigger("click")
		if (action === "clear") await wrapper.find('button[title="Clear all items"]').trigger("click")
		if (action === "customer reset") await wrapper.setProps({ customer: { name: "Customer B" } })
		await flushPromises()
		expect(wrapper.find('[role="status"]').exists()).toBe(false)
		await vi.advanceTimersByTimeAsync(4000)
		expect(wrapper.emitted(action === "checkout" ? "proceed-to-payment" : action === "hold" ? "save-draft" : "clear-cart")?.length || 0).toBe(action === "customer reset" ? 0 : 1)
		wrapper.unmount()
	})

	it("clears the Undo timer on unmount", async () => {
		const { wrapper } = await mountCart([line()])
		const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout")
		await wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		wrapper.unmount()
		expect(clearTimeoutSpy).toHaveBeenCalled()
		clearTimeoutSpy.mockRestore()
	})
})
