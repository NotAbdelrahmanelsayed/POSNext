/** @vitest-environment jsdom */
import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent } from "vue";

const { callMock, showErrorMock } = vi.hoisted(() => ({
	callMock: vi.fn(),
	showErrorMock: vi.fn(),
}));

vi.mock("@/components/sale/PaymentDialog.vue", () => ({
	default: { name: "PaymentDialog", props: ["modelValue", "debtCollection"], emits: ["payment-completed"], template: "<div />" },
}));
vi.mock("@/components/sale/ReturnInvoiceDialog.vue", () => ({ default: defineComponent({ template: "<div />" }) }));
vi.mock("frappe-ui", () => ({ call: callMock, LoadingIndicator: defineComponent({ template: "<div />" }) }));
vi.mock("@/composables/useDialogSubmit", () => ({ useDialogSubmit: vi.fn() }));
vi.mock("@/composables/useToast", () => ({ useToast: () => ({ showSuccess: vi.fn(), showError: showErrorMock, showInfo: vi.fn() }) }));
vi.mock("@/composables/useShift", async () => {
	const { ref } = await import("vue");
	return { useShift: () => ({ currentShift: ref(null) }) };
});
vi.mock("@/composables/useWhatsAppStatement", async () => {
	const { ref } = await import("vue");
	return {
		useWhatsAppStatement: () => ({
			sharingCustomer: ref(null),
			downloadingCustomer: ref(null),
			copyingCustomer: ref(null),
			shareStatement: vi.fn(),
			downloadStatement: vi.fn(),
			copyStatement: vi.fn(),
		}),
	};
});

import CustomerDuesDialog from "../CustomerDuesDialog.vue";

describe("customer dues payment dialogs", () => {
	beforeEach(() => {
		callMock.mockReset();
		showErrorMock.mockReset();
	});

	it("marks lump sum and single invoice payments as debt collection", () => {
		const wrapper = mount(CustomerDuesDialog, { props: { modelValue: false } });
		const dialogs = wrapper.findAllComponents({ name: "PaymentDialog" });
		expect(dialogs).toHaveLength(2);
		expect(dialogs.every((dialog) => dialog.props("debtCollection") === true)).toBe(true);
	});

	it("reloads the statement and shows an error when pay_customer_due rejects", async () => {
		callMock.mockImplementation((method) => {
			if (method === "pos_next.api.customer_dues.pay_customer_due") {
				return Promise.reject(new Error("Network error"));
			}
			return Promise.resolve({ summary: { total_due: 500 }, due_invoices: [], settled_invoices: [] });
		});
		const wrapper = mount(CustomerDuesDialog, { props: { modelValue: false, customer: "CUST-1" } });
		const lumpDialog = wrapper.findAllComponents({ name: "PaymentDialog" })[0];
		lumpDialog.vm.$emit("payment-completed", { payments: [{ mode_of_payment: "Cash", amount: 500 }] });
		await flushPromises();
		expect(showErrorMock).toHaveBeenCalledWith("Network error");
		expect(callMock).toHaveBeenCalledWith(
			"pos_next.api.customer_dues.get_customer_due_statement",
			expect.objectContaining({ customer: "CUST-1" }),
		);
	});

	it("shows the payment error last when both pay_customer_due and statement reload reject", async () => {
		callMock.mockImplementation((method) => {
			if (method === "pos_next.api.customer_dues.pay_customer_due") {
				return Promise.reject(new Error("Payment rejected: shift closed"));
			}
			return Promise.reject(new Error("Statement reload failed"));
		});
		const wrapper = mount(CustomerDuesDialog, { props: { modelValue: false, customer: "CUST-1" } });
		const lumpDialog = wrapper.findAllComponents({ name: "PaymentDialog" })[0];
		lumpDialog.vm.$emit("payment-completed", { payments: [{ mode_of_payment: "Cash", amount: 500 }] });
		await flushPromises();
		expect(showErrorMock).toHaveBeenLastCalledWith("Payment rejected: shift closed");
	});
});
