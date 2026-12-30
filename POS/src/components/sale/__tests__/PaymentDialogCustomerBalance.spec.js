// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";

const balanceFetch = vi.fn();
globalThis.__ = (value) => value;

vi.mock("frappe-ui", () => ({
	Dialog: { template: "<div><slot name='body-content' /></div>" },
	FeatherIcon: { template: "<span />" },
	call: vi.fn(),
	createResource: (options) => ({
		fetch: () => options.url.endsWith("get_customer_balance") ? balanceFetch() : Promise.resolve([]),
		reload: vi.fn(),
		submit: vi.fn(),
	}),
}));
vi.mock("@/stores/posSettings", () => ({ usePOSSettingsStore: () => ({}) }));
vi.mock("@/utils/offline/workerClient", () => ({ offlineWorker: {} }));
vi.mock("@/utils/logger", () => ({ logger: { create: () => ({ debug: vi.fn(), error: vi.fn(), warn: vi.fn() }) } }));
vi.mock("@/composables/useToast", () => ({ useToast: () => ({ showWarning: vi.fn(), showInfo: vi.fn(), showSuccess: vi.fn(), showError: vi.fn() }) }));
vi.mock("@/composables/useLongPress", () => ({ useLongPress: () => ({ onPointerDown: vi.fn(), onPointerUp: vi.fn(), onPointerCancel: vi.fn() }) }));
vi.mock("@/composables/usePaymentNumpad", () => ({ usePaymentNumpad: () => ({ numpadDisplay: "", numpadValue: { value: 0 }, numpadInput: vi.fn(), numpadBackspace: vi.fn(), numpadClear: vi.fn(), setNumpadValue: vi.fn() }) }));
vi.mock("@/composables/useResponsivePayment", () => ({ useResponsivePayment: () => ({ dynamicDialogSize: "md", isMobileView: true, dialogContentMaxHeight: "auto", dynamicLeftColumnHeight: "auto", isCompactMode: false, isSmallMobile: false, dynamicGap: "gap-2", dynamicTextSize: "text-sm", dynamicButtonHeight: "h-11", mobileButtonSize: "h-11", dynamicNumpadSize: "" }) }));
vi.mock("@/composables/useQuickAmounts", () => ({ useQuickAmounts: () => ({ quickAmounts: [] }) }));

import PaymentDialog from "../PaymentDialog.vue";

describe("PaymentDialog customer balance", () => {
	beforeEach(() => {
		balanceFetch.mockReset();
		balanceFetch.mockResolvedValue({ total_outstanding: 125, total_credit: 0, net_balance: 125, currency: "EUR" });
	});

	it("clears the previous customer's balance when switching customers while disabling credit", async () => {
		const wrapper = mount(PaymentDialog, {
			props: { modelValue: true, customer: { name: "Customer A" }, company: "Company", currency: "USD", allowCreditSale: true },
			global: { mocks: { __: (value) => value }, stubs: { Button: true, Input: true, Select: true } },
		});
		await flushPromises();
		expect(wrapper.text()).toContain("€ 125.00");

		await wrapper.setProps({ customer: { name: "Customer B" }, allowCreditSale: false });
		await flushPromises();
		expect(wrapper.text()).not.toContain("€ 125.00");
		expect(balanceFetch).toHaveBeenCalledTimes(1);
	});
});
