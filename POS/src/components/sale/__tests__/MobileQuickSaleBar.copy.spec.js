/** @vitest-environment jsdom */
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import MobileQuickSaleBar from "../MobileQuickSaleBar.vue";

describe("mobile quick sale copy", () => {
	it("shows cash sale and payment methods while keeping the total visible", () => {
		const wrapper = mount(MobileQuickSaleBar, {
			props: { grandTotal: 42, currency: "USD" },
			global: { mocks: { __: (text) => text } },
		});

		expect(wrapper.get('[data-testid="quick-cash-btn"]').text()).toBe("Cash sale");
		expect(wrapper.get('[data-testid="open-payment-btn"]').text()).toBe("Payment methods");
		expect(wrapper.text()).toContain("42");
	});

	it("keeps the processing label while busy", () => {
		const wrapper = mount(MobileQuickSaleBar, {
			props: { busy: true },
			global: { mocks: { __: (text) => text } },
		});

		expect(wrapper.get('[data-testid="quick-cash-btn"]').text()).toBe("Processing...");
	});
});
