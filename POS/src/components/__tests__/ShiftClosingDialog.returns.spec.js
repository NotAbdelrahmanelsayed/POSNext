import { mount, flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPinia, defineStore, setActivePinia } from "pinia";
import ShiftClosingDialog from "../ShiftClosingDialog.vue";

const mocks = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("frappe-ui", () => ({
	Dialog: { template: "<div><slot name='body-content'/><slot name='actions'/></div>" },
	Button: { template: "<button><slot/></button>" }, Input: { template: "<input/>" }, FeatherIcon: { template: "<i/>" },
}));
vi.mock("@/composables/useShift", () => ({ useShift: () => ({ getClosingShiftData: { loading: false, submit: mocks.load }, submitClosingShift: {} }) }));
vi.mock("@/stores/posSettings", () => ({ usePOSSettingsStore: defineStore("test-settings", {
	state: () => ({ hideExpectedAmount: false }), actions: { reloadSettings: vi.fn() },
}) }));
vi.mock("@/stores/posShift", () => ({ usePOSShiftStore: () => ({ shiftTimerPaused: false }) }));
vi.mock("@/composables/useToast", () => ({ useToast: () => ({ showSuccess: vi.fn(), showWarning: vi.fn() }) }));
vi.mock("@/utils/printEod", () => ({ printEODReport: vi.fn() }));

let wrapper;
const translate = (text, args) => text.replace(/\{(\d+)\}/g, (_, i) => args?.[i] ?? "");
async function open(returnsTotal, salesTotal = 200, reconciliation = []) {
	vi.stubGlobal("__", translate);
	setActivePinia(createPinia());
	mocks.load.mockResolvedValue({
		returns_total: returnsTotal, returns_count: 1, sales_total: salesTotal, grand_total: 100,
		pos_transactions: [{ pos_invoice: "RETURN-1", is_return: 1, grand_total: -100, customer: "Customer" }],
		pos_payments: [{ payment_entry: "COLLECTION-1", paid_amount: 20, mode_of_payment: "Cash" }],
		collections_count: 1, collections_total: 20, payment_reconciliation: reconciliation,
	});
	wrapper = mount(ShiftClosingDialog, {
		props: { modelValue: false, openingShift: "SHIFT-1" },
		global: { mocks: { __: translate } },
	});
	await wrapper.setProps({ modelValue: true });
	await flushPromises();
}
afterEach(() => { wrapper?.unmount(); vi.unstubAllGlobals(); });

describe("closing shift returns", () => {
	it("names an uncounted active method and keeps an unused method at zero", async () => {
		await open(0, 0, [
			{ mode_of_payment: "نقدي", opening_amount: 0, expected_amount: 0, closing_amount: 0 },
			{ mode_of_payment: "Wallet", opening_amount: 0, expected_amount: 0, closing_amount: 0, has_movement: true },
			{ mode_of_payment: "Unused", opening_amount: 0, expected_amount: 0, closing_amount: 0 },
		])
		const state = wrapper.vm.$.setupState
		expect(state.paymentRowGroups.primary.map(row => row.mode_of_payment)).toContain("Wallet")
		expect(state.paymentRowGroups.others.map(row => row.mode_of_payment)).toContain("Unused")
		expect(state.missingAmountMessage).toContain("نقدي")
		expect(state.canSubmit).toBe(false)
		expect(wrapper.text()).not.toContain("✓ Balanced")
		const rows = state.closingData.payment_reconciliation
		rows[0].closing_amount = 10
		rows[0]._touched = true
		await flushPromises()
		expect(state.missingAmountMessage).toContain("Wallet")
		rows[1].closing_amount = 0
		rows[1]._touched = true
		await flushPromises()
		expect(state.canSubmit).toBe(true)
		expect(rows[2].closing_amount).toBe(0)
	})
	it.each([-100, 100, "-100", "100"])("renders return total %s with exactly one minus", async total => {
		await open(total);
		const card = wrapper.findAll("div").find(node => node.classes().includes("bg-red-50") && node.classes().includes("border-red-200"));
		expect(card.text()).toContain("-100.00 EGP");
		expect(card.text()).not.toContain("--");
		expect(wrapper.vm.$.setupState.netCashImpact).toBe(100);
	});
	it("keeps zero sales when calculating the net impact of returns", async () => {
		await open(100, 0);
		expect(wrapper.vm.$.setupState.netCashImpact).toBe(-100);
	});
	it("keeps invoice and payment mobile/desktop views exclusive, with one return row per view", async () => {
		await open(-100);
		wrapper.vm.$.setupState.showPaymentEntries = true;
		await flushPromises();
		const mobileViews = wrapper.findAll('div.md\\:hidden.divide-y');
		const desktopViews = wrapper.findAll('div.hidden.md\\:block.overflow-x-auto');
		expect(mobileViews).toHaveLength(2);
		expect(desktopViews).toHaveLength(2);
		// Tailwind's matching md boundary hides mobile exactly when desktop opens.
		for (const view of mobileViews) expect(view.classes()).not.toContain("md:block");
		for (const view of desktopViews) expect(view.classes()).not.toContain("md:hidden");
		expect(mobileViews[0].text().match(/RETURN-1/g)).toHaveLength(1);
		expect(desktopViews[0].findAll("tbody tr")).toHaveLength(1);
		expect(desktopViews[0].text().match(/RETURN-1/g)).toHaveLength(1);
		expect(mobileViews[1].text().match(/COLLECTION-1/g)).toHaveLength(1);
		expect(desktopViews[1].findAll("tbody tr")).toHaveLength(1);
	});
});
