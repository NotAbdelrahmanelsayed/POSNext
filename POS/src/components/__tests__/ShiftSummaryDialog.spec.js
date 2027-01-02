// @vitest-environment jsdom
// «عرض الوردية» shows the open shift so far and never closes it by itself.
import { flushPromises, mount } from "@vue/test-utils"
import { afterEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
	submit: vi.fn(),
	settings: { hideExpectedAmount: false },
	reload: vi.fn(async () => {}),
	offline: null,
}))
vi.hoisted(() => {
	globalThis.__ = (s, args) => String(s).replace(/\{(\d+)\}/g, (_, i) => args?.[i] ?? "")
})
vi.mock("frappe-ui", () => ({
	Dialog: { props: ["modelValue", "options"], template: "<div v-if='modelValue'><slot name='body-content' /><slot name='actions' /></div>" },
	Button: { template: "<button v-bind='$attrs'><slot /></button>" },
}))
vi.mock("../../composables/useShift", () => ({ useShift: () => ({ getClosingShiftData: { submit: mocks.submit } }) }))
vi.mock("../../composables/useOfflineStatus", async () => {
	const { ref } = await import("vue")
	mocks.offline = ref(false)
	return { useOfflineStatus: () => ({ isOffline: mocks.offline }) }
})
vi.mock("../../composables/useLocale", () => ({ useLocale: () => ({ locale: { value: "ar" } }) }))
vi.mock("../../stores/posSettings", async () => {
	const { reactive } = await import("vue")
	const store = reactive(mocks.settings)
	store.reloadSettings = mocks.reload
	return { usePOSSettingsStore: () => store }
})
vi.mock("pinia", async (orig) => {
	const actual = await orig()
	const { toRef } = await import("vue")
	return { ...actual, storeToRefs: (store) => ({ hideExpectedAmount: toRef(store, "hideExpectedAmount") }) }
})

const { default: ShiftSummaryDialog } = await import("../ShiftSummaryDialog.vue")

const preview = {
	pos_profile: "Main",
	period_start_date: "2027-01-02 09:00:00",
	sales_total: 920, sales_count: 3, grand_total: 770,
	returns_total: -150, returns_count: 1,
	expenses_total: 40, expenses_count: 1,
	payment_reconciliation: [
		{ mode_of_payment: "Cash", expected_amount: 530, is_cash_drawer: 1 },
		{ mode_of_payment: "Wallet", expected_amount: 200, is_cash_drawer: 0 },
	],
}

function mountDialog(props = {}) {
	return mount(ShiftSummaryDialog, {
		props: { modelValue: true, openingShift: "OPEN-1", ...props },
		global: { mocks: { __: globalThis.__ } },
	})
}

afterEach(() => {
	mocks.submit.mockReset()
	mocks.reload.mockClear()
	mocks.settings.hideExpectedAmount = false
	mocks.offline.value = false
})

describe("ShiftSummaryDialog", () => {
	it("reads the open shift preview and shows sales, net sales and cash in the drawer", async () => {
		mocks.submit.mockResolvedValue(preview)
		const wrapper = mountDialog()
		await flushPromises()
		expect(mocks.submit).toHaveBeenCalledWith({ opening_shift: "OPEN-1" })
		expect(wrapper.get('[data-testid="shift-summary-sales"]').text()).toContain("920")
		expect(wrapper.get('[data-testid="shift-summary-net"]').text()).toContain("770")
		expect(wrapper.get('[data-testid="shift-summary-cash"]').text()).toContain("530")
		// A number never breaks in the middle on a narrow phone.
		expect(wrapper.get('[data-testid="shift-summary-sales"]').text()).not.toMatch(/\d \d/)
		expect(wrapper.text()).toContain("3 invoices")
		expect(wrapper.text()).toContain("1 returns")
		// Arabic start time: Arabic month name, Western digits, no seconds.
		expect(wrapper.text()).toMatch(/Started .*يناير/)
		expect(wrapper.text()).not.toContain(":00:00")
		expect(wrapper.text()).not.toContain("Existing Shift Found")
		expect(wrapper.text()).not.toContain("Close & Open New")
	})

	it("shows no money at all when the shop counts the drawer blind", async () => {
		mocks.settings.hideExpectedAmount = true
		mocks.submit.mockResolvedValue(preview)
		const wrapper = mountDialog()
		await flushPromises()
		expect(mocks.reload).toHaveBeenCalled()
		expect(wrapper.find('[data-testid="shift-summary-cash"]').exists()).toBe(false)
		expect(wrapper.find('[data-testid="shift-summary-sales"]').exists()).toBe(false)
		expect(wrapper.find('[data-testid="shift-summary-net"]').exists()).toBe(false)
		const text = wrapper.get('[data-testid="shift-summary"]').text()
		for (const amount of ["920", "770", "150", "530", "40"]) expect(text).not.toContain(amount)
		expect(text).toContain("3 invoices")
	})

	it("asks for internet instead of calling the server when offline, then loads once back online", async () => {
		mocks.offline.value = true
		mocks.submit.mockResolvedValue(preview)
		const wrapper = mountDialog()
		await flushPromises()
		expect(mocks.submit).not.toHaveBeenCalled()
		expect(wrapper.text()).toContain("Connect to the internet to see the shift numbers.")
		mocks.offline.value = false
		await flushPromises()
		expect(mocks.submit).toHaveBeenCalledTimes(1)
		expect(wrapper.get('[data-testid="shift-summary-sales"]').text()).toContain("920")
	})

	it("shows a short message when the preview fails", async () => {
		mocks.submit.mockRejectedValue(new Error("boom"))
		const wrapper = mountDialog()
		await flushPromises()
		expect(wrapper.text()).toContain("Could not load the shift. Try again.")
		expect(wrapper.text()).not.toContain("boom")
	})

	it("only asks the parent to open the close screen; Back just closes", async () => {
		mocks.submit.mockResolvedValue(preview)
		const wrapper = mountDialog()
		await flushPromises()
		await wrapper.get('[data-testid="shift-summary-back"]').trigger("click")
		expect(wrapper.emitted("update:modelValue").at(-1)).toEqual([false])
		expect(wrapper.emitted("close-shift")).toBeUndefined()
		await wrapper.get('[data-testid="shift-summary-close-shift"]').trigger("click")
		expect(wrapper.emitted("close-shift")).toHaveLength(1)
	})

	it("ignores a slow answer that arrives after the dialog was closed and opened again", async () => {
		const pending = []
		mocks.submit.mockImplementation(() => new Promise((resolve) => pending.push(resolve)))
		const wrapper = mountDialog()
		await flushPromises()
		await wrapper.setProps({ modelValue: false })
		await wrapper.setProps({ modelValue: true })
		await flushPromises()
		expect(pending).toHaveLength(2)
		pending[0]({ ...preview, sales_total: 111 })
		await flushPromises()
		expect(wrapper.find('[data-testid="shift-summary-sales"]').exists()).toBe(false)
		// The newer request is still running, so the old answer must not end the wait either.
		expect(wrapper.find('[data-testid="shift-summary-loading"]').exists()).toBe(true)
		pending[1](preview)
		await flushPromises()
		expect(wrapper.get('[data-testid="shift-summary-sales"]').text()).toContain("920")
	})
})
