/** @vitest-environment jsdom */
import { mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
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
	FeatherIcon: { template: "<i />" },
	createResource: () => ({ fetch: vi.fn(), reload: vi.fn(), submit: vi.fn() }),
	call: vi.fn(),
}));
vi.mock("@/stores/posSettings", () => ({ usePOSSettingsStore: () => settingsMock }));
vi.mock("@/composables/useToast", () => ({
	useToast: () => ({ showWarning: vi.fn(), showInfo: vi.fn(), showSuccess: vi.fn(), showError: vi.fn() }),
}));
vi.mock("@/composables/useLongPress", () => ({
	useLongPress: () => ({ onPointerDown: vi.fn(), onPointerUp: vi.fn(), onPointerCancel: vi.fn() }),
}));
vi.mock("@/composables/usePaymentNumpad", () => ({
	usePaymentNumpad: () => ({
		numpadDisplay: "", numpadValue: "", numpadInput: vi.fn(), numpadBackspace: vi.fn(),
		numpadClear: vi.fn(), setNumpadValue: vi.fn(),
	}),
}));
vi.mock("@/composables/useResponsivePayment", () => ({
	useResponsivePayment: () => ({
		dynamicDialogSize: {}, isMobileView: true, dialogContentMaxHeight: "100vh",
		dynamicLeftColumnHeight: "auto", isCompactMode: false, isSmallMobile: true,
		dynamicGap: "", dynamicTextSize: { header: "", amount: "", body: "", grandTotal: "" },
		dynamicButtonHeight: "h-11", mobileButtonSize: { height: "h-11", text: "text-sm", gap: "gap-2", icon: "w-4 h-4" },
		dynamicNumpadSize: {},
	}),
}));
vi.mock("@/utils/offline/workerClient", () => ({ offlineWorker: {} }));

const method = (mode_of_payment, type = "Cash") => ({ mode_of_payment, type });
let wrapper;

async function openDialog(props = {}) {
	wrapper = mount(PaymentDialog, {
		props: { modelValue: true, grandTotal: 100, currency: "USD", ...props },
		global: { mocks: { __: globalThis.__ } },
	});
	await nextTick();
	return wrapper;
}

async function enterMobileAmount(amount) {
	await nextTick();
	const input = wrapper.get('input[placeholder="Custom"]');
	await input.setValue(String(amount));
	const addButton = wrapper.findAll('button').find((button) => button.text().trim() === 'Add');
	await addButton.trigger('click');
	await nextTick();
}

function submitButton() {
	return wrapper.findAll('button').find((button) => button.text().includes('Complete Payment'));
}

afterEach(() => {
	wrapper?.unmount();
	wrapper = null;
	settingsMock.useExactAmount = false;
});

describe("PaymentDialog split payments", () => {
	it.each([
		[1, ["Cash"]],
		[2, ["Cash", "Card"]],
		[4, ["Cash", "Card", "Transfer", "Voucher"]],
	])("renders all %i POS Profile payment methods", async (_count, names) => {
		await openDialog();
		wrapper.vm.$.setupState.paymentMethods = names.map((name) => method(name));
		await nextTick();
		for (const name of names) expect(wrapper.text()).toContain(name);
		expect(wrapper.findAll('[data-testid="payment-live-result"]')).toHaveLength(1);
	});

	it("updates remaining, covered, and cash change as split amounts are added", async () => {
		await openDialog();
		const state = wrapper.vm.$.setupState;
		state.paymentMethods = [method("Cash"), method("Card", "Bank")];
		state.lastSelectedMethod = state.paymentMethods[0];

		await enterMobileAmount(40);
		await nextTick();
		expect(wrapper.get('[data-testid="payment-live-result"]').text()).toContain("Remaining:");
		expect(wrapper.get('[data-testid="payment-live-result"]').text()).toContain("60.00");

		state.lastSelectedMethod = state.paymentMethods[1];
		await enterMobileAmount(60);
		await nextTick();
		expect(wrapper.get('[data-testid="payment-live-result"]').text()).toBe("Amount covered");

		state.clearAll();
		state.lastSelectedMethod = state.paymentMethods[0];
		await enterMobileAmount(105);
		await nextTick();
		expect(wrapper.get('[data-testid="payment-live-result"]').text()).toContain("Change:");
		expect(wrapper.get('[data-testid="payment-live-result"]').text()).toContain("5.00");
	});

	it("keeps non-cash exact amount validation and disables submit until covered", async () => {
		settingsMock.useExactAmount = true;
		await openDialog();
		const state = wrapper.vm.$.setupState;
		state.paymentMethods = [method("Card", "Bank")];
		state.lastSelectedMethod = state.paymentMethods[0];
		await nextTick();
		expect(state.paymentEntries).toHaveLength(0);
		expect(state.canComplete).toBe(false);
		expect(submitButton().element.disabled).toBe(true);
		expect(wrapper.get('[data-testid="payment-live-result"]').text()).toContain("Remaining:");

		const payButton = wrapper.findAll('button').find((button) => button.text().includes("Pay"));
		await payButton.trigger("click");
		await nextTick();
		expect(state.paymentEntries).toHaveLength(1);
		expect(state.canComplete).toBe(true);
		expect(submitButton().element.disabled).toBe(false);
	});

	it("shows applied write-off feedback and enables submit when it covers the balance", async () => {
		await openDialog({ allowWriteOff: true, writeOffLimit: 2 });
		const state = wrapper.vm.$.setupState;
		state.paymentMethods = [method("Cash")];
		state.lastSelectedMethod = state.paymentMethods[0];
		await enterMobileAmount(98);
		expect(submitButton().element.disabled).toBe(true);

		state.applyWriteOff = true;
		await nextTick();
		const feedback = wrapper.get('[data-testid="payment-live-result"]').text();
		expect(feedback).toContain("Write-off applied:");
		expect(feedback).toContain("2.00");
		expect(feedback).not.toContain("Remaining:");
		expect(state.effectiveRemainingAmount).toBe(0);
		expect(submitButton().element.disabled).toBe(false);
	});

	it("disables submit for non-cash overpayment in exact amount mode", async () => {
		settingsMock.useExactAmount = true;
		await openDialog();
		const state = wrapper.vm.$.setupState;
		state.paymentMethods = [method("Card", "Bank")];
		state.lastSelectedMethod = state.paymentMethods[0];
		await state.addCustomPayment(state.paymentMethods[0], 101);
		await nextTick();
		expect(state.paymentEntries).toHaveLength(0);
		expect(submitButton().element.disabled).toBe(true);
	});
});
