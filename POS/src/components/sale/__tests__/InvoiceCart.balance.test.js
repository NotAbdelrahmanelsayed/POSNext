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
