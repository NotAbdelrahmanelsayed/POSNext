import { mount, flushPromises } from "@vue/test-utils"
import { afterEach, describe, expect, it, vi } from "vitest"
import CustomerDuesDialog from "../CustomerDuesDialog.vue"
import duesSource from "../CustomerDuesDialog.vue?raw"

const { call, localeState } = vi.hoisted(() => ({ call: vi.fn(), localeState: { value: "en" } }))

vi.mock("frappe-ui", () => ({
	call,
	LoadingIndicator: { template: "<span/>" },
}))
vi.mock("@/components/sale/PaymentDialog.vue", () => ({ default: { template: "<div/>" } }))
vi.mock("@/components/sale/ReturnInvoiceDialog.vue", () => ({ default: { template: "<div/>" } }))
vi.mock("@/composables/useShift", () => ({ useShift: () => ({ currentShift: { value: null } }) }))
vi.mock("@/composables/useLocale", () => ({ useLocale: () => ({ locale: localeState, isRTL: { value: localeState.value === "ar" } }) }))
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
afterEach(() => { wrapper?.unmount(); call.mockReset(); localeState.value = "en" })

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

	it("keeps each invoice number LTR but lets it break instead of clipping", async () => {
		await open(statement())
		const number = wrapper.findAll("span").find((s) => s.classes().includes("font-mono"))
		expect(number.attributes("dir")).toBe("ltr")
		expect(number.classes()).toEqual(expect.arrayContaining(["break-all", "text-[10px]"]))
		expect(number.classes()).not.toContain("whitespace-nowrap")
	})

	it("wraps a return's two long numbers onto their own phone lines without clipping", async () => {
		const name = "ACC-SINV-RET-2027-000000000001"
		const against = "ACC-SINV-2027-000000000000002"
		await open(statement({
			due_invoices: [],
			settled_invoices: [invoice({ name, status: "Return", is_return: true, grand_total: -50, outstanding_amount: 0, return_against: against })],
		}))
		const numbers = wrapper.findAll("span.font-mono")
		expect(numbers.map((n) => n.text())).toEqual([name, `vs ${against}`])
		for (const number of numbers) {
			expect(number.attributes("dir")).toBe("ltr")
			expect(number.classes()).toEqual(expect.arrayContaining(["break-all", "text-[10px]"]))
		}
		const row = numbers[0].element.parentElement
		expect(row.className).toContain("flex-wrap")
		expect(row.className).toContain("sm:flex-nowrap")
	})

	it("shows an Arabic month name with Western digits when the POS language is Arabic", async () => {
		localeState.value = "ar"
		const state = await open(statement())
		const formatted = state.formatDate("2027-01-01")
		expect(formatted).toContain("يناير")
		expect(formatted).toContain("2027")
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

	// Every status ERPNext gives a shop invoice lands in exactly one chip, so
	// the status chips add up to «All». Not covered: the "... and Discounted"
	// statuses of invoice discounting, which shops do not use.
	it("puts every invoice in exactly one status chip, so the chips add up to All", async () => {
		const state = await open(statement({
			due_invoices: [
				invoice({ name: "A-UNPAID", status: "Unpaid", outstanding_amount: 300 }),
				invoice({ name: "A-PART", status: "Partly Paid", outstanding_amount: 100 }),
				invoice({ name: "A-LATE", status: "Overdue", outstanding_amount: 300 }),
			],
			settled_invoices: [
				invoice({ name: "A-PAID", status: "Paid", outstanding_amount: 0 }),
				invoice({ name: "A-CREDIT-NOTE", status: "Credit Note Issued", outstanding_amount: 0 }),
				invoice({ name: "A-RET", status: "Return", grand_total: -50, outstanding_amount: 0, is_return: true }),
			],
		}))
		const statusChips = state.filterChips.filter((chip) => chip.value !== "all")
		const seen = new Map()
		for (const chip of statusChips) {
			state.activeFilter = chip.value
			for (const inv of state.filteredInvoices) seen.set(inv.name, [...(seen.get(inv.name) || []), chip.value])
		}
		expect([...seen.keys()].sort()).toEqual(state.allInvoices.map((i) => i.name).sort())
		for (const chips of seen.values()) expect(chips).toHaveLength(1)
		const count = (label) => Number(label.match(/\((\d+)\)/)[1])
		const sum = statusChips.reduce((total, chip) => total + count(chip.label), 0)
		expect(sum).toBe(count(state.filterChips[0].label))
	})

	it("hides the return chip when the customer has no returns", async () => {
		const state = await open(statement())
		expect(state.filterChips.map((chip) => chip.label)).not.toContain("Return (0)")
	})
})
