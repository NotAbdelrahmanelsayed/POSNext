// @vitest-environment jsdom
// A return starts at one unit and its steppers never pass what is left.
import { mount } from "@vue/test-utils"
import { describe, expect, it, vi } from "vitest"

vi.hoisted(() => {
	globalThis.__ = (s, args) => String(s).replace(/\{(\d+)\}/g, (_, i) => args?.[i] ?? "")
})
vi.mock("frappe-ui", () => ({
	Button: { template: "<button><slot /></button>" },
	Dialog: { template: "<div><slot name='body-content' /></div>" },
	FeatherIcon: { template: "<i />" },
	createResource: () => ({ fetch: vi.fn(), reload: vi.fn(), submit: vi.fn(), data: null }),
	call: vi.fn(async () => ({})),
}))
vi.mock("@/composables/useToast", () => ({
	useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn(), showWarning: vi.fn(), showInfo: vi.fn() }),
}))
vi.mock("@/utils/offline/workerClient", () => ({ offlineWorker: new Proxy({}, { get: () => vi.fn(async () => []) }) }))

const { default: ReturnInvoiceDialog } = await import("../ReturnInvoiceDialog.vue")

function mountDialog() {
	return mount(ReturnInvoiceDialog, {
		props: { modelValue: false, posProfile: "Shop", currency: "EGP" },
		global: { mocks: { __: globalThis.__ }, stubs: { Teleport: true } },
	})
}

describe("return quantity", () => {
	it("selects a line at one unit, not the whole line", () => {
		const wrapper = mountDialog()
		const state = wrapper.vm.$.setupState
		state.returnItems = [{ item_code: "CASE", quantity: 2, return_qty: 0, selected: false }]
		const [line] = state.returnItems
		state.toggleItemSelection(line)
		expect(line.selected).toBe(true)
		expect(line.return_qty).toBe(1)
		wrapper.unmount()
	})

	it("keeps a typed half metre when the field loses focus", async () => {
		const wrapper = mountDialog()
		const state = wrapper.vm.$.setupState
		state.returnItems = [{ item_code: "CABLE-M", quantity: 2.5, return_qty: 1, selected: true }]
		const [line] = state.returnItems
		line.return_qty = 0.5
		state.normalizeItemQuantity(line)
		expect(line.return_qty).toBe(0.5)
		line.return_qty = 7
		state.normalizeItemQuantity(line)
		expect(line.return_qty).toBe(2.5)
		wrapper.unmount()
	})

	it("steps down 2.3 to 1.3 without float noise", () => {
		const wrapper = mountDialog()
		const state = wrapper.vm.$.setupState
		state.returnItems = [{ item_code: "CABLE-M", quantity: 2.3, return_qty: 2.3, selected: true }]
		const [line] = state.returnItems
		state.decrementReturnQuantity(line)
		expect(line.return_qty).toBe(1.3)
		state.decrementReturnQuantity(line)
		expect(line.return_qty).toBe(1)
		wrapper.unmount()
	})

	it("steps by one unit and stops at what is left, also for fractions", () => {
		const wrapper = mountDialog()
		const state = wrapper.vm.$.setupState
		state.returnItems = [{ item_code: "CABLE-M", quantity: 2.5, return_qty: 1, selected: true }]
		const [line] = state.returnItems
		state.incrementReturnQuantity(line)
		expect(line.return_qty).toBe(2)
		state.incrementReturnQuantity(line)
		expect(line.return_qty).toBe(2.5)
		state.incrementReturnQuantity(line)
		expect(line.return_qty).toBe(2.5)
		state.decrementReturnQuantity(line)
		expect(line.return_qty).toBe(1.5)
		state.decrementReturnQuantity(line)
		expect(line.return_qty).toBe(1)
		state.decrementReturnQuantity(line)
		expect(line.return_qty).toBe(1)
		wrapper.unmount()
	})

	it("select all still returns every line in full", () => {
		const wrapper = mountDialog()
		const state = wrapper.vm.$.setupState
		state.returnItems = [
			{ item_code: "CASE", quantity: 2, return_qty: 1, selected: false },
			{ item_code: "CABLE", quantity: 3, return_qty: 1, selected: false },
		]
		state.selectAllFilteredItems()
		expect(state.returnItems.map((i) => [i.selected, i.return_qty])).toEqual([[true, 2], [true, 3]])
		wrapper.unmount()
	})
})
