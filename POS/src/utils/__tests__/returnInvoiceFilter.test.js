import { describe, expect, it } from "vitest";
import { filterReturnInvoices } from "../returnInvoiceFilter";

const SAMPLE_INVOICES = [
	{
		name: "ACC-SINV-2026-05596",
		customer_name: "أحمد العربي",
		contact_mobile: "01012345678",
	},
	{
		name: "ACC-SINV-2026-00042",
		customer_name: "Mohamed Ali",
		contact_mobile: "01198765432",
	},
	{
		name: "ACC-SINV-2026-05600",
		customer_name: "Walk-in Customer",
		contact_mobile: "",
	},
];

describe("filterReturnInvoices", () => {
	it("returns all invoices when search term is empty or whitespace", () => {
		expect(filterReturnInvoices(SAMPLE_INVOICES, "")).toEqual(SAMPLE_INVOICES);
		expect(filterReturnInvoices(SAMPLE_INVOICES, "   ")).toEqual(SAMPLE_INVOICES);
	});

	it("matches by trailing invoice number", () => {
		const res = filterReturnInvoices(SAMPLE_INVOICES, "5596");
		expect(res.map((inv) => inv.name)).toEqual(["ACC-SINV-2026-05596"]);
	});

	it("matches by full internal invoice name (case-insensitive)", () => {
		const res = filterReturnInvoices(SAMPLE_INVOICES, "acc-sinv-2026-05596");
		expect(res.map((inv) => inv.name)).toEqual(["ACC-SINV-2026-05596"]);
	});

	it("matches by Arabic or English customer name", () => {
		expect(filterReturnInvoices(SAMPLE_INVOICES, "أحمد").map((inv) => inv.name)).toEqual([
			"ACC-SINV-2026-05596",
		]);
		expect(filterReturnInvoices(SAMPLE_INVOICES, "mohamed").map((inv) => inv.name)).toEqual([
			"ACC-SINV-2026-00042",
		]);
	});

	it("matches by customer mobile number", () => {
		const res = filterReturnInvoices(SAMPLE_INVOICES, "0119876");
		expect(res.map((inv) => inv.name)).toEqual(["ACC-SINV-2026-00042"]);
	});

	it("handles invalid inputs safely", () => {
		expect(filterReturnInvoices(null, "5596")).toEqual([]);
		expect(filterReturnInvoices([{ name: "ACC-SINV-2026-00001" }], "no-match")).toEqual([]);
	});
});
