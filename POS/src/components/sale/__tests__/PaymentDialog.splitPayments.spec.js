/** @vitest-environment jsdom */
import { mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import PaymentDialog from "../PaymentDialog.vue";

const balanceRequests = vi.hoisted(() => []);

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
	createResource: (options) => ({
		fetch: vi.fn((_params, callbacks) => {
			if (options.url === "pos_next.api.credit_sales.get_customer_balance") {
				balanceRequests.push({ params: options.makeParams(), ...callbacks });
			}
			return Promise.resolve();
		}),
		reload: vi.fn(), submit: vi.fn(),
	}),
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
	return wrapper.findAll('button').find((button) =>
		button.find('[data-testid="mobile-complete-payment"]').exists() || button.text().includes('Complete Payment'));
}

afterEach(() => {
	wrapper?.unmount();
	wrapper = null;
	settingsMock.useExactAmount = false;
	balanceRequests.length = 0;
});

describe("PaymentDialog split payments", () => {

	it('preserves the Raff mobile payment selector around the live result', async () => {
		await openDialog();
		const state = wrapper.vm.$.setupState;
		state.paymentMethods = [method('Cash')];
		state.lastSelectedMethod = state.paymentMethods[0];
		await nextTick();
		// pos-patch.js uses the first .lg:hidden for hints and partial-payment actions.
		const section = wrapper.element.querySelector('.lg\\:hidden');
		const result = wrapper.get('[data-testid="payment-live-result"]').element;
		expect(section.classList.contains('flex-col')).toBe(true);
		expect(result.parentElement).toBe(section);
		expect(section.querySelector('input[type="number"]')).not.toBeNull();
	});

	it.each(["success", "error"])("ignores stale balance %s after switching A to B with credit disabled", async (result) => {
		await openDialog({ customer: "A", company: "Store", allowCreditSale: true });
		const state = wrapper.vm.$.setupState;
		const first = balanceRequests.at(-1);
		expect(first.params.customer).toBe("A");
		first.onSuccess({ total_outstanding: 80, total_credit: 20, net_balance: 60 });
		expect(state.customerBalance.net_balance).toBe(60);

		// Reopen to start another A request, then change customer and disable credit together.
		await wrapper.setProps({ modelValue: false });
		await wrapper.setProps({ modelValue: true });
		const late = balanceRequests.at(-1);
		await wrapper.setProps({ customer: "B", allowCreditSale: false });
		expect(state.customerBalance).toEqual({ total_outstanding: 0, total_credit: 0, net_balance: 0 });
		expect(state.loadingCredit).toBe(false);
		if (result === "success") late.onSuccess({ net_balance: 999 });
		else late.onError(new Error("Late A response"));
		expect(state.customerBalance.net_balance).toBe(0);
		expect(state.loadingCredit).toBe(false);
	});

	it.each(["customer", "company"])("clears balance on hidden %s changes and guards overlapping responses", async (field) => {
		await openDialog({ customer: "A", company: "Store", allowCreditSale: true });
		const state = wrapper.vm.$.setupState;
		const old = balanceRequests.at(-1);
		await wrapper.setProps({ [field]: "B" });
		const current = balanceRequests.at(-1);
		old.onSuccess({ net_balance: 999 });
		expect(state.customerBalance.net_balance).toBe(0);
		expect(state.loadingCredit).toBe(true);
		current.onSuccess({ net_balance: 25 });
		old.onError(new Error("Stale failure"));
		expect(state.customerBalance.net_balance).toBe(25);
		await wrapper.setProps({ modelValue: false });
		await wrapper.setProps({ [field]: "C", allowCreditSale: false });
		expect(state.customerBalance.net_balance).toBe(0);
	});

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
		expect(wrapper.text()).not.toContain("Other payment");
	});

	it("updates remaining, covered, and cash change as split amounts are added", async () => {
		await openDialog();
		const state = wrapper.vm.$.setupState;
		state.paymentMethods = [method("Cash"), method("Card", "Bank")];
		state.lastSelectedMethod = state.paymentMethods[0];

		expect(submitButton().element.disabled).toBe(true);
		await enterMobileAmount(40);
		await nextTick();
		expect(wrapper.get('[data-testid="payment-live-result"]').text()).toContain("Remaining:");
		expect(wrapper.get('[data-testid="payment-live-result"]').text()).toContain("60.00");
		expect(submitButton().element.disabled).toBe(true);
		expect(wrapper.get('button[title="Clear all payments"]').classes()).toContain("min-h-11");

		state.lastSelectedMethod = state.paymentMethods[1];
		await enterMobileAmount(60);
		await nextTick();
		expect(wrapper.get('[data-testid="payment-live-result"]').text()).toBe("Amount covered");
		expect(submitButton().element.disabled).toBe(false);
		const completeButton = submitButton();
		await wrapper.setProps({ isSubmitting: true });
		expect(completeButton.element.disabled).toBe(true);
		await wrapper.setProps({ isSubmitting: false });

		state.clearAll();
		state.lastSelectedMethod = state.paymentMethods[0];
		await enterMobileAmount(105);
		await nextTick();
		expect(wrapper.get('[data-testid="payment-live-result"]').text()).toContain("Change:");
		expect(wrapper.get('[data-testid="payment-live-result"]').text()).toContain("5.00");
	});

	it("keeps partial completion visible and blocks non-cash overpayment for dues", async () => {
		await openDialog({ grandTotal: 350, allowPartialPayment: true, preventNonCashOverpayment: true });
		const state = wrapper.vm.$.setupState;
		state.paymentMethods = [method("Cash"), method("Card", "Bank")];
		state.lastSelectedMethod = state.paymentMethods[1];
		await state.addCustomPayment(state.paymentMethods[1], 500);
		await nextTick();
		expect(state.canComplete).toBe(false);
		expect(submitButton().element.disabled).toBe(true);

		state.clearAll();
		state.lastSelectedMethod = state.paymentMethods[0];
		await state.addCustomPayment(state.paymentMethods[0], 300);
		await nextTick();
		expect(state.canComplete).toBe(true);
		const partialButton = wrapper.get('[data-pos-part-payment-button]');
		expect(wrapper.findAll('[data-pos-part-payment-button]')).toHaveLength(1);
		await partialButton.trigger("click");
		expect(wrapper.emitted("payment-completed").at(-1)[0].paid_amount).toBe(300);
	});

	it.each(["new sale", "invoice management", "customer account dues"])("records the entered amount from %s and leaves the rest owed", async (entrance) => {
		await openDialog({ grandTotal: 1150, allowPartialPayment: true, preventNonCashOverpayment: true, titleSuffix: entrance });
		const state = wrapper.vm.$.setupState;
		state.paymentMethods = [method("Cash")];
		state.lastSelectedMethod = state.paymentMethods[0];
		await enterMobileAmount(700);
		await nextTick();

		expect(wrapper.get('[data-testid="payment-live-result"]').text()).toContain("Still owed by customer: $ 450.00");
		expect(wrapper.findAll('[data-pos-part-payment-button]')).toHaveLength(1);
		const fillRemaining = wrapper.findAll("button").find((button) => button.text().includes("Pay remaining"));
		expect(fillRemaining.classes()).toContain("bg-white");
		const partialButton = wrapper.get('[data-pos-part-payment-button]');
		await partialButton.trigger("click");
		await partialButton.trigger("click");
		expect(wrapper.emitted("payment-completed")).toHaveLength(1);
		const payload = wrapper.emitted("payment-completed").at(-1)[0];
		expect(payload.payments).toEqual([expect.objectContaining({ mode_of_payment: "Cash", amount: 700 })]);
		expect(payload.is_partial_payment).toBe(true);
		expect(payload.outstanding_amount).toBe(450);
	});

	// A shop also records part cash, part wallet this way: the second part
	// payment must work on the phone with a non-cash method too.
	it.each([["Wallet", "Bank"], ["Card", "Bank"], ["Cash", "Cash"]])("records a 700 second part payment by %s on the phone and leaves 450 owed", async (name, type) => {
		await openDialog({ grandTotal: 1150, allowPartialPayment: true, preventNonCashOverpayment: true });
		const state = wrapper.vm.$.setupState;
		state.paymentMethods = [method("Cash"), method(name, type)];
		state.lastSelectedMethod = state.paymentMethods.find((m) => m.mode_of_payment === name);
		await enterMobileAmount(700);

		expect(wrapper.get('[data-testid="payment-live-result"]').text()).toContain("Still owed by customer: $ 450.00");
		const partialButton = wrapper.get('[data-pos-part-payment-button]');
		expect(partialButton.element.disabled).toBe(false);
		expect(partialButton.text()).toContain("Record $ 700.00 only");
		await partialButton.trigger("click");
		const payload = wrapper.emitted("payment-completed").at(-1)[0];
		expect(payload.payments).toEqual([expect.objectContaining({ mode_of_payment: name, amount: 700 })]);
		expect(payload.paid_amount).toBe(700);
		expect(payload.is_partial_payment).toBe(true);
		expect(payload.outstanding_amount).toBe(450);
	});

	it("allows another partial-payment attempt after the parent reports failure", async () => {
		await openDialog({ grandTotal: 1150, allowPartialPayment: true, preventNonCashOverpayment: true });
		const state = wrapper.vm.$.setupState;
		state.paymentMethods = [method("Cash")];
		state.lastSelectedMethod = state.paymentMethods[0];
		await enterMobileAmount(700);
		const button = wrapper.get('[data-pos-part-payment-button]');

		await button.trigger("click");
		await wrapper.setProps({ isSubmitting: true });
		await wrapper.setProps({ isSubmitting: false });
		await button.trigger("click");

		expect(wrapper.emitted("payment-completed")).toHaveLength(2);
		expect(wrapper.emitted("payment-completed")[1][0].paid_amount).toBe(700);
	});

	it("emits the exact split amounts and methods for a partial payment", async () => {
		await openDialog({ grandTotal: 1150, allowPartialPayment: true, preventNonCashOverpayment: true });
		const state = wrapper.vm.$.setupState;
		state.paymentMethods = [method("Cash"), method("Card", "Bank")];
		await state.addCustomPayment(state.paymentMethods[0], 400);
		await state.addCustomPayment(state.paymentMethods[1], 300);
		await nextTick();
		state.completePayment();
		expect(wrapper.emitted("payment-completed").at(-1)[0].payments).toEqual([
			expect.objectContaining({ mode_of_payment: "Cash", amount: 400 }),
			expect.objectContaining({ mode_of_payment: "Card", amount: 300 }),
		]);
	});

	it("keeps cash overpayment as change instead of changing the invoice payment", async () => {
		await openDialog({ grandTotal: 1150, allowPartialPayment: true });
		const state = wrapper.vm.$.setupState;
		state.paymentMethods = [method("Cash")];
		await state.addCustomPayment(state.paymentMethods[0], 1200);
		await nextTick();
		await submitButton().trigger("click");
		const payload = wrapper.emitted("payment-completed").at(-1)[0];
		expect(payload.payments[0].amount).toBe(1200);
		expect(payload.change_amount).toBe(50);
		expect(payload.paid_amount - payload.change_amount).toBe(1150);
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


describe("due wallet and split change", () => {
	it.each([
		['Vodafone Cash', 'Bank', true], ['Vodafone Cash', 'Bank', false],
		['Vodafone Cash', 'Cash', false], ['InstaPay', 'Bank', true], ['Card', 'Bank', false],
	])("blocks 500 %s on 350 debt and displays no change", async (name, type, wallet) => {
		await openDialog({ grandTotal: 350, allowPartialPayment: true, preventNonCashOverpayment: true });
		const state = wrapper.vm.$.setupState;
		state.paymentMethods = [{ ...method(name, type), is_wallet_payment: wallet }];
		state.paymentEntries = [{ ...state.paymentMethods[0], amount: 500 }];
		await nextTick();
		expect(state.changeAmount).toBe(0);
		expect(state.canComplete).toBe(false);
		expect(submitButton().element.disabled).toBe(true);
		expect(wrapper.text()).toContain('Non-cash payment cannot exceed the outstanding balance');
		state.completePayment();
		expect(wrapper.emitted('payment-completed')).toBeUndefined();
	});
	it.each([[200, 200, true, 50], [400, 0, false, 0]])("validates Card %i plus Cash %i", async (card, cash, valid, change) => {
		await openDialog({ grandTotal: 350, allowPartialPayment: true, preventNonCashOverpayment: true });
		const state = wrapper.vm.$.setupState;
		state.paymentMethods = [method('Card', 'Bank'), method('Cash')];
		state.paymentEntries = [{ ...state.paymentMethods[0], amount: card }, { ...state.paymentMethods[1], amount: cash }];
		await nextTick();
		expect(state.canComplete).toBe(valid);
		expect(state.changeAmount).toBe(change);
		state.completePayment();
		// The dues owner closes only after accepting the server response.
		expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).not.toBe(false);
		expect(!!wrapper.emitted('payment-completed')).toBe(valid);
	});
});
