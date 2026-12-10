import { describe, expect, it } from "vitest"
import { canCreateReturn, shortInvoiceNo } from "@/utils/invoice"

describe("canCreateReturn", () => {
	it.each([
		{ status: "Unpaid", outstanding_amount: 100 },
		{ status: "Partly Paid", outstanding_amount: 40 },
		{ status: "Paid", outstanding_amount: 0 },
	])("allows submitted non-return $status invoices", (invoice) => {
		expect(canCreateReturn({ ...invoice, docstatus: 1, is_return: 0 })).toBe(true)
	})

	it("allows statement invoices without docstatus because the endpoint filters submissions", () => {
		expect(canCreateReturn({ status: "Paid", is_return: 0 })).toBe(true)
	})

	it.each([
		{ docstatus: 0, is_return: 0, status: "Unpaid" },
		{ docstatus: 2, is_return: 0, status: "Paid" },
		{ docstatus: 1, is_return: 1, status: "Return" },
		{ docstatus: 1, is_return: 0, status: "Credit Note Issued" },
	])("rejects ineligible invoice %#", (invoice) => {
		expect(canCreateReturn(invoice)).toBe(false)
	})
})

describe("shortInvoiceNo", () => {
	it("shortens a series name to its trailing number", () => {
		expect(shortInvoiceNo("ACC-SINV-2026-00042")).toBe("Invoice no. 42")
		expect(shortInvoiceNo("SINV-00007")).toBe("Invoice no. 7")
	})
	it("keeps offline and numberless names unchanged", () => {
		expect(shortInvoiceNo("OFFLINE-123")).toBe("OFFLINE-123")
		expect(shortInvoiceNo("pos_offline_ab12")).toBe("pos_offline_ab12")
		expect(shortInvoiceNo("")).toBe("")
		expect(shortInvoiceNo(undefined)).toBe("")
	})
})

describe("invoiceSerial", () => {
	it("returns only the trailing number for the receipt", async () => {
		const { invoiceSerial } = await import("../invoice.js")
		expect(invoiceSerial("ACC-SINV-2026-00042")).toBe("42")
		expect(invoiceSerial("OFFLINE-123")).toBe("OFFLINE-123")
	})
})
