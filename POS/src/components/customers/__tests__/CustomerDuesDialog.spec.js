// @vitest-environment jsdom
import { mount, flushPromises } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn();
const submitMock = vi.fn();
globalThis.__ = (value) => value;
vi.mock("frappe-ui", () => ({ createResource: ({ url }) => ({ fetch: () => fetchMock(url), submit: () => submitMock(url) }) }));
import CustomerDuesDialog from "../CustomerDuesDialog.vue";

const props = { modelValue: true, customer: { name: "C-1" }, posProfile: "POS-1", company: "Co", shift: "SHIFT-1", currency: "USD" };
const mountDialog = (overrides = {}) => mount(CustomerDuesDialog, { props: { ...props, ...overrides }, global: { mocks: { __: (s) => s } } });

describe("CustomerDuesDialog", () => {
	beforeEach(() => { fetchMock.mockReset(); submitMock.mockReset(); fetchMock.mockResolvedValue({ total_outstanding: 100, payment_methods: ["Cash"] }); });
	it("loads balance and available methods", async () => { const wrapper = mountDialog(); await flushPromises(); expect(wrapper.text()).toContain("100.00 USD"); expect(wrapper.find("select").text()).toContain("Cash"); });
	it("shows a loading failure", async () => { fetchMock.mockRejectedValueOnce(new Error("Offline")); const wrapper = mountDialog(); await flushPromises(); expect(wrapper.text()).toContain("Offline"); });
	it("ignores a stale customer response", async () => { let resolve; fetchMock.mockReturnValueOnce(new Promise((r) => { resolve = r; })); fetchMock.mockResolvedValueOnce({ total_outstanding: 44, payment_methods: ["Cash"] }); const wrapper = mountDialog(); await wrapper.setProps({ customer: { name: "C-2" } }); resolve({ total_outstanding: 900, payment_methods: ["Other"] }); await flushPromises(); expect(wrapper.text()).toContain("44.00 USD"); expect(wrapper.text()).not.toContain("900.00"); });
	it("blocks invalid and overpayment amounts", async () => { const wrapper = mountDialog(); await flushPromises(); await wrapper.find("input").setValue("101"); expect(wrapper.find("button.bg-blue-600").element.disabled).toBe(true); expect(wrapper.text()).toContain("Amount cannot exceed"); });
	it("allows a valid partial payment", async () => { const wrapper = mountDialog(); await flushPromises(); await wrapper.find("input").setValue("20"); await wrapper.find("select").setValue("Cash"); expect(wrapper.find("button.bg-blue-600").element.disabled).toBe(false); });
	it("prevents double-submit and displays the receipt", async () => { const wrapper = mountDialog(); await flushPromises(); await wrapper.find("select").setValue("Cash"); let resolve; submitMock.mockReturnValueOnce(new Promise((r) => { resolve = r; })); await wrapper.find("button.bg-blue-600").trigger("click"); expect(wrapper.find("button.bg-blue-600").element.disabled).toBe(true); resolve({ payment_entry: "PE-1", paid_amount: 100, remaining_balance: 0, allocated_invoices: [{ invoice: "SI-1", amount: 100 }] }); await flushPromises(); expect(wrapper.text()).toContain("PE-1"); expect(wrapper.text()).toContain("SI-1"); });
});
