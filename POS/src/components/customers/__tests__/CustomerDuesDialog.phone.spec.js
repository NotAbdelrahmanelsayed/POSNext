import { mount, flushPromises } from "@vue/test-utils"
import { afterEach, describe, expect, it, vi } from "vitest"
import CustomerDuesDialog from "../CustomerDuesDialog.vue"
import duesSource from "../CustomerDuesDialog.vue?raw"

const { call } = vi.hoisted(() => ({ call: vi.fn() }))

vi.mock("frappe-ui", () => ({
	call,
	LoadingIndicator: { template: "<span/>" },
}))
vi.mock("@/components/sale/PaymentDialog.vue", () => ({ default: { template: "<div/>" } }))
vi.mock("@/components/sale/ReturnInvoiceDialog.vue", () => ({ default: { template: "<div/>" } }))
vi.mock("@/composables/useShift", () => ({ useShift: () => ({ currentShift: { value: null } }) }))
vi.mock("@/composables/useToast", () => ({ useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn(), showInfo: vi.fn() }) }))
vi.mock("@/composables/useWhatsAppStatement", () => ({ useWhatsAppStatement: () => ({ sharingCustomer: false, downloadingCustomer: false, copyingCustomer: false, shareStatement: vi.fn(), downloadStatement: vi.fn(), copyStatement: vi.fn() }) }))
vi.mock("@/utils/invoiceImage", () => ({ copyInvoiceImage: vi.fn() }))
vi.mock("@/utils/printCustomerStatement", () => ({ printCustomerStatement: vi.fn() }))
vi.mock("@/utils/translation", () => ({
	__: (text, args) => String(text).replace(/\{(\d+)\}/g, (_, i) => args?.[i] ?? ""),
}))

function invoice(over = {}) {
	return { name: "ACC-SINV-2027-00001", posting_date: "2027-01-01", status: "Unpaid", grand_total: 300, outstanding_amount: 300, is_return: false, items: [], payments: [], ...over }
}
function statement(over = {}) {
	return {
		summary: { due_count: 1, total_paid: 100, total_returned: 0, total_loans: 0, total_due: 300, total_credit: 0 },
		due_invoices: [invoice()],
		settled_invoices: [],
		loans: [],
		...over,
	}
}
let wrapper
afterEach(() => { wrapper?.unmount(); call.mockReset() })

async function open(data) {
	call.mockResolvedValue(data)
	wrapper = mount(CustomerDuesDialog, {
		props: { modelValue: false, customer: { name: "CUST-1", customer_name: "عميل" }, posProfile: "Shop", currency: "EGP" },
		global: { mocks: { __: (t, a) => String(t).replace(/\{(\d+)\}/g, (_, i) => a?.[i] ?? "") } },
	})
	await wrapper.setProps({ modelValue: true })
	await flushPromises()
	return wrapper.vm.$.setupState
}

function actionButtons() {
	return wrapper.findAll("button").filter((b) => ["Pay", "Print", "Return", "Copy Image"].includes(b.text()))
}

describe("customer dues dialog on a phone", () => {
	it("lays the row actions out as a two-column grid with full-height buttons", async () => {
		await open(statement())
		const buttons = actionButtons()
		expect(buttons.map((b) => b.text())).toEqual(["Pay", "Return", "Print", "Copy Image"])
		const row = buttons[0].element.parentElement
		expect(row.className).toContain("grid-cols-2")
		expect(row.className).toContain("sm:flex")
		for (const button of buttons) {
			expect(button.classes()).toEqual(expect.arrayContaining(["w-full", "min-h-[44px]", "justify-center", "whitespace-nowrap"]))
			expect(button.find("svg").classes()).toContain("shrink-0")
		}
	})

	it("drops the duplicated titles that collapse the buttons into icon squares", async () => {
		await open(statement())
		const byText = Object.fromEntries(actionButtons().map((b) => [b.text(), b]))
		expect(byText.Return.attributes("title")).toBeUndefined()
		expect(byText["Copy Image"].attributes("title")).toBeUndefined()
	})

	it("gives the sort select arrow-side padding and a phone tap height", async () => {
		await open(statement())
		const select = wrapper.find("select")
		expect(select.classes()).toEqual(expect.arrayContaining(["pe-8", "min-h-[44px]", "sm:min-h-0"]))
	})

	it("formats dates with the POS locale and Western digits", async () => {
		const state = await open(statement())
		const expected = new Date("2027-01-01").toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })
		expect(state.formatDate("2027-01-01")).toBe(expected)
		expect(state.formatDate("2027-01-01")).not.toMatch(/[\u0600-\u06FF]/)
		expect(duesSource).toMatch(/function formatDate[\s\S]*?DEFAULT_LOCALE/)
	})

	it("keeps the invoice number on one LTR line at a smaller size", async () => {
		await open(statement())
		const number = wrapper.findAll("span").find((s) => s.classes().includes("font-mono"))
		expect(number.attributes("dir")).toBe("ltr")
		expect(number.classes()).toEqual(expect.arrayContaining(["whitespace-nowrap", "text-[10px]"]))
	})
})

describe("customer dues filter counts on a phone", () => {
	const withReturn = () => statement({
		settled_invoices: [
			invoice({ name: "ACC-SINV-2026-00002", status: "Paid", outstanding_amount: 0, posting_date: "2026-12-01" }),
			invoice({ name: "ACC-SINV-RET-00003", status: "Return", grand_total: -50, outstanding_amount: 0, is_return: true, posting_date: "2026-12-02" }),
		],
	})

	it("names the invoice the status filters miss as a return with its own chip", async () => {
		const state = await open(withReturn())
		expect(state.allInvoices).toHaveLength(3)
		const labels = state.filterChips.map((chip) => chip.label)
		expect(labels).toEqual(["All (3)", "Unpaid (1)", "Partly Paid (0)", "Overdue (0)", "Return (1)", "Paid (1)"])
		state.activeFilter = "return"
		expect(state.filteredInvoices.map((i) => i.name)).toEqual(["ACC-SINV-RET-00003"])
	})

	it("hides the return chip when the customer has no returns", async () => {
		const state = await open(statement())
		expect(state.filterChips.map((chip) => chip.label)).not.toContain("Return (0)")
	})
})
