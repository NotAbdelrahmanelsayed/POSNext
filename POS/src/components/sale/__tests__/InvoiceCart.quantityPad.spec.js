// @vitest-environment jsdom
import { createTestingPinia } from "@pinia/testing";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

const translate = vi.hoisted(() => {
	globalThis.__ = (key) => key;
	return globalThis.__;
});

import InvoiceCart from "../InvoiceCart.vue";

vi.mock("frappe-ui", () => ({
	FeatherIcon: { template: "<span />" },
	createResource: () => ({
		fetch: vi.fn().mockResolvedValue([]),
		submit: vi.fn().mockResolvedValue({}),
		loading: false,
		data: null,
	}),
}));
vi.mock("@/utils/offline", () => ({ isOffline: () => false }));
vi.mock("@/utils/offline/workerClient", () => ({
	offlineWorker: { getCustomers: vi.fn().mockResolvedValue([]) },
}));

const metreLine = {
	_cart_line_id: "line-metre",
	item_code: "FABRIC-1",
	item_name: "قماش",
	quantity: 2,
	rate: 100,
	amount: 200,
	uom: "Meter",
	stock_uom: "Meter",
	item_uoms: [{ uom: "Nos", conversion_factor: 1 }],
	uom_whole_map: { Meter: 0, Nos: 1 },
};

function mountCart(props = {}) {
	return mount(InvoiceCart, {
		props: {
			items: [metreLine],
			company: "Raff Store",
			currency: "EGP",
			profileCustomer: "عميل نقدي",
			isPhoneLayout: true,
			subtotal: 200,
			...props,
		},
		global: {
			plugins: [createTestingPinia({ createSpy: vi.fn })],
			mocks: { __: translate },
			stubs: { EditItemDialog: true },
		},
	});
}

describe("InvoiceCart quantity pad fractions", () => {
	let wrapper;

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
	});

	it("sells half a metre at half the price", async () => {
		wrapper = mountCart();
		await flushPromises();
		wrapper.vm.$.setupState.openQuantityPad(metreLine);
		await wrapper.vm.$nextTick();

		const fractions = wrapper.get('[data-testid="number-pad-fractions"]');
		expect(fractions.findAll("button")).toHaveLength(3);
		await fractions.get('[data-fraction="0.5"]').trigger("click");
		expect(wrapper.get('[data-testid="number-pad-value"]').text()).toBe("0.5");

		await wrapper.get('[data-key="done"]').trigger("click");
		expect(wrapper.emitted("update-quantity").at(-1)).toEqual([
			"FABRIC-1",
			0.5,
			"Meter",
			"line-metre",
		]);

		await wrapper.setProps({ items: [{ ...metreLine, quantity: 0.5, amount: 50 }], subtotal: 50 });
		const totals = wrapper.text();
		expect(totals).toContain("0.5");
		expect(totals).toContain("50.00");
	});

	it("offers the phone keyboard and hides the pad digits", async () => {
		wrapper = mountCart();
		await flushPromises();
		wrapper.vm.$.setupState.openQuantityPad(metreLine);
		await wrapper.vm.$nextTick();

		const toggle = wrapper.get('[data-testid="number-pad-keyboard"]');
		expect(toggle.attributes("aria-label")).toBe("فتح لوحة المفاتيح");
		const input = wrapper.get('[data-testid="quantity-pad-input"]');
		expect(input.attributes("readonly")).toBeDefined();
		await toggle.trigger("click");
		expect(wrapper.find('[data-key="5"]').exists()).toBe(false);
		expect(wrapper.get('[data-testid="quantity-pad-input"]').attributes("readonly")).toBeUndefined();
		expect(wrapper.vm.$.setupState.quantityPadNative).toBe(true);
		expect(input.attributes("inputmode")).toBe("decimal");
	});

	it("hides the fraction keys when the line's unit is sold by whole number", async () => {
		wrapper = mountCart({
			items: [{ ...metreLine, uom: "Nos", amount: 100, uom_whole_map: { Meter: 0, Nos: 1 } }],
		});
		await flushPromises();
		wrapper.vm.$.setupState.openQuantityPad({ ...metreLine, uom: "Nos" });
		await wrapper.vm.$nextTick();

		expect(wrapper.find('[data-testid="number-pad-fractions"]').exists()).toBe(false);
		expect(wrapper.find('[data-key="."]').exists()).toBe(false);
	});
});
