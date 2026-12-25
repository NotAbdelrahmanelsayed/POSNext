/** @vitest-environment jsdom */
import { mount, flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import PaymentDialog from "../PaymentDialog.vue";

const settingsMock = vi.hoisted(() => ({
	enableSalesPersons: false,
	allowAdditionalDiscount: false,
	usePercentageDiscount: false,
	useExactAmount: false,
}));

vi.hoisted(() => {
	globalThis.__ = (text, args) => text.replace(/{(\d+)}/g, (_, i) => args?.[i] ?? `{${i}}`);
});

vi.mock("frappe-ui", () => ({
	Dialog: { template: "<div><slot name='body-content' /></div>" },
	createResource: () => ({ reload: vi.fn(), submit: vi.fn() }),
	call: vi.fn(),
}));
vi.mock("@/stores/posSettings", () => ({
	usePOSSettingsStore: () => settingsMock,
}));
vi.mock("@/composables/useToast", () => ({
	useToast: () => ({ showWarning: vi.fn(), showInfo: vi.fn(), showSuccess: vi.fn(), showError: vi.fn() }),
}));
vi.mock("@/composables/useDialogSubmit", () => ({ useDialogSubmit: vi.fn() }));
vi.mock("@/composables/useLongPress", () => ({
	useLongPress: () => ({ onPointerDown: vi.fn(), onPointerUp: vi.fn(), onPointerCancel: vi.fn() }),
}));
vi.mock("@/composables/usePaymentNumpad", () => ({
	usePaymentNumpad: () => ({ numpadDisplay: "", numpadValue: "", numpadInput: vi.fn(), numpadBackspace: vi.fn(), numpadClear: vi.fn(), setNumpadValue: vi.fn() }),
}));
vi.mock("@/composables/useResponsivePayment", () => ({
	useResponsivePayment: () => ({
		dynamicDialogSize: {}, isMobileView: true, dialogContentMaxHeight: "100vh", dynamicLeftColumnHeight: "auto",
		isCompactMode: false, isSmallMobile: false, dynamicGap: "", dynamicTextSize: { header: "" },
		dynamicButtonHeight: "", mobileButtonSize: { height: "h-11", text: "text-sm", gap: "gap-2", icon: "w-4 h-4" }, dynamicNumpadSize: {},
	}),
}));
vi.mock("@/utils/offline/workerClient", () => ({ offlineWorker: {} }));

const method = { mode_of_payment: "Cash", type: "Cash" };
const bankMethod = { mode_of_payment: "Bank", type: "Bank" };
const mountPayment = (props = {}) => mount(PaymentDialog, {
	props: { modelValue: true, grandTotal: 6136, currency: "USD", debtCollection: true, allowPartialPayment: true, ...props },
	global: { mocks: { __: globalThis.__ } },
});
const stateOf = (wrapper) => wrapper.vm.$.setupState;
const setMethod = async (wrapper, selected = method) => {
	stateOf(wrapper).paymentMethods = [selected];
	stateOf(wrapper).lastSelectedMethod = selected;
	await wrapper.vm.$nextTick();
};
const button = (wrapper, testid) => wrapper.get(`[data-testid="${testid}"]`);
const visibleFooterButtons = (wrapper) =>
	button(wrapper, "mobile-footer-actions").findAll("button").map((el) => el.attributes("data-testid") || el.text().trim());
const expectFooterButtons = (wrapper, expected) => {
	const buttons = visibleFooterButtons(wrapper);
	expect(buttons).toEqual(expected);
	expect(wrapper.find('[data-testid="credit-sale-actions"]').exists()).toBe(false);
};

describe("debt collection payment", () => {
	afterEach(() => {
		settingsMock.useExactAmount = false;
	});
	it("shows only the record button while an amount is typed", async () => {
		const wrapper = mountPayment(); await setMethod(wrapper);
		await wrapper.get('input[type="number"]').setValue("1136");
		expectFooterButtons(wrapper, ["debt-record-payment"]);
	});

	it("shows only Pay remaining when no amount or entries exist", async () => {
		const wrapper = mountPayment(); await setMethod(wrapper);
		expectFooterButtons(wrapper, ["pay-full-remaining"]);
	});

	it("shows record plus outlined remaining after a partial entry", async () => {
		const wrapper = mountPayment(); await setMethod(wrapper);
		await stateOf(wrapper).addCustomPayment(method, 1000); await wrapper.vm.$nextTick();
		expectFooterButtons(wrapper, ["debt-record-payment", "debt-pay-remaining"]);
	});

	it("shows only record after the balance is fully covered", async () => {
		const wrapper = mountPayment(); await setMethod(wrapper);
		await stateOf(wrapper).addCustomPayment(method, 6136); await wrapper.vm.$nextTick();
		expectFooterButtons(wrapper, ["debt-record-payment"]);
	});

	it("desktop Enter adds debt payment without completing it", async () => {
		const wrapper = mountPayment(); await setMethod(wrapper);
		const clear = vi.fn();
		await stateOf(wrapper).applyPaymentEnter(1000, clear);
		expect(stateOf(wrapper).totalPaid).toBe(1000);
		expect(wrapper.emitted("payment-completed")).toBeUndefined();
		expect(clear).toHaveBeenCalledOnce();
		await stateOf(wrapper).applyPaymentEnter(0, clear);
		await flushPromises();
		expect(wrapper.emitted("payment-completed")).toHaveLength(1);
	});

	it("keeps Pay remaining and Complete Payment buttons for a normal sale", async () => {
		const wrapper = mountPayment({ debtCollection: false }); await setMethod(wrapper);
		expect(button(wrapper, "pay-full-remaining").exists()).toBe(true);
		expect(wrapper.find('[data-testid="complete-payment"]').exists()).toBe(false);
		stateOf(wrapper).paymentEntries = [{ mode_of_payment: "Cash", amount: 6136 }];
		await wrapper.vm.$nextTick();
		expect(wrapper.find('[data-testid="pay-full-remaining"]').exists()).toBe(false);
		expect(button(wrapper, "complete-payment").exists()).toBe(true);
	});

	it("records the typed amount and completes as partial", async () => {
		const wrapper = mountPayment(); await setMethod(wrapper);
		await wrapper.get('input[type="number"]').setValue("1136");
		await button(wrapper, "debt-record-payment").trigger("click"); await flushPromises();
		const payload = wrapper.emitted("payment-completed")[0][0];
		expect(payload.payments.reduce((sum, p) => sum + p.amount, 0)).toBe(1136);
		expect(payload.is_partial_payment).toBe(true); expect(payload.outstanding_amount).toBe(5000);
	});

	it("records an existing split, while remaining adds the balance without completing", async () => {
		const wrapper = mountPayment(); await setMethod(wrapper);
		await wrapper.get('input[type="number"]').setValue("1136");
		await wrapper.findAll("button").find((b) => b.text().trim() === "Add").trigger("click"); await flushPromises();
		await button(wrapper, "debt-record-payment").trigger("click"); await flushPromises();
		expect(wrapper.emitted("payment-completed")[0][0].paid_amount).toBe(1136);
		const remaining = mountPayment(); await setMethod(remaining);
		await remaining.get('input[type="number"]').setValue("1136");
		await remaining.findAll("button").find((b) => b.text().trim() === "Add").trigger("click"); await flushPromises();
		await button(remaining, "debt-pay-remaining").trigger("click"); await flushPromises();
		expect(remaining.emitted("payment-completed")).toBeUndefined();
		expect(stateOf(remaining).totalPaid).toBe(6136);
	});

	it("rejects overpayment and permits the exact remaining balance", async () => {
		const wrapper = mountPayment(); await setMethod(wrapper);
		await wrapper.get('input[type="number"]').setValue("7000"); await flushPromises();
		expect(button(wrapper, "debt-record-payment").element.disabled).toBe(true);
		expect(wrapper.text()).toContain("The amount is more than the remaining balance");
		expect(stateOf(wrapper).totalPaid).toBe(0);
		expect(wrapper.emitted("payment-completed")).toBeUndefined();
		await wrapper.get('input[type="number"]').setValue("6136"); await button(wrapper, "debt-record-payment").trigger("click"); await flushPromises();
		expect(wrapper.emitted("payment-completed")[0][0].paid_amount).toBe(6136);
	});

	it("offers exact balance and no quick amount above it", async () => {
		const wrapper = mountPayment(); await setMethod(wrapper); await wrapper.vm.$nextTick();
		const amounts = wrapper.findAll('[data-testid="quick-amount"]').map((b) => Number(b.text().replace(/[^\d.]/g, ""))).filter(Number.isFinite);
		expect(amounts).toContain(6136); expect(amounts.every((amount) => amount <= 6136)).toBe(true);
	});

	it("does not complete twice on a double tap", async () => {
		const wrapper = mountPayment(); await setMethod(wrapper); await wrapper.get('input[type="number"]').setValue("1136");
		const primary = button(wrapper, "debt-record-payment"); await Promise.all([primary.trigger("click"), primary.trigger("click")]); await flushPromises();
		expect(wrapper.emitted("payment-completed")).toHaveLength(1);
	});

	it("adds the typed amount to existing entries before recording", async () => {
		const wrapper = mountPayment(); await setMethod(wrapper);
		await stateOf(wrapper).addCustomPayment(method, 1000); await wrapper.vm.$nextTick();
		await wrapper.get('input[type="number"]').setValue("136"); await button(wrapper, "debt-record-payment").trigger("click"); await flushPromises();
		expect(wrapper.emitted("payment-completed")[0][0].paid_amount).toBe(1136);
	});

	it("shows partial completion only when normal sales allow it", async () => {
		const allowed = mountPayment({ debtCollection: false, grandTotal: 6136, allowPartialPayment: true });
		stateOf(allowed).paymentEntries = [{ mode_of_payment: "Cash", amount: 1000 }]; await allowed.vm.$nextTick();
		await button(allowed, "partial-payment-complete").trigger("click"); await flushPromises();
		expect(allowed.emitted("payment-completed")[0][0].paid_amount).toBe(1000);
		const denied = mountPayment({ debtCollection: false, grandTotal: 6136, allowPartialPayment: false });
		stateOf(denied).paymentEntries = [{ mode_of_payment: "Cash", amount: 1000 }]; await denied.vm.$nextTick();
		expect(denied.find('[data-testid="partial-payment-complete"]').exists()).toBe(false);
	});

	it("preserves cash change for a normal sale", async () => {
		const wrapper = mountPayment({ debtCollection: false, grandTotal: 100 }); await setMethod(wrapper);
		await wrapper.vm.$.setupState.addCustomPayment(method, 120); await flushPromises();
		expect(stateOf(wrapper).totalPaid).toBe(120);
	});

	it("hides No items only during debt collection", () => {
		expect(mountPayment().text()).not.toContain("No items");
		expect(mountPayment({ debtCollection: false }).text()).toContain("No items");
	});

	it("clears prefilled amount when tapping a mobile quick amount", async () => {
		const wrapper = mountPayment({ modelValue: false, grandTotal: 6136 });
		stateOf(wrapper).paymentMethods = [method];
		await wrapper.setProps({ modelValue: true }); await flushPromises();
		expect(wrapper.get('input[type="number"]').element.value).toBe("6136.00");
		const quickBtn = wrapper.get('[data-testid="quick-amount"]');
		const quickLabel = quickBtn.text().trim();
		const quickAmount = Number(quickLabel.replace(/[^\d.]/g, ""));
		await quickBtn.trigger("click"); await flushPromises();
		expect(stateOf(wrapper).mobileCustomAmount).toBe("");
		const recordBtn = button(wrapper, "debt-record-payment");
		expect(recordBtn.element.disabled).toBe(false);
		expect(recordBtn.text()).toContain(quickLabel);
		await recordBtn.trigger("click"); await flushPromises();
		expect(wrapper.emitted("payment-completed")).toHaveLength(1);
		expect(wrapper.emitted("payment-completed")[0][0].paid_amount).toBe(quickAmount);
	});

	it("records the full balance after tapping a quick amount equal to it", async () => {
		const wrapper = mountPayment({ modelValue: false, grandTotal: 100 });
		stateOf(wrapper).paymentMethods = [method];
		await wrapper.setProps({ modelValue: true }); await flushPromises();
		expect(wrapper.get('input[type="number"]').element.value).toBe("100.00");
		await wrapper.get('[data-testid="quick-amount"]').trigger("click"); await flushPromises();
		expect(stateOf(wrapper).mobileCustomAmount).toBe("");
		const recordBtn = button(wrapper, "debt-record-payment");
		expect(recordBtn.element.disabled).toBe(false);
		await recordBtn.trigger("click"); await flushPromises();
		expect(wrapper.emitted("payment-completed")).toHaveLength(1);
		expect(wrapper.emitted("payment-completed")[0][0].paid_amount).toBe(100);
	});

	it("allows partial bank debt payment even when exact amount mode is enabled", async () => {
		settingsMock.useExactAmount = true;
		const wrapper = mountPayment({ grandTotal: 1000 }); await setMethod(wrapper, bankMethod);
		const input = wrapper.get('input[type="number"]');
		expect(input.element.disabled).toBe(false);
		await input.setValue("200");
		await button(wrapper, "debt-record-payment").trigger("click"); await flushPromises();
		const payload = wrapper.emitted("payment-completed")[0][0];
		expect(payload.paid_amount).toBe(200);
		expect(payload.is_partial_payment).toBe(true);
	});

	it("keeps bank input disabled in exact amount mode for a normal sale", async () => {
		settingsMock.useExactAmount = true;
		const wrapper = mountPayment({ debtCollection: false, grandTotal: 1000 }); await setMethod(wrapper, bankMethod);
		expect(wrapper.get('input[type="number"]').element.disabled).toBe(true);
	});
});
