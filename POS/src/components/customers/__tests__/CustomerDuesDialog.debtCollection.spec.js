/** @vitest-environment jsdom */
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { defineComponent } from "vue";

vi.mock("@/components/sale/PaymentDialog.vue", () => ({
	default: { name: "PaymentDialog", props: ["modelValue", "debtCollection"], template: "<div />" },
}));
vi.mock("@/components/sale/ReturnInvoiceDialog.vue", () => ({ default: defineComponent({ template: "<div />" }) }));
vi.mock("frappe-ui", () => ({ call: vi.fn(), LoadingIndicator: defineComponent({ template: "<div />" }) }));
vi.mock("@/composables/useDialogSubmit", () => ({ useDialogSubmit: vi.fn() }));
vi.mock("@/composables/useToast", () => ({ useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn(), showInfo: vi.fn() }) }));
vi.mock("@/composables/useShift", () => ({ useShift: () => ({ currentShift: null }) }));
vi.mock("@/composables/useWhatsAppStatement", () => ({
	useWhatsAppStatement: () => ({ sharingCustomer: false, downloadingCustomer: false, copyingCustomer: false, shareStatement: vi.fn(), downloadStatement: vi.fn(), copyStatement: vi.fn() }),
}));

import CustomerDuesDialog from "../CustomerDuesDialog.vue";

describe("customer dues payment dialogs", () => {
	it("marks lump sum and single invoice payments as debt collection", () => {
		const wrapper = mount(CustomerDuesDialog, { props: { modelValue: false } });
		const dialogs = wrapper.findAllComponents({ name: "PaymentDialog" });
		expect(dialogs).toHaveLength(2);
		expect(dialogs.every((dialog) => dialog.props("debtCollection") === true)).toBe(true);
	});
});
