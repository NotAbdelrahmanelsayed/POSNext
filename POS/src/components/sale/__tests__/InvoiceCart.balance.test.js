// @vitest-environment jsdom
import { createTestingPinia } from "@pinia/testing";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

const AR_DICT = vi.hoisted(() => {
	const dict = {
		Due: "عليه",
		Credit: "له",
	};
	globalThis.__ = (key) => dict[key] || key;
	return dict;
});

import InvoiceCart from "../InvoiceCart.vue";

const balanceFetchMock = vi.fn();

vi.mock("frappe-ui", () => ({
	FeatherIcon: { template: "<span />" },
	createResource: (opts) => {
		if (opts?.url === "pos_next.api.credit_sales.get_customer_balance") {
			return {
				fetch: (...args) => balanceFetchMock(...args),
				loading: false,
				data: null,
			};
		}
		return {
			fetch: vi.fn().mockResolvedValue([]),
			submit: vi.fn().mockResolvedValue({}),
			loading: false,
			data: null,
		};
	},
}));

vi.mock("@/utils/offline", () => ({
	isOffline: () => false,
}));

vi.mock("@/utils/offline/workerClient", () => ({
	offlineWorker: {
		getCustomers: vi.fn().mockResolvedValue([]),
	},
}));

function mountCart(props = {}) {
	return mount(InvoiceCart, {
		props: {
			items: [],
			company: "Raff Store",
			currency: "EGP",
			profileCustomer: "عميل نقدي",
			...props,
		},
		global: {
			plugins: [createTestingPinia({ createSpy: vi.fn })],
			mocks: {
				__: (key) => AR_DICT[key] || key,
			},
			stubs: {
				EditItemDialog: true,
			},
		},
	});
}

describe("InvoiceCart customer balance", () => {
	let wrapper;

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
		balanceFetchMock.mockReset();
	});

	it("shows «عليه» with amount in <bdi> when a real debtor is selected", async () => {
		balanceFetchMock.mockResolvedValueOnce({ net_balance: 4519 });

		wrapper = mountCart({
			customer: {
				name: "CUST-001",
				customer_name: "محمود الميكانيكي",
				mobile_no: "01000000000",
			},
		});
		await flushPromises();

		expect(balanceFetchMock).toHaveBeenCalledWith({
			customer: "CUST-001",
			company: "Raff Store",
		});
		const badge = wrapper.find('[data-testid="cart-customer-balance"]');
		expect(badge.exists()).toBe(true);
		expect(badge.text()).toContain("عليه");
		expect(badge.find("bdi").exists()).toBe(true);
		expect(badge.find("bdi").text()).toContain("4,519");
	});

	it("shows «له» muted when customer has credit (negative net_balance)", async () => {
		balanceFetchMock.mockResolvedValueOnce({ net_balance: -250 });

		wrapper = mountCart({
			customer: {
				name: "CUST-002",
				customer_name: "أحمد",
			},
		});
		await flushPromises();

		const badge = wrapper.find('[data-testid="cart-customer-balance"]');
		expect(badge.exists()).toBe(true);
		expect(badge.text()).toContain("له");
		expect(badge.find("bdi").text()).toContain("250");
	});

	it("shows nothing when net_balance is 0", async () => {
		balanceFetchMock.mockResolvedValueOnce({ net_balance: 0 });

		wrapper = mountCart({
			customer: {
				name: "CUST-003",
				customer_name: "سعيد",
			},
		});
		await flushPromises();

		expect(wrapper.find('[data-testid="cart-customer-balance"]').exists()).toBe(false);
	});

	it("shows nothing and skips fetch for the default walk-in customer", async () => {
		wrapper = mountCart({
			customer: {
				name: "عميل نقدي",
				customer_name: "عميل نقدي",
			},
		});
		await flushPromises();

		expect(balanceFetchMock).not.toHaveBeenCalled();
		expect(wrapper.find('[data-testid="cart-customer-balance"]').exists()).toBe(false);
	});

	it("ignores stale responses when customer changes mid-flight", async () => {
		let resolveFirst;
		balanceFetchMock
			.mockImplementationOnce(
				() =>
					new Promise((resolve) => {
						resolveFirst = resolve;
					}),
			)
			.mockResolvedValueOnce({ net_balance: 120 });

		wrapper = mountCart({
			customer: { name: "CUST-A", customer_name: "عميل أ" },
		});
		await wrapper.setProps({
			customer: { name: "CUST-B", customer_name: "عميل ب" },
		});
		await flushPromises();

		resolveFirst({ net_balance: 9999 });
		await flushPromises();

		const badge = wrapper.find('[data-testid="cart-customer-balance"]');
		expect(badge.exists()).toBe(true);
		expect(badge.find("bdi").text()).toContain("120");
		expect(badge.find("bdi").text()).not.toContain("9,999");
	});

	it("shows nothing when balance fetch fails", async () => {
		balanceFetchMock.mockRejectedValueOnce(new Error("network error"));

		wrapper = mountCart({
			customer: { name: "CUST-ERR", customer_name: "عميل خطأ" },
		});
		await flushPromises();

		expect(wrapper.find('[data-testid="cart-customer-balance"]').exists()).toBe(false);
	});
});

describe("InvoiceCart phone quantity pad", () => {
	it.each([
		["BOX", "Nos", 2, 7],
		["Nos", "BOX", 7, 2],
	])("targets the selected UOM when duplicate item lines exist (%s first)", async (firstUom, secondUom, firstQty, secondQty) => {
		const items = [
			{ _cart_line_id: "line-a", item_code: "ITEM-1", item_name: "قلم", quantity: firstQty, rate: 10, uom: firstUom },
			{ _cart_line_id: "line-b", item_code: "ITEM-1", item_name: "قلم", quantity: secondQty, rate: 10, uom: secondUom },
		];
		const wrapper = mountCart({ items, isPhoneLayout: true });
		const quantityInputs = wrapper.findAll('input[aria-label="Quantity"]');
		await quantityInputs[1].trigger("click");
		const pad = wrapper.get('[data-testid="number-pad"]');
		expect(pad.get('[data-testid="number-pad-value"]').text()).toBe(String(secondQty));
		await pad.get('[data-key="3"]').trigger("click");
		await pad.get('[data-key="done"]').trigger("click");
		expect(wrapper.emitted("update-quantity").at(-1).slice(0, 3)).toEqual(["ITEM-1", 3, secondUom]);
		wrapper.unmount();
	});

	it("drops the unfinished quantity entry when its cart is hidden", async () => {
		const item = { _cart_line_id: "line-a", item_code: "ITEM-1", item_name: "قلم", quantity: 2, rate: 10, uom: "Nos" };
		const wrapper = mountCart({ items: [item], isPhoneLayout: true, cartVisible: true });
		await wrapper.get('input[aria-label="Quantity"]').trigger("click");
		await wrapper.get('[data-testid="number-pad"] [data-key="4"]').trigger("click");
		await wrapper.setProps({ cartVisible: false });
		expect(wrapper.find('[data-testid="number-pad"]').exists()).toBe(false);
		await wrapper.setProps({ cartVisible: true });
		await wrapper.get('input[aria-label="Quantity"]').trigger("click");
		expect(wrapper.get('[data-testid="number-pad-value"]').text()).toBe("2");
		wrapper.unmount();
	});

	it("keeps the pad outside the row and follows a quantity changed by the plus button", async () => {
		const item = { _cart_line_id: "line-a", item_code: "ITEM-1", item_name: "قلم", quantity: 2, rate: 10, uom: "Nos" };
		const wrapper = mountCart({ items: [item], isPhoneLayout: true });
		await wrapper.get('input[aria-label="Quantity"]').trigger("click");
		const pad = wrapper.get('[data-testid="number-pad"]');
		expect(pad.element.closest('[class*="cursor-pointer group"]')).toBeNull();
		expect(pad.element.parentElement.textContent).toContain("قلم");
		expect(pad.get('[data-testid="number-pad-value"]').text()).toBe("2");
		expect(wrapper.text()).not.toContain("Grand Total");
		await wrapper.get('button[aria-label="Increase quantity"]').trigger("click");
		expect(wrapper.emitted("update-quantity").at(-1).slice(0, 3)).toEqual(["ITEM-1", 3, "Nos"]);
		await wrapper.setProps({ items: [{ ...item, quantity: 3 }] });
		expect(pad.get('[data-testid="number-pad-value"]').text()).toBe("3");
		await pad.get('[data-key="4"]').trigger("click");
		expect(pad.get('[data-testid="number-pad-value"]').text()).toBe("4");
		await pad.get('[data-key="done"]').trigger("click");
		expect(wrapper.text()).toContain("Grand Total");
		wrapper.unmount();
	});
});
