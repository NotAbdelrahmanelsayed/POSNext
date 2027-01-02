/**
 * @vitest-environment jsdom
 */
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const showError = vi.fn();
const resources = {};

vi.mock("frappe-ui", () => ({
	Button: {
		name: "Button",
		props: ["loading", "disabled"],
		emits: ["click"],
		template: `<button type="button" :disabled="disabled" @click="$emit('click')"><slot /></button>`,
	},
	FeatherIcon: { name: "FeatherIcon", template: "<i />" },
	Dialog: {
		name: "Dialog",
		props: ["modelValue", "options"],
		template: `<div v-if="modelValue"><slot name="body-content" /><slot name="actions" /></div>`,
	},
	createResource: (opts) => {
		// Each call waits until the test answers it
		const calls = [];
		const request = vi.fn(
			(params) =>
				new Promise((resolve, reject) => calls.push({ params, resolve, reject }))
		);
		calls.onSuccess = opts.onSuccess;
		resources[opts.url] = calls;
		return { loading: false, data: null, submit: request, reload: request, fetch: request };
	},
}));

vi.mock("@/composables/useAuthorization", () => ({
	useAuthorization: () => ({ requireAuthorization: vi.fn() }),
}));
vi.mock("@/composables/useFormatters", () => ({
	useFormatters: () => ({ formatTime: (time) => time }),
}));
vi.mock("@/composables/useOfflineStatus", async () => {
	const { ref } = await import("vue");
	return { useOfflineStatus: () => ({ isOffline: ref(false) }) };
});
vi.mock("@/composables/useToast", () => ({
	useToast: () => ({ showSuccess: vi.fn(), showError, showWarning: vi.fn() }),
}));
vi.mock("@/utils/printInvoice", () => ({ printInvoiceByName: vi.fn() }));

import ReturnInvoiceDialog from "../ReturnInvoiceDialog.vue";

const t = (s, args) => (args ? s.replace(/\{(\d+)\}/g, (_, i) => args[i]) : s);
const arabic = {
	"Open a shift first": "افتح وردية أولًا",
	"Add a refund method": "أضف طريقة استرداد",
	"Refund does not match the invoice total": "المبلغ المسترد لا يطابق إجمالي الفاتورة",
};
const translate = (s, args) => arabic[s] || t(s, args);
globalThis.__ = translate;

const LIST_URL = "pos_next.api.invoices.get_returnable_invoices";
const SEARCH_URL = "pos_next.api.invoices.search_invoice_by_number";
const VALIDITY_URL = "pos_next.api.invoices.check_invoice_return_validity";

const sales = (from, to, customer = "Customer") =>
	Array.from({ length: to - from + 1 }, (_, i) => ({
		name: `T-${from + i}`,
		customer_name: `${customer} ${from + i}`,
		posting_date: "2026-01-10",
		grand_total: 10,
		status: "Paid",
	}));
const page = (invoices, has_more, next_cursor) => ({ invoices, has_more, next_cursor });

describe("ReturnInvoiceDialog paging", () => {
	let wrapper;

	const button = () => wrapper.find('[data-testid="load-older-invoices"]');
	const customers = () =>
		wrapper.findAll('[role="button"] p.truncate').map((row) => row.text().trim());
	const call = (url, index) => resources[url][index];
	const answer = async (url, index, data) => {
		call(url, index).resolve(data);
		await flushPromises();
	};
	const type = async (term) => {
		await wrapper.find('input[type="text"]').setValue(term);
	};
	const search = async (term) => {
		await type(term);
		vi.advanceTimersByTime(300);
		await flushPromises();
	};

	beforeEach(async () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		showError.mockReset();
		wrapper = mount(ReturnInvoiceDialog, {
			props: { modelValue: false, posProfile: "Till", posOpeningShift: "Shift" },
			global: { mocks: { __: translate } },
		});
		await wrapper.setProps({ modelValue: true });
	});

	afterEach(() => {
		wrapper.unmount();
		vi.useRealTimers();
	});

	it("shows the loaded sales first, then adds the next page without repeats", async () => {
		expect(call(LIST_URL, 0).params).toEqual({ cursor: "", limit: 50, pos_profile: "Till" });
		await answer(LIST_URL, 0, page(sales(1, 8), true, "after-11"));
		expect(customers()).toHaveLength(5);

		await button().trigger("click");
		expect(customers()).toHaveLength(8);
		expect(resources[LIST_URL]).toHaveLength(1);

		await button().trigger("click");
		expect(call(LIST_URL, 1).params.cursor).toBe("after-11");
		expect(customers()).toHaveLength(8); // rows stay while the next page loads
		expect(wrapper.findComponent('[data-testid="load-older-invoices"]').props("loading")).toBe(
			true
		);
		await button().trigger("click");
		expect(resources[LIST_URL]).toHaveLength(2); // a second press does not ask again

		await answer(LIST_URL, 1, page(sales(8, 10), false, null)); // T-8 was already shown
		expect(customers()).toEqual(sales(1, 10).map((row) => row.customer_name));
		expect(button().exists()).toBe(false);
	});

	it("has no button when every sale is already shown", async () => {
		await answer(LIST_URL, 0, page(sales(1, 3), false, null));
		expect(customers()).toHaveLength(3);
		expect(button().exists()).toBe(false);
	});

	it("shows partly returned sales in the initial list and among older sales", async () => {
		const partlyReturned = {
			...sales(1, 1)[0],
			status: "Credit Note Issued",
			total_original_qty: 4,
			total_returned_qty: 1,
		};
		await answer(LIST_URL, 0, page([partlyReturned, ...sales(2, 7)], false, null));
		expect(customers()).toContain("Customer 1");
		await button().trigger("click");
		expect(customers()).toEqual(sales(1, 7).map((row) => row.customer_name));
	});

	it("goes on when a page is empty but older invoices exist", async () => {
		await answer(LIST_URL, 0, page([], true, "after-1000"));
		expect(call(LIST_URL, 1).params.cursor).toBe("after-1000");
		await answer(LIST_URL, 1, page(sales(1, 2), false, null));
		expect(customers()).toHaveLength(2);
	});

	it("accepts a server that answers a plain list", async () => {
		await answer(LIST_URL, 0, sales(1, 7));
		await button().trigger("click");
		expect(customers()).toHaveLength(7);
		expect(button().exists()).toBe(false);
	});

	it("keeps the rows and the button when the next page fails", async () => {
		await answer(LIST_URL, 0, page(sales(1, 2), true, "after-2"));
		await button().trigger("click");
		call(LIST_URL, 1).reject(new Error("network"));
		await flushPromises();

		expect(showError).toHaveBeenCalled();
		expect(customers()).toHaveLength(2);
		await button().trigger("click");
		expect(call(LIST_URL, 2).params.cursor).toBe("after-2");
	});

	it("searches the server and pages through the matches", async () => {
		await answer(LIST_URL, 0, page(sales(1, 2), true, "after-2"));
		await search("blue phone");
		expect(call(SEARCH_URL, 0).params).toEqual({
			cursor: "",
			limit: 20,
			search_term: "blue phone",
			pos_profile: "Till",
		});

		await answer(SEARCH_URL, 0, page(sales(30, 31), true, "after-5"));
		await button().trigger("click");
		expect(call(SEARCH_URL, 1).params).toMatchObject({
			cursor: "after-5",
			search_term: "blue phone",
		});
		await answer(SEARCH_URL, 1, page(sales(31, 32), false, null));

		expect(customers()).toEqual(sales(30, 32).map((row) => row.customer_name));
		expect(button().exists()).toBe(false);
		expect(resources[LIST_URL]).toHaveLength(1);
	});

	it("starts again from the first page when the search changes", async () => {
		await answer(LIST_URL, 0, page(sales(1, 2), false, null));
		await search("blue phone");
		await answer(SEARCH_URL, 0, page(sales(30, 31), true, "after-5"));

		await search("red phone");
		expect(customers()).toEqual([]);
		expect(call(SEARCH_URL, 1).params).toMatchObject({ cursor: "", search_term: "red phone" });
	});

	it("ignores a late answer from an earlier search", async () => {
		await answer(LIST_URL, 0, page(sales(1, 2), false, null));
		await search("blue phone");
		await search("red phone");

		await answer(SEARCH_URL, 1, page(sales(40, 40), false, null));
		await answer(SEARCH_URL, 0, page(sales(30, 31), true, "after-5"));

		expect(customers()).toEqual(["Customer 40"]);
		expect(button().exists()).toBe(false);
	});

	it("searches a scanned barcode at once on Enter, without treating it as an invoice number", async () => {
		await answer(LIST_URL, 0, page(sales(1, 2), false, null));
		await type("6221234567890");
		await wrapper.find('input[type="text"]').trigger("keydown", { key: "Enter" });

		expect(call(SEARCH_URL, 0).params.search_term).toBe("6221234567890");
		expect(resources[VALIDITY_URL]).toHaveLength(0);
		vi.advanceTimersByTime(300);
		expect(resources[SEARCH_URL]).toHaveLength(1);
	});

	it("shows the name matches of a two-character search on Enter", async () => {
		await answer(LIST_URL, 0, page(sales(1, 2), false, null));
		await type("ab");
		await wrapper.find('input[type="text"]').trigger("keydown", { key: "Enter" });

		expect(call(SEARCH_URL, 0).params.search_term).toBe("ab");
		await answer(SEARCH_URL, 0, page(sales(30, 31), false, null));
		expect(customers()).toEqual(["Customer 30", "Customer 31"]);
		expect(resources[VALIDITY_URL]).toHaveLength(0);
	});
});

describe("ReturnInvoiceDialog items", () => {
	const PREPARE_URL = "pos_next.api.invoices.prepare_return_invoice";
	const PROFILE_URL = "frappe.client.get";
	let wrapper;

	/** Open the return form of a sale of 4 at 90, one of them already returned. */
	const open = async (row = {}) => {
		await wrapper.find('[role="button"]').trigger("click");
		resources[PREPARE_URL].onSuccess({
			return_against: "T-1",
			items: [
				{
					item_code: "CODE-1",
					item_name: "Blue phone",
					sales_invoice_item: "row-1",
					original_qty: 4,
					already_returned: 1,
					remaining_qty: 3,
					rate: 90,
					rate_with_tax: 90,
					...row,
				},
			],
			_original_invoice: {
				grand_total: 360,
				paid_amount: 360,
				outstanding_amount: 0,
				payments: [{ mode_of_payment: "Cash", amount: 360 }],
			},
		});
		await flushPromises();
	};
	const quantity = () => wrapper.find('input[type="number"]');
	const refund = () => wrapper.find('input[inputmode="decimal"]').element.value;

	beforeEach(async () => {
		wrapper = mount(ReturnInvoiceDialog, {
			props: { modelValue: false, posProfile: "Till", posOpeningShift: "Shift" },
			global: { mocks: { __: translate } },
		});
		await wrapper.setProps({ modelValue: true });
		resources[LIST_URL][0].resolve(page(sales(1, 1), false, null));
		await flushPromises();
	});

	afterEach(() => wrapper.unmount());

	it("offers and refunds what is left, not the original payment", async () => {
		await open();
		// At most what is left (3); a return starts at one unit.
		expect(quantity().attributes("max")).toBe("3");
		expect(quantity().element.value).toBe("1");
		expect(refund()).toBe("90");
		expect(wrapper.findAll("button").find((button) => button.text() === "Create Return").element.disabled).toBe(false);

		// The payment methods can arrive after the invoice and fill the rows again
		resources[PROFILE_URL].onSuccess({ payments: [{ mode_of_payment: "Cash" }] });
		await flushPromises();
		expect(refund()).toBe("90");
	});

	it("names the missing open shift beside the disabled return button in Arabic", async () => {
		await wrapper.setProps({ posOpeningShift: null });
		await open();
		await wrapper.setProps({
			modelValue: true,
			posOpeningShift: null,
		});
		const createButton = wrapper.findAll("button").find((button) => button.text() === "Create Return");

		expect(createButton.element.disabled).toBe(true);
		expect(wrapper.get('[role="status"]').text()).toBe("افتح وردية أولًا");
	});

	it("shows the serial numbers not returned yet, left to right", async () => {
		await open({ serial_no: "350136201757869\n35999d3d0902X" });
		const shown = wrapper
			.findAll('span[dir="ltr"]')
			.filter((span) => span.text() === "350136201757869, 35999d3d0902X");
		expect(shown).toHaveLength(2); // the phone and the desktop layout
	});

	it("offers a last part smaller than one", async () => {
		await open({ original_qty: 1.5, remaining_qty: 0.5 });
		expect(quantity().element.value).toBe("0.5");
		expect(refund()).toBe("45");
	});
});
