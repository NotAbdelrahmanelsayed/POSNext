import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";

const resource = vi.hoisted(() => ({ options: null }));
vi.mock("frappe-ui", () => ({
	Button: { template: "<button><slot /></button>" },
	Input: { template: "<input />" },
	Dialog: { template: '<div><slot name="body-content" /></div>' },
	createResource: (options) => {
		resource.options = options;
		return { loading: false, reload: vi.fn() };
	},
}));
vi.mock("@/composables/useToast", () => ({ useToast: () => ({}) }));
vi.mock("@/composables/useFormatters", () => ({
	useFormatters: () => ({ formatDate: (value) => value, formatTime: (value) => value }),
}));
vi.mock("@/utils/invoiceImage", () => ({ copyInvoiceImage: vi.fn() }));
vi.mock("../ReturnInvoiceDialog.vue", () => ({ default: { template: "<div />" } }));

import InvoiceHistoryDialog from "../InvoiceHistoryDialog.vue";

globalThis.__ = (text) => text;

describe("invoice history printing", () => {
	it.each([0, 1])("uses the post-sale receipt lookup for is_return=%s", async (is_return) => {
		const wrapper = mount(InvoiceHistoryDialog, {
			props: { modelValue: true, posProfile: "Till" },
			global: { mocks: { __: (text) => text } },
		});
		// History rows include item previews, but omit the invoice's profile/receipt settings.
		resource.options.onSuccess([{
			name: "SINV-1", is_return, status: "Paid", docstatus: 1,
			items: [{ item_code: "ITEM", qty: 1 }], payments: [],
		}]);
		await wrapper.vm.$nextTick();
		await wrapper.get('button[title="Print"]').trigger("click");
		expect(wrapper.emitted("print-invoice")).toEqual([[{ name: "SINV-1" }]]);
		wrapper.unmount();
	});
});
