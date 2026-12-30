// @vitest-environment jsdom
import { mount, flushPromises } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn();
const submitMock = vi.fn();
globalThis.__ = (value) => value;
vi.mock("frappe-ui", () => ({ createResource: ({ url, params }) => ({ fetch: () => fetchMock(url, params), submit: () => submitMock(url, params) }) }));
import CustomerDuesDialog from "../CustomerDuesDialog.vue";

const props = { modelValue: true, customer: { name: "C-1" }, posProfile: "POS-1", company: "Co", shift: "SHIFT-1", currency: "USD" };
const mountDialog = (overrides = {}) => mount(CustomerDuesDialog, { props: { ...props, ...overrides }, global: { mocks: { __: (s) => s } } });

describe("CustomerDuesDialog", () => {
	beforeEach(() => { fetchMock.mockReset(); submitMock.mockReset(); fetchMock.mockResolvedValue({ total_outstanding: 100, currency: "USD", payment_methods: ["Cash"] }); });
	it("loads balance and available methods", async () => { const wrapper = mountDialog(); await flushPromises(); expect(wrapper.text()).toContain("100.00 USD"); expect(wrapper.find("select").text()).toContain("Cash"); });
	it("shows a loading failure", async () => { fetchMock.mockRejectedValueOnce(new Error("Offline")); const wrapper = mountDialog(); await flushPromises(); expect(wrapper.text()).toContain("Offline"); });
	it("ignores a stale customer response", async () => { let resolve; fetchMock.mockReturnValueOnce(new Promise((r) => { resolve = r; })); fetchMock.mockResolvedValueOnce({ total_outstanding: 44, currency: "USD", payment_methods: ["Cash"] }); const wrapper = mountDialog(); await wrapper.setProps({ customer: { name: "C-2" } }); resolve({ total_outstanding: 900, currency: "USD", payment_methods: ["Other"] }); await flushPromises(); expect(wrapper.text()).toContain("44.00 USD"); expect(wrapper.text()).not.toContain("900.00"); });
	it("blocks invalid and overpayment amounts", async () => { const wrapper = mountDialog(); await flushPromises(); await wrapper.find("input").setValue("101"); expect(wrapper.find("button.bg-blue-600").element.disabled).toBe(true); expect(wrapper.text()).toContain("Amount cannot exceed"); });
	it("allows a valid partial payment", async () => { const wrapper = mountDialog(); await flushPromises(); await wrapper.find("input").setValue("20"); await wrapper.find("select").setValue("Cash"); expect(wrapper.find("button.bg-blue-600").element.disabled).toBe(false); });
	it("prevents double-submit and displays the receipt", async () => { const wrapper = mountDialog(); await flushPromises(); await wrapper.find("select").setValue("Cash"); let resolve; submitMock.mockReturnValueOnce(new Promise((r) => { resolve = r; })); await wrapper.find("button.bg-blue-600").trigger("click"); expect(wrapper.find("button.bg-blue-600").element.disabled).toBe(true); resolve({ payment_entry: "PE-1", paid_amount: 100, remaining_balance: 0, allocated_invoices: [{ invoice: "SI-1", amount: 100 }] }); await flushPromises(); expect(wrapper.text()).toContain("PE-1"); expect(wrapper.text()).toContain("SI-1"); });
	it("ignores a late payment response after switching customers", async () => { const wrapper = mountDialog(); await flushPromises(); await wrapper.find("select").setValue("Cash"); let resolve; submitMock.mockReturnValueOnce(new Promise((r) => { resolve = r; })); await wrapper.find("button.bg-blue-600").trigger("click"); fetchMock.mockResolvedValueOnce({ total_outstanding: 44, currency: "EUR", payment_methods: ["Cash"] }); await wrapper.setProps({ customer: { name: "C-2" } }); await flushPromises(); resolve({ payment_entry: "PE-A", paid_amount: 100, remaining_balance: 0, currency: "USD", allocated_invoices: [] }); await flushPromises(); expect(wrapper.text()).not.toContain("PE-A"); expect(wrapper.text()).toContain("44.00 EUR"); });
	it("uses a fresh request ID when the amount changes after a failed response", async () => { const wrapper = mountDialog(); await flushPromises(); await wrapper.find("select").setValue("Cash"); submitMock.mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce({ payment_entry: "PE-2", paid_amount: 21, remaining_balance: 79, currency: "USD", allocated_invoices: [] }); await wrapper.find("button.bg-blue-600").trigger("click"); await flushPromises(); const first = submitMock.mock.calls[0][1].request_id; await wrapper.find("input").setValue("21"); await wrapper.find("button.bg-blue-600").trigger("click"); await flushPromises(); const second = submitMock.mock.calls[1][1].request_id; expect(first).not.toBe(second); });
	it("displays the returned balance currency instead of the profile currency", async () => { fetchMock.mockResolvedValueOnce({ total_outstanding: 12, currency: "EUR", payment_methods: ["Cash"] }); const wrapper = mountDialog({ currency: "USD" }); await flushPromises(); expect(wrapper.text()).toContain("12.00 EUR"); expect(wrapper.text()).not.toContain("12.00 USD"); });
});
