/** @vitest-environment jsdom */
import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { callMock, showErrorMock } = vi.hoisted(() => {
	globalThis.__ = (text, args) => text.replace(/{(\d+)}/g, (_, i) => args?.[i] ?? `{${i}}`);
	return {
		callMock: vi.fn(),
		showErrorMock: vi.fn(),
	};
});

vi.mock("@/components/sale/PaymentDialog.vue", () => ({
	default: { name: "PaymentDialog", props: ["modelValue", "debtCollection"], emits: ["payment-completed"], template: "<div />" },
}));
vi.mock("frappe-ui", async () => {
	const { defineComponent } = await import("vue");
	return { call: callMock, Button: defineComponent({ template: "<button><slot /></button>" }) };
});
vi.mock("@/stores/posSettings", () => ({ usePOSSettingsStore: () => ({ allowPartialPayment: true, settings: {} }) }));
vi.mock("@/composables/useToast", () => ({ useToast: () => ({ showSuccess: vi.fn(), showError: showErrorMock }) }));
vi.mock("@/composables/useFormatters", () => ({ useFormatters: () => ({ formatDate: (v) => v, formatTime: (v) => v }) }));
vi.mock("@/composables/useShift", async () => {
	const { ref } = await import("vue");
	return { useShift: () => ({ currentShift: ref(null) }) };
});

import PartialPayments from "../PartialPayments.vue";

describe("partial payments debt collection", () => {
	beforeEach(() => {
		callMock.mockReset();
		showErrorMock.mockReset();
	});

	it("shows the payment error last when both add_payment_to_partial_invoice and reloads reject", async () => {
		callMock.mockImplementation((method) => {
			if (method === "pos_next.api.partial_payments.add_payment_to_partial_invoice") {
				return Promise.reject(new Error("Payment rejected: shift closed"));
			}
			return Promise.reject(new Error("Reload failed"));
		});
		const wrapper = mount(PartialPayments, {
			props: { modelValue: false, posProfile: "POS-1" },
			global: { mocks: { __: globalThis.__ } },
		});
		wrapper.vm.$.setupState.selectInvoice({ name: "SINV-1", outstanding_amount: 500 });
		const dialog = wrapper.findComponent({ name: "PaymentDialog" });
		dialog.vm.$emit("payment-completed", { payments: [{ mode_of_payment: "Cash", amount: 500 }] });
		await flushPromises();
		expect(showErrorMock).toHaveBeenLastCalledWith("Payment rejected: shift closed");
	});
});
