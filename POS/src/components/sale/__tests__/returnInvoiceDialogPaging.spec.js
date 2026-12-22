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
		props: ["loading"],
		emits: ["click"],
		template: `<button type="button" @click="$emit('click')"><slot /></button>`,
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
globalThis.__ = t;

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
const page = (invoices, has_more, next_start) => ({ invoices, has_more, next_start });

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
			global: { mocks: { __: t } },
		});
		await wrapper.setProps({ modelValue: true });
	});

	afterEach(() => {
		wrapper.unmount();
		vi.useRealTimers();
	});

	it("shows the loaded sales first, then adds the next page without repeats", async () => {
		expect(call(LIST_URL, 0).params).toEqual({ start: 0, limit: 50, pos_profile: "Till" });
		await answer(LIST_URL, 0, page(sales(1, 8), true, 11));
		expect(customers()).toHaveLength(5);

		await button().trigger("click");
		expect(customers()).toHaveLength(8);
		expect(resources[LIST_URL]).toHaveLength(1);

		await button().trigger("click");
		expect(call(LIST_URL, 1).params.start).toBe(11);
		expect(customers()).toHaveLength(8); // rows stay while the next page loads
		expect(wrapper.findComponent('[data-testid="load-older-invoices"]').props("loading")).toBe(
			true
		);
		await button().trigger("click");
		expect(resources[LIST_URL]).toHaveLength(2); // a second press does not ask again

		await answer(LIST_URL, 1, page(sales(8, 10), false, 14)); // T-8 was already shown
		expect(customers()).toEqual(sales(1, 10).map((row) => row.customer_name));
		expect(button().exists()).toBe(false);
	});

	it("has no button when every sale is already shown", async () => {
		await answer(LIST_URL, 0, page(sales(1, 3), false, 3));
		expect(customers()).toHaveLength(3);
		expect(button().exists()).toBe(false);
	});

	it("goes on when a page is empty but older invoices exist", async () => {
		await answer(LIST_URL, 0, page([], true, 1000));
		expect(call(LIST_URL, 1).params.start).toBe(1000);
		await answer(LIST_URL, 1, page(sales(1, 2), false, 1002));
		expect(customers()).toHaveLength(2);
	});

	it("accepts a server that answers a plain list", async () => {
		await answer(LIST_URL, 0, sales(1, 7));
		await button().trigger("click");
		expect(customers()).toHaveLength(7);
		expect(button().exists()).toBe(false);
	});

	it("keeps the rows and the button when the next page fails", async () => {
		await answer(LIST_URL, 0, page(sales(1, 2), true, 2));
		await button().trigger("click");
		call(LIST_URL, 1).reject(new Error("network"));
		await flushPromises();

		expect(showError).toHaveBeenCalled();
		expect(customers()).toHaveLength(2);
		await button().trigger("click");
		expect(call(LIST_URL, 2).params.start).toBe(2);
	});

	it("searches the server and pages through the matches", async () => {
		await answer(LIST_URL, 0, page(sales(1, 2), true, 2));
		await search("blue phone");
		expect(call(SEARCH_URL, 0).params).toEqual({
			start: 0,
			limit: 20,
			search_term: "blue phone",
			pos_profile: "Till",
		});

		await answer(SEARCH_URL, 0, page(sales(30, 31), true, 5));
		await button().trigger("click");
		expect(call(SEARCH_URL, 1).params).toMatchObject({ start: 5, search_term: "blue phone" });
		await answer(SEARCH_URL, 1, page(sales(31, 32), false, 9));

		expect(customers()).toEqual(sales(30, 32).map((row) => row.customer_name));
		expect(button().exists()).toBe(false);
		expect(resources[LIST_URL]).toHaveLength(1);
	});

	it("starts again from the first page when the search changes", async () => {
		await answer(LIST_URL, 0, page(sales(1, 2), false, 2));
		await search("blue phone");
		await answer(SEARCH_URL, 0, page(sales(30, 31), true, 5));

		await search("red phone");
		expect(customers()).toEqual([]);
		expect(call(SEARCH_URL, 1).params).toMatchObject({ start: 0, search_term: "red phone" });
	});

	it("ignores a late answer from an earlier search", async () => {
		await answer(LIST_URL, 0, page(sales(1, 2), false, 2));
		await search("blue phone");
		await search("red phone");

		await answer(SEARCH_URL, 1, page(sales(40, 40), false, 1));
		await answer(SEARCH_URL, 0, page(sales(30, 31), true, 5));

		expect(customers()).toEqual(["Customer 40"]);
		expect(button().exists()).toBe(false);
	});

	it("searches a scanned barcode at once on Enter, without treating it as an invoice number", async () => {
		await answer(LIST_URL, 0, page(sales(1, 2), false, 2));
		await type("6221234567890");
		await wrapper.find('input[type="text"]').trigger("keydown", { key: "Enter" });

		expect(call(SEARCH_URL, 0).params.search_term).toBe("6221234567890");
		expect(resources[VALIDITY_URL]).toHaveLength(0);
		vi.advanceTimersByTime(300);
		expect(resources[SEARCH_URL]).toHaveLength(1);
	});
});
