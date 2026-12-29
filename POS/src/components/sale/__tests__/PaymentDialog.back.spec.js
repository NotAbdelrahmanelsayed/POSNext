/** @vitest-environment jsdom */
import { mount, flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PaymentDialog from "../PaymentDialog.vue";
import { nextTick } from "vue";
import { __resetBackToCloseForTests } from "@/composables/useBackToClose";
import { fakeBackHistory } from "@/composables/__tests__/backHistory";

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

describe("payment window Back", () => {
	let history;
	let wrapper;
	beforeEach(() => { history = fakeBackHistory(); });
	afterEach(async () => {
		wrapper?.unmount();
		await nextTick();
		globalThis.__ = (text, args) => text.replace(/{(\d+)}/g, (_, i) => args?.[i] ?? `{${i}}`);
		__resetBackToCloseForTests();
		history.restore();
	});
	const openPayment = async (props = {}) => {
		wrapper = mount(PaymentDialog, {
			props: {
				modelValue: true, grandTotal: 100, currency: "USD", ...props,
				"onUpdate:modelValue": (value) => wrapper.setProps({ modelValue: value }),
			},
			global: { mocks: { __: globalThis.__ } },
		});
		await nextTick();
	};

	it("closes through the X model path and never submits a payment", async () => {
		await openPayment();
		expect(wrapper.get('[data-testid="payment-dialog"]').exists()).toBe(true);
		window.history.back();
		await vi.waitFor(() => expect(wrapper.emitted("update:modelValue")).toEqual([[false]]));
		expect(wrapper.emitted("payment-completed")).toBeUndefined();
		expect(window.location.pathname).toBe("/pos");
	});

	it("labels a fully covered amount before payment submission", async () => {
		await openPayment();
		const state = wrapper.vm.$.setupState;
		state.lastSelectedMethod = { mode_of_payment: "Cash", type: "Cash" };
		state.paymentEntries = [{ mode_of_payment: "Cash", amount: 100 }];
		await nextTick();

		expect(wrapper.text()).toContain("Amount covered");
		expect(wrapper.text()).not.toContain("Fully Paid");
		expect(wrapper.emitted("payment-completed")).toBeUndefined();
	});

	it("shows the live remaining amount with the same currency rounding", async () => {
		await openPayment({ grandTotal: 100.005 });
		const result = wrapper.get('[data-testid="payment-live-result"]');
		expect(result.attributes("aria-live")).toBe("polite");
		expect(result.text()).toContain("Remaining:");
		expect(result.text()).toContain("$ 100.00");
	});

	it("shows the live covered and change states", async () => {
		await openPayment();
		const state = wrapper.vm.$.setupState;
		state.paymentEntries = [{ mode_of_payment: "Cash", amount: 100 }];
		await nextTick();
		expect(wrapper.get('[data-testid="payment-live-result"]').text()).toBe("Amount covered");

		state.paymentEntries = [{ mode_of_payment: "Cash", amount: 105 }];
		await nextTick();
		expect(wrapper.get('[data-testid="payment-live-result"]').text()).toContain("Change:");
		expect(wrapper.get('[data-testid="payment-live-result"]').text()).toContain("$ 5.00");
	});

	it("uses the Arabic live result labels when the locale translator supplies them", async () => {
		const labels = {
			"Change:": "الباقي للعميل:",
			"Remaining:": "متبقٍ على العميل:",
			"Amount covered": "المبلغ مكتمل",
		};
		globalThis.__ = (text) => labels[text] || text;
		await openPayment();
		const result = wrapper.get('[data-testid="payment-live-result"]');
		expect(result.text()).toBe("متبقٍ على العميل: $ 100.00");
		wrapper.vm.$.setupState.paymentEntries = [{ mode_of_payment: "Cash", amount: 100 }];
		await nextTick();
		expect(result.text()).toBe("المبلغ مكتمل");
		wrapper.vm.$.setupState.paymentEntries = [{ mode_of_payment: "Cash", amount: 103 }];
		await nextTick();
		expect(result.text()).toBe("الباقي للعميل: $ 3.00");
	});

	it("refuses Back while submitting and can close after submission finishes", async () => {
		await openPayment({ isSubmitting: true });
		window.history.back();
		await vi.waitFor(() => expect(history.pops).toBe(1));
		await nextTick();
		expect(wrapper.emitted("update:modelValue")).toBeUndefined();
		expect(wrapper.emitted("payment-completed")).toBeUndefined();
		expect(history.index).toBe(2);
		await wrapper.setProps({ isSubmitting: false });
		window.history.back();
		await vi.waitFor(() => expect(wrapper.emitted("update:modelValue")).toEqual([[false]]));
		expect(wrapper.emitted("payment-completed")).toBeUndefined();
	});

	it("records a phone debt payment and closes the dialog", async () => {
		await openPayment({ debtCollection: true });
		const state = wrapper.vm.$.setupState;
		state.lastSelectedMethod = { mode_of_payment: "Cash", type: "Cash" };
		state.paymentEntries = [{ mode_of_payment: "Cash", amount: 100 }];
		await nextTick();

		await wrapper.get('[data-testid="debt-record-payment"]').trigger("click");
		await vi.waitFor(() => expect(wrapper.emitted("payment-completed")).toHaveLength(1));
		expect(wrapper.emitted("update:modelValue")).toEqual([[false]]);
	});

	it("uses Cancel for the overpay window, leaving payment open", async () => {
		await openPayment();
		const state = wrapper.vm.$.setupState;
		const result = state.showOverpayConfirm({ title: "", message: "" });
		await nextTick();
		expect(history.index).toBe(3);
		window.history.back();
		await vi.waitFor(() => expect(state.overpayConfirmVisible).toBe(false));
		expect(await result).toBe(false);
		expect(wrapper.emitted("update:modelValue")).toBeUndefined();
		expect(wrapper.emitted("payment-completed")).toBeUndefined();
	});
});
