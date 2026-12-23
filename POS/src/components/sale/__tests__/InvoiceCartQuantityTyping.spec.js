/** @vitest-environment jsdom */
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { describe, expect, it, vi } from "vitest"

const showWarning = vi.fn()
vi.hoisted(() => {
	globalThis.__ = (s, args) => (args ? s.replace(/\{(\d+)\}/g, (_, i) => args[i]) : s)
})
vi.mock("frappe-ui", () => ({ FeatherIcon: { template: "<i />" }, createResource: () => ({ submit: vi.fn(), reload: vi.fn(), fetch: vi.fn(), data: null }), call: vi.fn() }))
vi.mock("@/composables/useToast", () => ({ useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn(), showWarning, showInfo: vi.fn() }) }))
vi.mock("@/utils/offline", () => ({ isOffline: () => false, getCachedItem: vi.fn() }))
vi.mock("@/utils/offline/workerClient", () => ({ offlineWorker: new Proxy({}, { get: () => async () => null }) }))

const { default: InvoiceCart } = await import("../InvoiceCart.vue")
const line = { item_code: "ITEM", item_name: "Item", uom: "Nos", stock_uom: "Nos", quantity: 1, rate: 100, price_list_rate: 100, amount: 100 }

function mountCart() {
	setActivePinia(createPinia())
	return mount(InvoiceCart, {
		props: { items: [{ ...line }], subtotal: 100, grandTotal: 100, posProfile: "Profile", currency: "USD" },
		global: { mocks: { __: globalThis.__ }, stubs: { EditItemDialog: true, Teleport: true } },
	})
}

describe("cart quantity typing", () => {
	it("keeps zero editable until blur confirms removal", async () => {
		const wrapper = mountCart()
		const input = wrapper.get('input[aria-label="Quantity"]')
		await input.setValue("0")
		expect(wrapper.emitted("remove-item")).toBeUndefined()
		await input.setValue("0.5")
		expect(wrapper.emitted("update-quantity").at(-1)).toEqual(["ITEM", 0.5, "Nos"])
		await input.setValue("0")
		await input.trigger("blur")
		expect(wrapper.emitted("remove-item")).toEqual([["ITEM", "Nos"]])
	})

	it("settles a typed zero when a shortcut takes the focus away", async () => {
		const wrapper = mountCart()
		document.body.appendChild(wrapper.element)
		const input = wrapper.get('input[aria-label="Quantity"]')
		input.element.focus()
		await input.setValue("0")
		document.activeElement.blur()
		expect(wrapper.emitted("remove-item")).toEqual([["ITEM", "Nos"]])
		wrapper.unmount()
	})

	it("restores the cart quantity and warns when the typed quantity was refused", async () => {
		const wrapper = mountCart()
		const input = wrapper.get('input[aria-label="Quantity"]')
		await input.setValue("500")
		await input.trigger("blur")
		expect(input.element.value).toBe("1")
		expect(showWarning).toHaveBeenCalledWith("Quantity updated to 1")
	})
})
