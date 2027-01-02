// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils"
import { h, ref, watch } from "vue"
import { createPinia, setActivePinia } from "pinia"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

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

import MobileCartSheet from "../MobileCartSheet.vue"
import EditItemDialog from "../EditItemDialog.vue"
import ToastSlot from "@/components/common/ToastSlot.vue"
import { useToast } from "@/composables/useToast"
import { call } from "frappe-ui"

const { default: InvoiceCart } = await import("../InvoiceCart.vue")
const { default: POSSale } = await import("@/pages/POSSale.vue")
const { usePOSCartStore } = await import("@/stores/posCart")
const { usePOSSettingsStore } = await import("@/stores/posSettings")
const { usePOSUIStore } = await import("@/stores/posUI")

const line = (overrides = {}) => ({
	item_code: "ITEM-1",
	item_name: "Item One",
	uom: "Nos",
	stock_uom: "Nos",
	uom_whole_map: { Nos: 0, Box: 0 },
	quantity: 2,
	rate: 100,
	price_list_rate: 100,
	amount: 200,
	...overrides,
})

async function mountCart(items = [line()], props = {}, inSheet = false) {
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
	if (inSheet) {
		const open = ref(false)
		const root = mount({
				render: () => h("main", [h(ToastSlot), h(MobileCartSheet, { onOpenChange: (value) => { open.value = value } }, { default: () => h(InvoiceCart, { cartVisible: open.value, items: cart.invoiceItems, currency: "USD", isPhoneLayout: true, onRemoveItem: (code, uom, lineId) => cart.removeItem(code, uom, lineId), onUpdateQuantity: (code, qty, uom, lineId) => cart.updateItemQuantity(code, qty, uom, lineId) }) })]),
		}, { attachTo: document.body, global: { mocks: { __: globalThis.__ }, stubs: { EditItemDialog: true } } })
		return { root, wrapper: root.findComponent(InvoiceCart), sheet: root.findComponent(MobileCartSheet), cart }
	}
	const wrapper = mount(InvoiceCart, {
		props: { items: cart.invoiceItems, subtotal: 200, grandTotal: 200, posProfile: "Test POS", currency: "USD", ...props },
		attrs: { onRemoveItem: (code, uom, lineId) => cart.removeItem(code, uom, lineId), onUpdateQuantity: (code, qty, uom, lineId) => cart.updateItemQuantity(code, qty, uom, lineId) },
		global: { mocks: { __: globalThis.__ }, stubs: { EditItemDialog: true, Teleport: true } },
	})
	// The parent binds store state reactively, including replacement on removal.
	const stop = watch(() => cart.invoiceItems, (items) => wrapper.setProps({ items }), { flush: "sync" })
	const unmount = wrapper.unmount.bind(wrapper)
	wrapper.unmount = () => { stop(); unmount() }
	return { wrapper, cart, settings }
}

describe("InvoiceCart inline discounts and Undo", () => {
	beforeEach(() => {
		vi.useFakeTimers()
		useToast().showToast.value = false
	})
	afterEach(() => vi.useRealTimers())

	it.each(["undo", "expire"])("keeps Undo visible in the page notification slot after closing the real sheet: %s", async (action) => {
		const { root, wrapper, sheet, cart } = await mountCart([line()], {}, true)
		sheet.vm.open()
		await flushPromises()
		await wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		expect(document.querySelector('[role="dialog"] [role="status"]')).not.toBeNull()
		await vi.advanceTimersByTimeAsync(1000)
		sheet.vm.close()
		await flushPromises()
		const pageSlot = root.element.querySelector('[data-pos-toast-slot]')
		const undo = pageSlot.querySelector('[role="status"]')
		expect(undo).not.toBeNull()
		expect(undo.closest('[data-mobile-cart-sheet]')).toBeNull()
		expect(undo.classList.contains('fixed')).toBe(false)
		expect(document.querySelectorAll('[role="status"]')).toHaveLength(1)
		if (action === "undo") {
			undo.querySelector('button').click()
			await flushPromises()
			expect(cart.invoiceItems).toHaveLength(1)
		} else {
			await vi.advanceTimersByTimeAsync(3999)
			expect(pageSlot.querySelector('[role="status"]')).not.toBeNull()
			await vi.advanceTimersByTimeAsync(1)
			expect(cart.invoiceItems).toHaveLength(0)
		}
		expect(pageSlot.querySelector('[role="status"]')).toBeNull()
		root.unmount()
	})

	const pointer = (type, { x = 0, y = 0 } = {}) => {
		const event = new Event(type, { bubbles: true, cancelable: true })
		Object.defineProperty(event, "clientX", { value: x })
		Object.defineProperty(event, "clientY", { value: y })
		Object.defineProperty(event, "pointerId", { value: 1 })
		Object.defineProperty(event, "button", { value: 0 })
		return event
	}

	const clickWithDetail = (detail) => new MouseEvent("click", { bubbles: true, cancelable: true, detail })

	it("closes the undo message from its button without restoring the item", async () => {
		const { wrapper, cart } = await mountCart([line()])
		await wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		await flushPromises()
		expect(cart.invoiceItems).toHaveLength(0)
		const close = wrapper.get('[aria-label="إغلاق"]')
		expect(close.classes()).toContain("h-11")
		expect(close.classes()).toContain("w-11")
		await close.trigger("click")
		await flushPromises()
		expect(wrapper.find('[role="status"]').exists()).toBe(false)
		expect(cart.invoiceItems).toHaveLength(0)
		wrapper.unmount()
	})

	it("swipes the undo message away without running the undo", async () => {
		const { wrapper, cart } = await mountCart([line()])
		await wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		await flushPromises()
		const undo = wrapper.get('[role="status"]').element
		undo.dispatchEvent(pointer("pointerdown", { x: 0, y: 0 }))
		undo.dispatchEvent(pointer("pointermove", { x: -90, y: 0 }))
		undo.dispatchEvent(pointer("pointerup", { x: -90, y: 0 }))
		await flushPromises()
		expect(wrapper.find('[role="status"]').exists()).toBe(false)
		expect(cart.invoiceItems).toHaveLength(0)
		wrapper.unmount()
	})

	it("lets a swipe start on the undo text while the frame stays click-through", async () => {
		const { wrapper, cart } = await mountCart([line()])
		await wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		await flushPromises()
		const undo = wrapper.get('[role="status"]')
		expect(undo.classes()).toContain("pointer-events-none")
		const body = [...undo.element.querySelectorAll("span")].find((el) => el.textContent.includes("تم حذف الصنف"))
		expect(body.className).toContain("pointer-events-auto")
		body.dispatchEvent(pointer("pointerdown", { x: 0, y: 0 }))
		body.dispatchEvent(pointer("pointermove", { x: -90, y: 0 }))
		body.dispatchEvent(pointer("pointerup", { x: -90, y: 0 }))
		await flushPromises()
		expect(wrapper.find('[role="status"]').exists()).toBe(false)
		expect(cart.invoiceItems).toHaveLength(0)
		wrapper.unmount()
	})

	it("ends a replaced undo at once and never shows it again", async () => {
		const { wrapper, cart } = await mountCart([line()])
		await wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		expect(wrapper.get('[role="status"]').exists()).toBe(true)
		useToast().showToast.value = true
		await flushPromises()
		expect(wrapper.find('[role="status"]').exists()).toBe(false)
		useToast().showToast.value = false
		await flushPromises()
		expect(wrapper.find('[role="status"]').exists()).toBe(false)
		await vi.advanceTimersByTimeAsync(6000)
		expect(wrapper.find('[role="status"]').exists()).toBe(false)
		expect(cart.invoiceItems).toHaveLength(0)
		wrapper.unmount()
	})

	it("ignores an undo click that started on a different, earlier deleted item", async () => {
		const { wrapper, cart } = await mountCart([
			line({ item_code: "A", item_name: "A" }),
			line({ item_code: "B", item_name: "B" }),
		])
		// Delete A, so the undo message offers to restore A.
		await wrapper.get('[aria-label="Remove A"]').trigger("click")
		await flushPromises()
		expect(cart.invoiceItems.map((row) => row.item_code)).toEqual(["B"])
		const undoButton = () => wrapper.get('[aria-label="تراجع"]')

		// The finger goes down on A's undo, then B is deleted before it lifts.
		undoButton().element.dispatchEvent(pointer("pointerdown"))
		await wrapper.get('[aria-label="Remove B"]').trigger("click")
		await flushPromises()
		expect(cart.invoiceItems).toHaveLength(0)

		// The click must not bring B back.
		undoButton().element.dispatchEvent(new Event("click", { bubbles: true }))
		await flushPromises()
		expect(cart.invoiceItems.map((row) => row.item_code)).not.toContain("B")

		// B's undo still works from a fresh press.
		undoButton().element.dispatchEvent(pointer("pointerdown"))
		undoButton().element.dispatchEvent(new Event("click", { bubbles: true }))
		await flushPromises()
		expect(cart.invoiceItems.map((row) => row.item_code)).toContain("B")
		wrapper.unmount()
	})

	it("restores the next deleted item after a swipe cleared the earlier undo press", async () => {
		const { wrapper, cart } = await mountCart([
			line({ item_code: "A", item_name: "A" }),
			line({ item_code: "B", item_name: "B" }),
		])
		await wrapper.get('[aria-label="Remove A"]').trigger("click")
		await flushPromises()
		const undoButton = () => wrapper.get('[aria-label="تراجع"]')

		// A finger presses A's undo, then swipes the message away.
		vi.advanceTimersByTime(1)
		undoButton().element.dispatchEvent(pointer("pointerdown", { x: 0, y: 0 }))
		undoButton().element.dispatchEvent(pointer("pointermove", { x: -90, y: 0 }))
		undoButton().element.dispatchEvent(pointer("pointerup", { x: -90, y: 0 }))
		await flushPromises()
		expect(wrapper.find('[role="status"]').exists()).toBe(false)
		expect(cart.invoiceItems.map((row) => row.item_code)).toEqual(["B"])

		await wrapper.get('[aria-label="Remove B"]').trigger("click")
		await flushPromises()
		expect(cart.invoiceItems).toHaveLength(0)

		// A keyboard click without a pointerdown must restore the item on screen now.
		undoButton().element.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }))
		await flushPromises()
		expect(cart.invoiceItems.map((row) => row.item_code)).toEqual(["B"])
		wrapper.unmount()
	})

	it("does not restore the replacement item when the pressed undo click arrives late", async () => {
		const { wrapper, cart } = await mountCart([
			line({ item_code: "A", item_name: "A" }),
			line({ item_code: "B", item_name: "B" }),
		])
		await wrapper.get('[aria-label="Remove A"]').trigger("click")
		await flushPromises()
		const undoButton = () => wrapper.get('[aria-label="تراجع"]')

		// The finger goes down on A's undo, then the message is replaced by B.
		undoButton().element.dispatchEvent(pointer("pointerdown", { x: 10, y: 10 }))
		await wrapper.get('[aria-label="Remove B"]').trigger("click")
		await flushPromises()
		expect(cart.invoiceItems).toHaveLength(0)

		// It lifts with a small shift and no pointermove: the click must do nothing.
		undoButton().element.dispatchEvent(pointer("pointerup", { x: 12, y: 11 }))
		undoButton().element.dispatchEvent(clickWithDetail(1))
		await flushPromises()
		expect(cart.invoiceItems).toHaveLength(0)
		wrapper.unmount()
	})

	it("restores the new item once from the keyboard after a swipe started on the pressed undo", async () => {
		const { wrapper, cart } = await mountCart([
			line({ item_code: "A", item_name: "A" }),
			line({ item_code: "B", item_name: "B" }),
		])
		await wrapper.get('[aria-label="Remove A"]').trigger("click")
		await flushPromises()
		const undoButton = () => wrapper.get('[aria-label="تراجع"]')

		vi.advanceTimersByTime(1)
		undoButton().element.dispatchEvent(pointer("pointerdown", { x: 0, y: 0 }))
		undoButton().element.dispatchEvent(pointer("pointermove", { x: -90, y: 0 }))
		undoButton().element.dispatchEvent(pointer("pointerup", { x: -90, y: 0 }))
		await flushPromises()
		expect(wrapper.find('[role="status"]').exists()).toBe(false)
		expect(cart.invoiceItems.map((row) => row.item_code)).toEqual(["B"])

		await wrapper.get('[aria-label="Remove B"]').trigger("click")
		await flushPromises()
		expect(cart.invoiceItems).toHaveLength(0)

		undoButton().element.dispatchEvent(clickWithDetail(0))
		await flushPromises()
		expect(cart.invoiceItems.map((row) => row.item_code)).toEqual(["B"])
		wrapper.unmount()
	})

	it("restores the new item once from a fresh press after a swipe ended the old one", async () => {
		const { wrapper, cart } = await mountCart([
			line({ item_code: "A", item_name: "A" }),
			line({ item_code: "B", item_name: "B" }),
		])
		await wrapper.get('[aria-label="Remove A"]').trigger("click")
		await flushPromises()
		const undoButton = () => wrapper.get('[aria-label="تراجع"]')

		vi.advanceTimersByTime(1)
		undoButton().element.dispatchEvent(pointer("pointerdown", { x: 0, y: 0 }))
		undoButton().element.dispatchEvent(pointer("pointermove", { x: -90, y: 0 }))
		undoButton().element.dispatchEvent(pointer("pointerup", { x: -90, y: 0 }))
		await flushPromises()
		expect(wrapper.find('[role="status"]').exists()).toBe(false)

		await wrapper.get('[aria-label="Remove B"]').trigger("click")
		await flushPromises()
		expect(cart.invoiceItems).toHaveLength(0)

		const replacement = undoButton().element
		replacement.dispatchEvent(pointer("pointerdown", { x: 6, y: 6 }))
		replacement.dispatchEvent(pointer("pointerup", { x: 6, y: 6 }))
		replacement.dispatchEvent(clickWithDetail(1))
		await flushPromises()
		expect(cart.invoiceItems.map((row) => row.item_code)).toEqual(["B"])
		wrapper.unmount()
	})

	it("restores the deleted item once for a normal press and click", async () => {
		const { wrapper, cart } = await mountCart([line({ item_code: "A", item_name: "A" })])
		await wrapper.get('[aria-label="Remove A"]').trigger("click")
		await flushPromises()
		const undoButton = () => wrapper.get('[aria-label="تراجع"]')

		undoButton().element.dispatchEvent(pointer("pointerdown", { x: 10, y: 10 }))
		undoButton().element.dispatchEvent(pointer("pointerup", { x: 10, y: 10 }))
		undoButton().element.dispatchEvent(clickWithDetail(1))
		await flushPromises()
		expect(cart.invoiceItems.map((row) => row.item_code)).toEqual(["A"])
		wrapper.unmount()
	})

	it("needs a new undo press after a cancelled one", async () => {
		const { wrapper, cart } = await mountCart([line({ item_code: "A", item_name: "A" })])
		await wrapper.get('[aria-label="Remove A"]').trigger("click")
		await flushPromises()
		const undoButton = () => wrapper.get('[aria-label="تراجع"]')

		undoButton().element.dispatchEvent(pointer("pointerdown", { x: 10, y: 10 }))
		undoButton().element.dispatchEvent(pointer("pointercancel", { x: 10, y: 10 }))
		undoButton().element.dispatchEvent(clickWithDetail(1))
		await flushPromises()
		expect(cart.invoiceItems).toHaveLength(0)

		undoButton().element.dispatchEvent(clickWithDetail(0))
		await flushPromises()
		expect(cart.invoiceItems.map((row) => row.item_code)).toEqual(["A"])
		wrapper.unmount()
	})

	it("applies quantity and percentage/amount discounts through the cart store, with permission and free-row guards", async () => {
		const { wrapper, cart, settings } = await mountCart([line()])
		const updateDetails = vi.spyOn(cart, "updateItemDetails")
		await wrapper.get('[aria-label="Increase quantity"]').trigger("click")
		expect(wrapper.emitted("update-quantity")[0].slice(0, 3)).toEqual(["ITEM-1", 3, "Nos"])
		expect(cart.invoiceItems[0].quantity).toBe(3)
		await wrapper.get('[aria-label="تعديل الخصم"]').trigger("click")
		await wrapper.get('[aria-label="قيمة الخصم"]').setValue("15")
		await wrapper.get('[aria-label="قيمة الخصم"]').trigger("keydown.enter")
		expect(updateDetails).toHaveBeenLastCalledWith("ITEM-1", { discount_percentage: 15, discount_amount: 0 }, "Nos", cart.invoiceItems[0]._cart_line_id)
		expect(cart.invoiceItems[0]).toMatchObject({ discount_mode: "percentage", discount_percentage: 15, amount: 255 })

		await wrapper.get('[aria-label="تعديل الخصم"]').trigger("click")
		await wrapper.get('[aria-label="نوع الخصم"]').setValue("amount")
		await wrapper.get('[aria-label="قيمة الخصم"]').setValue("12.5")
		await wrapper.get('[aria-label="قيمة الخصم"]').trigger("keydown.enter")
		expect(updateDetails).toHaveBeenLastCalledWith("ITEM-1", { discount_percentage: 0, discount_amount: 12.5 }, "Nos", cart.invoiceItems[0]._cart_line_id)
		expect(cart.invoiceItems[0]).toMatchObject({ discount_mode: "amount", discount_amount: 12.5, amount: 287.5 })

		settings.settings = { allow_user_to_edit_item_discount: 0 }
		await flushPromises()
		expect(wrapper.find('[aria-label="Apply"]').exists()).toBe(false)
		wrapper.unmount()

		const locked = await mountCart([line({ is_free_item: 1, rate: 0, amount: 0 })])
		expect(locked.wrapper.find('[aria-label="تعديل الخصم"]').exists()).toBe(false)
		locked.wrapper.unmount()
	})

	it("marks the phone cash button as bridge-managed and renders exactly one remove control per row", async () => {
		const { wrapper } = await mountCart([line()], { isPhoneLayout: true })
		expect(wrapper.findAll('[aria-label="Remove Item One"]')).toHaveLength(1)
		expect(wrapper.get('[data-raff-quickcash-managed="1"]').text()).toContain("Pay cash")
		wrapper.unmount()
	})

	it("opens the quantity pad from a phone cart row and preserves fractional input", async () => {
		const { wrapper } = await mountCart([line()], { isPhoneLayout: true })
		await wrapper.get('[aria-label="Quantity"]').trigger("click")
		expect(wrapper.get('[data-testid="number-pad"]').exists()).toBe(true)
		await wrapper.get('[data-key="0"]').trigger("click")
		await wrapper.get('[data-key="."]').trigger("click")
		await wrapper.get('[data-key="5"]').trigger("click")
		await wrapper.get('[data-key="done"]').trigger("click")
		expect(wrapper.emitted("update-quantity")[0].slice(0, 3)).toEqual(["ITEM-1", 0.5, "Nos"])
		wrapper.unmount()
	})

	it("keeps the open quantity pad in sync with cart controls, clearing, decimals, and line changes", async () => {
		const { wrapper, cart } = await mountCart(
			[line(), line({ item_code: "ITEM-2", item_name: "Item Two", quantity: 6, amount: 600 })],
			{ isPhoneLayout: true },
		)

		const rows = wrapper.findAll('[aria-label="Quantity"]')
		await rows[0].trigger("click")
		const pad = () => wrapper.get('[data-testid="number-pad"]')
		await pad().get('[data-key="4"]').trigger("click")
		await wrapper.get('[aria-label="Increase quantity"]').trigger("click")
		await flushPromises()
		expect(cart.invoiceItems[0].quantity).toBe(3)
		await pad().get('[data-key="2"]').trigger("click")
		await pad().get('[data-key="done"]').trigger("click")
		expect(cart.invoiceItems[0].quantity).toBe(2)

		await wrapper.get('[aria-label="Quantity"]').trigger("click")
		await wrapper.get('[aria-label="Decrease quantity"]').trigger("click")
		await flushPromises()
		expect(cart.invoiceItems[0].quantity).toBe(1)
		await pad().get('[data-key="backspace"]').trigger("click")
		await pad().get('[data-key="backspace"]').trigger("click")
		await pad().get('[data-key="0"]').trigger("click")
		await pad().get('[data-key="."]').trigger("click")
		await pad().get('[data-key="5"]').trigger("click")
		await pad().get('[data-key="done"]').trigger("click")
		expect(cart.invoiceItems[0].quantity).toBe(0.5)

		await wrapper.findAll('[aria-label="Quantity"]')[1].trigger("click")
		await pad().get('[data-key="3"]').trigger("click")
		await pad().get('[data-key="done"]').trigger("click")
		expect(cart.invoiceItems.find((item) => item.item_code === "ITEM-2").quantity).toBe(3)
		wrapper.unmount()
	})

	it("edits the selected quantity when one item has two units", async () => {
		const { wrapper, cart } = await mountCart([
			line({ quantity: 2 }),
			line({ uom: "Box", quantity: 5, rate: 600, price_list_rate: 600, amount: 3000 }),
		], { isPhoneLayout: true })

		const quantityInputs = wrapper.findAll('[aria-label="Quantity"]')
		await quantityInputs[1].trigger("click")
		await wrapper.get('[data-key="7"]').trigger("click")
		await wrapper.get('[data-key="done"]').trigger("click")

		expect(cart.invoiceItems.map(({ uom, quantity }) => ({ uom, quantity }))).toEqual([
			{ uom: "Nos", quantity: 2 },
			{ uom: "Box", quantity: 7 },
		])
		wrapper.unmount()
	})

	it("changes only the second of two lines with the same item and unit", async () => {
		const { wrapper, cart } = await mountCart([
			line({ quantity: 2, batch_no: "B1" }),
			line({ quantity: 5, batch_no: "B2" }),
		], { isPhoneLayout: true })
		const [firstId, secondId] = cart.invoiceItems.map((row) => row._cart_line_id)
		await wrapper.findAll('[aria-label="Quantity"]')[1].trigger("click")
		await wrapper.get('[data-key="7"]').trigger("click")
		await wrapper.get('[data-key="done"]').trigger("click")
		await flushPromises()
		const byId = (id) => cart.invoiceItems.find((row) => row._cart_line_id === id)
		expect(byId(firstId).quantity).toBe(2)
		expect(byId(secondId).quantity).toBe(7)
		wrapper.unmount()
	})

	it("changes only the first of two lines with the same item and unit", async () => {
		const { wrapper, cart } = await mountCart([
			line({ quantity: 2, batch_no: "B1" }),
			line({ quantity: 5, batch_no: "B2" }),
		], { isPhoneLayout: true })
		const [firstId, secondId] = cart.invoiceItems.map((row) => row._cart_line_id)
		await wrapper.findAll('[aria-label="Quantity"]')[0].trigger("click")
		await wrapper.get('[data-key="9"]').trigger("click")
		await wrapper.get('[data-key="done"]').trigger("click")
		await flushPromises()
		const byId = (id) => cart.invoiceItems.find((row) => row._cart_line_id === id)
		expect(byId(firstId).quantity).toBe(9)
		expect(byId(secondId).quantity).toBe(5)
		wrapper.unmount()
	})

	it("does nothing when the edited line is gone before the value is confirmed", async () => {
		const { wrapper, cart } = await mountCart([
			line({ quantity: 2, batch_no: "B1" }),
			line({ quantity: 5, batch_no: "B2" }),
		], { isPhoneLayout: true })
		const firstId = cart.invoiceItems[0]._cart_line_id
		const second = cart.invoiceItems[1]
		await wrapper.findAll('[aria-label="Quantity"]')[1].trigger("click")
		await wrapper.get('[data-key="9"]').trigger("click")
		cart.removeItem(second.item_code, second.uom, second._cart_line_id)
		await wrapper.get('[data-key="done"]').trigger("click")
		await flushPromises()
		expect(cart.invoiceItems).toHaveLength(1)
		expect(cart.invoiceItems[0]._cart_line_id).toBe(firstId)
		expect(cart.invoiceItems[0].quantity).toBe(2)
		wrapper.unmount()
	})

	it("drops unfinished phone quantity entry when the cart sheet closes", async () => {
		const { root, wrapper, sheet } = await mountCart([line()], {}, true)
		sheet.vm.open()
		await flushPromises()
		await wrapper.get('[aria-label="Quantity"]').trigger("click")
		await wrapper.get('[data-key="9"]').trigger("click")
		expect(wrapper.get('[data-testid="number-pad-value"]').text()).toBe("9")

		sheet.vm.close()
		await flushPromises()
		sheet.vm.open()
		await flushPromises()
		expect(wrapper.find('[data-testid="number-pad"]').exists()).toBe(false)
		root.unmount()
	})

	it("restores a removed normal line through the cart store and recomputes from the restored line", async () => {
		const { wrapper, cart } = await mountCart([line({ discount_percentage: 10 })], { subtotal: 180, grandTotal: 180 })
		await wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		expect(wrapper.get('[role="status"]').text()).toContain("تم حذف الصنف")
		expect(wrapper.get('[role="status"]').classes()).toContain("relative")
		expect(wrapper.get('[role="status"]').classes()).toContain("shrink-0")
		expect(wrapper.get('[role="status"]').classes()).not.toContain("fixed")
		expect(wrapper.get('[role="status"]').classes()).toContain("pointer-events-none")
		expect(cart.invoiceItems).toHaveLength(0)
		await wrapper.get('[role="status"] button').trigger("click")
		expect(cart.invoiceItems).toEqual(expect.arrayContaining([expect.objectContaining({ item_code: "ITEM-1", quantity: 2, discount_percentage: 10 })]))
		expect(wrapper.find('[role="status"]').exists()).toBe(false)
		wrapper.unmount()
	})

	it("blocks discounts above the configured cap and manual 100 percent", async () => {
		const { wrapper, cart, settings } = await mountCart([line()], { subtotal: 200, grandTotal: 200 })
		settings.settings.max_discount_allowed = 10
		await wrapper.get('[aria-label="تعديل الخصم"]').trigger("click")
		await wrapper.get('[aria-label="قيمة الخصم"]').setValue("50")
		await wrapper.get('[aria-label="قيمة الخصم"]').trigger("keydown.enter")
		expect(wrapper.get('[role="alert"]').text()).toContain("يتجاوز الحد الأقصى")
		expect(cart.invoiceItems[0].discount_percentage).toBeFalsy()
		await wrapper.get('[aria-label="قيمة الخصم"]').setValue("100")
		await wrapper.get('[aria-label="قيمة الخصم"]').trigger("keydown.enter")
		expect(wrapper.get('[role="alert"]').text()).toContain("أقل من 100%")
		expect(cart.invoiceItems[0].discount_percentage).toBeFalsy()
		wrapper.unmount()
	})

	it("undo preserves manually edited rates and keeps a fixed discount at 20 after quantity doubles", async () => {
		const manual = line({ rate: 160, price_list_rate: 200, is_rate_manually_edited: 1, original_rate: 200 })
		const { wrapper, cart } = await mountCart([manual])
		await wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		await wrapper.get('[role="status"] button').trigger("click")
		expect(cart.invoiceItems[0]).toMatchObject({ rate: 160, price_list_rate: 200, original_rate: 200, is_rate_manually_edited: 1 })
		await cart.updateItemQuantity("ITEM-1", 4, "Nos")
		expect(cart.invoiceItems[0].amount).toBe(640)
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
		await wrapper.get('[aria-label="تعديل الخصم"]').trigger("click")
		expect(wrapper.get('[aria-label="نوع الخصم"]').element.value).toBe("amount")
		expect(wrapper.get('[aria-label="قيمة الخصم"]').element.value).toBe("20")
		wrapper.unmount()
	})

	it("reopens a 10 percent line in percentage mode", async () => {
		const { wrapper } = await mountCart([line({ discount_percentage: 10, discount_amount: 20 })])
		await wrapper.get('[aria-label="تعديل الخصم"]').trigger("click")
		expect(wrapper.get('[aria-label="نوع الخصم"]').element.value).toBe("percentage")
		expect(wrapper.get('[aria-label="قيمة الخصم"]').element.value).toBe("10")
		wrapper.unmount()
	})

	it("invalidates Undo on same-customer draft and shift changes, including store checkout", async () => {
		for (const mutate of [
			(cart) => { cart.currentDraftId = "other-draft" },
			(cart) => { cart.posOpeningShift = "other-shift" },
			(cart) => { cart.customer = { name: "Customer B" } },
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

	it("expires after 5000ms and a repeated delete replaces the snapshot and restarts the timer", async () => {
		const { wrapper } = await mountCart([line(), line({ item_code: "ITEM-2", item_name: "Item Two" })])
		await wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		await vi.advanceTimersByTimeAsync(2500)
		await wrapper.get('[aria-label="Remove Item Two"]').trigger("click")
		expect(wrapper.get('[role="status"]').exists()).toBe(true)
		await vi.advanceTimersByTimeAsync(2500)
		expect(wrapper.get('[role="status"]').exists()).toBe(true)
		await vi.advanceTimersByTimeAsync(2500)
		expect(wrapper.find('[role="status"]').exists()).toBe(false)
		wrapper.unmount()

		const timed = await mountCart([line()])
		await timed.wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		await vi.advanceTimersByTimeAsync(4999)
		expect(timed.wrapper.find('[role="status"]').exists()).toBe(true)
		await vi.advanceTimersByTimeAsync(1)
		expect(timed.wrapper.find('[role="status"]').exists()).toBe(false)
		timed.wrapper.unmount()
	})

	it.each(["checkout", "hold", "clear", "customer reset"]) ("invalidates pending Undo on %s", async (action) => {
		const { wrapper } = await mountCart([line(), line({ item_code: "ITEM-2", item_name: "Item Two" })], { customer: { name: "Customer A" } })
		await wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		if (action === "checkout") await wrapper.get('[aria-label="Proceed to payment"]').trigger("click")
		if (action === "hold") await wrapper.get('[aria-label="Hold order as draft"]').trigger("click")
		if (action === "clear") await wrapper.find('button[title="Clear all items"]').trigger("click")
		if (action === "customer reset") await wrapper.setProps({ customer: { name: "Customer B" } })
		await flushPromises()
		expect(wrapper.find('[role="status"]').exists()).toBe(false)
		await vi.advanceTimersByTimeAsync(4000)
		expect(wrapper.emitted(action === "checkout" ? "proceed-to-payment" : action === "hold" ? "save-draft" : "clear-cart")?.length || 0).toBe(action === "customer reset" ? 0 : 1)
		wrapper.unmount()
	})

	it.each([
		{ has_serial_no: 1 },
		{ serial_no: "SERIAL-1" },
		{ is_resolved_barcode: true },
	])("does not offer Undo for serialized or barcode lines: %j", async (flags) => {
		const { wrapper, cart } = await mountCart([line(flags)])
		await wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		expect(cart.invoiceItems).toHaveLength(0)
		expect(wrapper.find('[role="status"]').exists()).toBe(false)
		wrapper.unmount()
	})

	it("clears Undo when checkout opens directly, and keeps it cleared after closing", async () => {
		const { wrapper } = await mountCart([line()])
		await wrapper.get('[aria-label="Remove Item One"]').trigger("click")
		await wrapper.setProps({ checkoutOpen: true })
		expect(wrapper.find('[role="status"]').exists()).toBe(false)
		await wrapper.setProps({ checkoutOpen: false })
		expect(wrapper.find('[role="status"]').exists()).toBe(false)
		wrapper.unmount()
	})

	it("counts a manual price reduction toward the cap and rejects a full amount discount", async () => {
		const { wrapper, cart, settings } = await mountCart([line({ rate: 90, price_list_rate: 100, is_rate_manually_edited: 1 })])
		settings.settings.max_discount_allowed = 15
		await wrapper.get('[aria-label="تعديل الخصم"]').trigger("click")
		await wrapper.get('[aria-label="قيمة الخصم"]').setValue("10")
		await wrapper.get('[aria-label="قيمة الخصم"]').trigger("keydown.enter")
		expect(wrapper.get('[role="alert"]').text()).toContain("يتجاوز الحد الأقصى")
		expect(cart.invoiceItems[0].discount_amount).toBe(0)
		settings.settings.max_discount_allowed = 0
		await wrapper.get('[aria-label="نوع الخصم"]').setValue("amount")
		await wrapper.get('[aria-label="قيمة الخصم"]').setValue("180")
		await wrapper.get('[aria-label="قيمة الخصم"]').trigger("keydown.enter")
		expect(wrapper.get('[role="alert"]').text()).toContain("أقل من 100%")
		expect(cart.invoiceItems[0].discount_amount).toBe(0)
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

describe("cart line identity", () => {
	it("allows quantity increases when destination stock is unknown but blocks known zero", async () => {
		setActivePinia(createPinia())
		const cart = usePOSCartStore()
		const settings = usePOSSettingsStore()
		settings.settings = { enabled: 1, allow_negative_stock: 0 }
		cart.addItem(line({ quantity: 1, actual_qty: 8, stock_qty: 8, is_stock_item: 1, warehouse: "A" }), 1)
		const item = cart.invoiceItems[0]
		call.mockResolvedValueOnce({})
		expect(await cart.updateItemDetails("ITEM-1", { warehouse: "B" }, "Nos", item._cart_line_id)).toBe(true)
		expect(item.actual_qty).toBeUndefined()
		cart.updateItemQuantity("ITEM-1", 2, "Nos", item._cart_line_id)
		expect(item.quantity).toBe(2)

		setActivePinia(createPinia())
		const zeroCart = usePOSCartStore()
		const zeroSettings = usePOSSettingsStore()
		zeroSettings.settings = { enabled: 1, allow_negative_stock: 0 }
		zeroCart.addItem(line({ quantity: 1, actual_qty: 0, stock_qty: 0, is_stock_item: 1, warehouse: "B" }), 1)
		const zeroItem = zeroCart.invoiceItems[0]
		zeroCart.updateItemQuantity("ITEM-1", 2, "Nos", zeroItem._cart_line_id)
		expect(zeroItem.quantity).toBe(1)
	})

	it("Alt+Q edits the second repeated line by line identity", async () => {
		const { cart } = await mountCart([
			line({ quantity: 1, rate: 100, price_list_rate: 100 }),
			line({ quantity: 1, rate: 10, price_list_rate: 10 }),
		])
		const [first, second] = cart.invoiceItems
		first.rate = first.price_list_rate = 100
		second.rate = second.price_list_rate = 10
		const ui = usePOSUIStore()
		ui.isLoading = true
		const page = mount(POSSale, {
			global: {
				mocks: { __: globalThis.__ },
				stubs: {
					"*": true,
					ShiftOpeningDialog: true,
					ShiftClosingDialog: true,
					POSHeader: true,
					InstallAppBadge: true,
				},
			},
		})
		window.dispatchEvent(new KeyboardEvent("keydown", { key: "q", code: "KeyQ", altKey: true, bubbles: true }))
		await flushPromises()
		const selected = cart.pendingItem
		expect(selected._cart_line_id).toBe(second._cart_line_id)
		await cart.updateItemDetails("ITEM-1", { rate: 12, price_list_rate: 12 }, "Nos", selected._cart_line_id)
		expect(second.rate).toBe(12)
		expect(first.rate).toBe(100)
		page.unmount()
	})

	it.each([
		{ name: "normal stock item", item: { is_stock_item: 1 }, disabled: true },
		{ name: "non-stock item", item: { is_stock_item: 0 }, disabled: false },
		{ name: "return line", item: { is_stock_item: 1, is_return: 1 }, disabled: false },
	])("applies zero-stock warehouse validation to $name", async ({ item, disabled }) => {
		setActivePinia(createPinia())
		const settings = usePOSSettingsStore()
		settings.settings = { enabled: 1, allow_negative_stock: 0 }
		call.mockResolvedValueOnce({ actual_qty: 0 })
		const wrapper = mount(EditItemDialog, {
			props: { modelValue: true, item: line({ quantity: 1, ...item, warehouse: "A" }), warehouses: [{ name: "A" }, { name: "B" }] },
			global: {
				mocks: { __: globalThis.__ },
				stubs: {
					Teleport: true,
					Button: { template: '<button v-bind="$attrs"><slot /></button>' },
				},
			},
		})
		const warehouseSelect = wrapper.findAllComponents({ name: "SelectInput" })[1]
		await warehouseSelect.find("button").trigger("click")
		await wrapper.find('[role="option"]:nth-child(2)').trigger("click")
		await flushPromises()
		expect(wrapper.get('button[variant="solid"]').element.disabled).toBe(disabled)
		wrapper.unmount()
	})

	it.each([
		{ stock: 4, expected: 4 },
		{ stock: null, expected: undefined },
	])("refreshes moved line stock with negative stock allowed (B=$stock)", async ({ stock, expected }) => {
		setActivePinia(createPinia())
		const cart = usePOSCartStore()
		const settings = usePOSSettingsStore()
		settings.settings = { enabled: 1, allow_negative_stock: 1 }
		cart.addItem(line({ quantity: 1, actual_qty: 8, stock_qty: 8, is_stock_item: 1, warehouse: "A" }), 1)
		const moving = cart.invoiceItems[0]
		call.mockResolvedValueOnce(stock === null ? {} : { actual_qty: stock })
		await expect(cart.updateItemDetails("ITEM-1", { warehouse: "B" }, "Nos", moving._cart_line_id)).resolves.toBe(true)
		expect(call).toHaveBeenCalledWith("frappe.client.get_value", expect.objectContaining({ filters: { item_code: "ITEM-1", warehouse: "B" } }))
		expect(moving.actual_qty).toBe(expected)
		expect(moving.stock_qty).toBe(expected)
	})

	it("keeps phone edit, quantity changes, and removal on the selected repeated line", async () => {
		const { root, wrapper, sheet, cart } = await mountCart([
			line({ quantity: 1, rate: 100, price_list_rate: 100 }),
			line({ quantity: 1, rate: 10, price_list_rate: 10 }),
		], {}, true)
		sheet.vm.open()
		await flushPromises()
		const [first, second] = cart.invoiceItems
		await wrapper.findAll('[aria-label="Increase quantity"]')[1].trigger("click")
		expect(first.quantity).toBe(1)
		expect(second.quantity).toBe(2)
		await wrapper.findAll('[class*="hover:border-blue-300"]').at(-1).trigger("click")
		const dialog = wrapper.findComponent({ name: "EditItemDialog" })
		dialog.vm.$emit("update-item", { ...second, quantity: 3 })
		await flushPromises()
		expect(first.quantity).toBe(1)
		expect(second.quantity).toBe(3)
		await wrapper.get(`[data-cart-line-id="${second._cart_line_id}"] [aria-label="Remove Item One"]`).trigger("click")
		expect(cart.invoiceItems).toHaveLength(1)
		expect(cart.invoiceItems[0].rate).toBe(10)
		root.unmount()
	})

	it("checks moved lines against destination stock and destination cart totals", async () => {
		setActivePinia(createPinia())
		const cart = usePOSCartStore()
		const settings = usePOSSettingsStore()
		settings.settings = { enabled: 1, allow_negative_stock: 0 }
		cart.addItem(line({ quantity: 1, actual_qty: 10, warehouse: "A" }), 1)
		cart.addItem(line({ quantity: 2, actual_qty: 10, warehouse: "B", rate: 10 }), 2)
		const [moving] = cart.invoiceItems
		call.mockResolvedValueOnce({ actual_qty: 10 })
		expect(await cart.updateItemDetails("ITEM-1", { warehouse: "B", quantity: 2 }, "Nos", moving._cart_line_id)).toBe(true)
		expect(moving.warehouse).toBe("B")
		setActivePinia(createPinia())
		const limitedCart = usePOSCartStore()
		const limitedSettings = usePOSSettingsStore()
		limitedSettings.settings = { enabled: 1, allow_negative_stock: 0 }
		limitedCart.addItem(line({ quantity: 1, actual_qty: 10, warehouse: "A" }), 1)
		limitedCart.addItem(line({ quantity: 2, actual_qty: 10, warehouse: "B", rate: 10 }), 2)
		const limitedMoving = limitedCart.invoiceItems[0]
		call.mockResolvedValueOnce({ actual_qty: 3 })
		expect(await limitedCart.updateItemDetails("ITEM-1", { warehouse: "B", quantity: 2 }, "Nos", limitedMoving._cart_line_id)).toBe(false)
		expect(limitedMoving.warehouse).toBe("A")
		expect(limitedCart.invoiceItems[1].quantity).toBe(2)

		setActivePinia(createPinia())
		const warehouseOnlyCart = usePOSCartStore()
		const warehouseOnlySettings = usePOSSettingsStore()
		warehouseOnlySettings.settings = { enabled: 1, allow_negative_stock: 0 }
		warehouseOnlyCart.addItem(line({ quantity: 1, actual_qty: 10, warehouse: "A" }), 1)
		warehouseOnlyCart.addItem(line({ quantity: 2, actual_qty: 10, warehouse: "B", rate: 10 }), 2)
		const warehouseOnlyMoving = warehouseOnlyCart.invoiceItems[0]
		call.mockResolvedValueOnce({ actual_qty: 3 })
		expect(await warehouseOnlyCart.updateItemDetails("ITEM-1", { warehouse: "B" }, "Nos", warehouseOnlyMoving._cart_line_id)).toBe(true)
		expect(warehouseOnlyMoving.warehouse).toBe("B")
	})

	it("keeps repeated item lines independently editable, quantity-updatable, and removable", async () => {
		setActivePinia(createPinia())
		const cart = usePOSCartStore()
		cart.addItem(line({ quantity: 1, rate: 100, price_list_rate: 100 }), 1)
		cart.addItem(line({ quantity: 1, rate: 10, price_list_rate: 10 }), 1)
		expect(cart.invoiceItems).toHaveLength(2)
		const [first, second] = cart.invoiceItems
		expect(first._cart_line_id).toBeTruthy()
		expect(second._cart_line_id).not.toBe(first._cart_line_id)
		expect(cart.formatItemsForSubmission(cart.invoiceItems).every((item) => !("_cart_line_id" in item))).toBe(true)
		await cart.updateItemDetails("ITEM-1", { quantity: 2 }, "Nos", second._cart_line_id)
		expect(first.quantity).toBe(1)
		expect(second.quantity).toBe(2)
		cart.updateItemQuantity("ITEM-1", 3, "Nos", second._cart_line_id)
		expect(first.quantity).toBe(1)
		expect(second.quantity).toBe(3)
		cart.removeItem("ITEM-1", "Nos", second._cart_line_id)
		expect(cart.invoiceItems).toHaveLength(1)
		expect(cart.invoiceItems[0].rate).toBe(100)
		cart.removeItem("ITEM-1", "Nos", cart.invoiceItems[0]._cart_line_id)
		expect(cart.invoiceItems).toHaveLength(0)
	})

	it("renders repeated cart rows with their individual line ids as keys", async () => {
		const { wrapper, cart } = await mountCart([
			line({ rate: 100, price_list_rate: 100 }),
			line({ rate: 10, price_list_rate: 10 }),
		])
		const ids = cart.invoiceItems.map((item) => item._cart_line_id)
		const keys = wrapper.findAll("*").map((node) => node.element.__vnode?.key).filter((key) => ids.includes(key))
		expect(new Set(keys)).toEqual(new Set(ids))
	})

	it("does not emit a second parent edit after updating the selected line", async () => {
		const { wrapper, cart } = await mountCart([
			line({ rate: 100, price_list_rate: 100 }),
			line({ rate: 10, price_list_rate: 10 }),
		])
		const second = cart.invoiceItems[1]
		await wrapper.findAll('[class*="hover:border-blue-300"]').at(-1).trigger("click")
		const dialog = wrapper.findComponent({ name: "EditItemDialog" })
		dialog.vm.$emit("update-item", { ...second, quantity: 3 })
		await flushPromises()
		expect(wrapper.emitted("edit-item")).toBeUndefined()
		expect(cart.invoiceItems[0].quantity).toBe(2)
		expect(cart.invoiceItems[1].quantity).toBe(3)
	})

	it("assigns identities to older restored lines before targeting them", () => {
		setActivePinia(createPinia())
		const cart = usePOSCartStore()
		cart.invoiceItems = [line({ rate: 100 }), line({ rate: 10 })]
		const second = cart.invoiceItems[1]
		cart.updateItemQuantity("ITEM-1", 4, "Nos", "legacy-line-id")
		// An old row has no saved identity, so it remains addressable by its current row identity after normalization.
		const assignedId = cart.invoiceItems[1]._cart_line_id
		expect(assignedId).toBeTruthy()
		cart.updateItemQuantity("ITEM-1", 4, "Nos", assignedId)
		expect(cart.invoiceItems[0].quantity).toBe(2)
		expect(second.quantity).toBe(4)
	})

	it("keeps batch and serial lines distinct", () => {
		setActivePinia(createPinia())
		const cart = usePOSCartStore()
		cart.addItem(line({ has_batch_no: 1, batch_no: "BATCH-A" }), 1)
		cart.addItem(line({ has_batch_no: 1, batch_no: "BATCH-B" }), 1)
		cart.addItem(line({ has_serial_no: 1, serial_no: "SERIAL-A" }), 1)
		cart.addItem(line({ has_serial_no: 1, serial_no: "SERIAL-B" }), 1)
		expect(cart.invoiceItems.map((item) => item.batch_no || item.serial_no)).toEqual([
			"BATCH-A", "BATCH-B", "SERIAL-A", "SERIAL-B",
		])
	})

	it("does not merge a serialized line during a unit change", async () => {
		setActivePinia(createPinia())
		const cart = usePOSCartStore()
		cart.addItem(line({ has_serial_no: 1, serial_no: "SERIAL-A", item_uoms: [{ uom: "Box", conversion_factor: 1 }] }), 1)
		cart.addItem(line({ rate: 10, price_list_rate: 10, uom: "Box", item_uoms: [{ uom: "Nos", conversion_factor: 1 }] }), 1)
		const serialized = cart.invoiceItems[0]
		await cart.changeItemUOM("ITEM-1", "Box", "Nos", serialized._cart_line_id)
		expect(cart.invoiceItems).toHaveLength(2)
		expect(serialized.serial_no).toBe("SERIAL-A")
		expect(serialized.uom).toBe("Box")
	})

	it("checks stock units before a unit change and honors negative-stock settings", async () => {
		setActivePinia(createPinia())
		const cart = usePOSCartStore()
		const settings = usePOSSettingsStore()
		settings.settings = { enabled: 1, allow_negative_stock: 0 }
		cart.addItem(line({ quantity: 1, actual_qty: 2, item_uoms: [{ uom: "Box", conversion_factor: 3 }] }), 1)
		const item = cart.invoiceItems[0]
		await cart.changeItemUOM("ITEM-1", "Box", "Nos", item._cart_line_id)
		expect(item.uom).toBe("Nos")
		settings.settings = { enabled: 1, allow_negative_stock: 1 }
		await cart.changeItemUOM("ITEM-1", "Box", "Nos", item._cart_line_id)
		expect(item.uom).toBe("Box")
	})

	it("checks stock units when the item edit dialog changes UOM", async () => {
		setActivePinia(createPinia())
		const cart = usePOSCartStore()
		const settings = usePOSSettingsStore()
		settings.settings = { enabled: 1, allow_negative_stock: 0 }
		cart.addItem(line({ quantity: 1, actual_qty: 2, item_uoms: [{ uom: "Box", conversion_factor: 3 }] }), 1)
		const item = cart.invoiceItems[0]
		const updated = await cart.updateItemDetails("ITEM-1", { uom: "Box" }, "Nos", item._cart_line_id)
		expect(updated).toBe(false)
		expect(item.uom).toBe("Nos")
	})

	it("validates total stock units across same-item rows and permits reductions", () => {
		setActivePinia(createPinia())
		const cart = usePOSCartStore()
		const settings = usePOSSettingsStore()
		settings.settings = { enabled: 1, allow_negative_stock: 0 }
		cart.addItem(line({ quantity: 1, actual_qty: 3 }), 1)
		cart.addItem(line({ quantity: 1, actual_qty: 3, rate: 10, price_list_rate: 10 }), 1)
		const [first, second] = cart.invoiceItems
		cart.updateItemQuantity("ITEM-1", 2, "Nos", first._cart_line_id)
		expect(first.quantity).toBe(2)
		cart.updateItemQuantity("ITEM-1", 3, "Nos", first._cart_line_id)
		expect(first.quantity).toBe(2)
		cart.updateItemQuantity("ITEM-1", 0.5, "Nos", second._cart_line_id)
		expect(second.quantity).toBe(0.5)
	})
})
