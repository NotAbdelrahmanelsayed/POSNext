import { describe, expect, it } from "vitest";
import {
	RECENT_RETURN_LIMIT,
	extractInvoiceTime,
	formatRecentSaleTime,
	getInvoiceTimestamp,
	selectRecentReturnSales,
} from "../recentReturnSales";

describe("recentReturnSales", () => {
	it("keeps partly returned sales and excludes fully returned sales by quantities", () => {
		const sales = [
			{ name: "PART", status: "Credit Note Issued", total_original_qty: 4, total_returned_qty: 1 },
			{ name: "FULL", status: "Credit Note Issued", total_original_qty: 4, total_returned_qty: 4 },
			{ name: "PAID-FULL", status: "Paid", total_original_qty: 4, total_returned_qty: 4 },
		];
		expect(selectRecentReturnSales(sales).map((invoice) => invoice.name)).toEqual([
			"PART",
			"PAID-FULL",
		]);
	});

	it("returns at most 5 returnable sales sorted newest first", () => {
		const invoices = Array.from({ length: 7 }, (_, i) => ({
			name: `ACC-SINV-2026-0000${i + 1}`,
			customer_name: `Customer ${i + 1}`,
			posting_date: "2026-12-10",
			posting_time: `10:0${i}:00`,
			creation: `2026-12-10 10:0${i}:00.000000`,
			pos_profile: "Main POS",
			posa_pos_opening_shift: "SHIFT-1",
			grand_total: (i + 1) * 10,
			status: "Paid",
		}));

		const result = selectRecentReturnSales(invoices, {
			posProfile: "Main POS",
			posOpeningShift: "SHIFT-1",
		});

		expect(result).toHaveLength(RECENT_RETURN_LIMIT);
		expect(result.map((inv) => inv.name)).toEqual([
			"ACC-SINV-2026-00007",
			"ACC-SINV-2026-00006",
			"ACC-SINV-2026-00005",
			"ACC-SINV-2026-00004",
			"ACC-SINV-2026-00003",
		]);
	});

	it("scopes to current shift when shift invoices exist, excluding other shifts", () => {
		const invoices = [
			{
				name: "SINV-00010",
				posting_date: "2026-12-10",
				creation: "2026-12-10 14:20:00",
				pos_profile: "Main POS",
				posa_pos_opening_shift: "SHIFT-A",
				status: "Paid",
			},
			{
				name: "SINV-00011",
				posting_date: "2026-12-10",
				creation: "2026-12-10 14:25:00",
				pos_profile: "Main POS",
				posa_pos_opening_shift: "SHIFT-B",
				status: "Paid",
			},
			{
				name: "SINV-00012",
				posting_date: "2026-12-10",
				creation: "2026-12-10 14:30:00",
				pos_profile: "Main POS",
				posa_pos_opening_shift: "SHIFT-A",
				status: "Paid",
			},
		];

		const result = selectRecentReturnSales(invoices, {
			posProfile: "Main POS",
			posOpeningShift: "SHIFT-A",
		});

		expect(result.map((inv) => inv.name)).toEqual(["SINV-00012", "SINV-00010"]);
	});

	it("falls back to current profile sales when current shift has no sales yet", () => {
		const invoices = [
			{
				name: "SINV-00001",
				posting_date: "2026-12-10",
				creation: "2026-12-10 11:00:00",
				pos_profile: "Main POS",
				posa_pos_opening_shift: "SHIFT-PREV",
				status: "Paid",
			},
			{
				name: "SINV-00002",
				posting_date: "2026-12-10",
				creation: "2026-12-10 11:05:00",
				pos_profile: "Other POS",
				posa_pos_opening_shift: "SHIFT-OTHER",
				status: "Paid",
			},
		];

		const result = selectRecentReturnSales(invoices, {
			posProfile: "Main POS",
			posOpeningShift: "SHIFT-NEW",
		});

		expect(result.map((inv) => inv.name)).toEqual(["SINV-00001"]);
	});

	it("filters out returns, drafts/cancelled, and Credit Note Issued invoices", () => {
		const invoices = [
			{ name: "SINV-1", is_return: 1, docstatus: 1, status: "Return" },
			{ name: "SINV-2", is_return: 0, docstatus: 0, status: "Draft" },
			{ name: "SINV-3", is_return: 0, docstatus: 2, status: "Cancelled" },
			{ name: "SINV-4", is_return: 0, docstatus: 1, status: "Credit Note Issued" },
			{ name: "SINV-5", is_return: 0, docstatus: 1, status: "Paid" },
			{ name: "SINV-6", status: "Partly Paid" },
		];

		const result = selectRecentReturnSales(invoices);
		expect(result.map((inv) => inv.name)).toEqual(["SINV-5", "SINV-6"]);
	});

	it("handles single-digit hours in posting_time and missing creation", () => {
		const early = {
			name: "SINV-EARLY",
			posting_date: "2026-12-10",
			posting_time: "9:05:00",
		};
		const late = {
			name: "SINV-LATE",
			posting_date: "2026-12-10",
			posting_time: "14:15:30.123456",
		};

		expect(getInvoiceTimestamp(late)).toBeGreaterThan(getInvoiceTimestamp(early));
		expect(selectRecentReturnSales([early, late]).map((i) => i.name)).toEqual([
			"SINV-LATE",
			"SINV-EARLY",
		]);
	});

	it("handles empty or invalid inputs safely", () => {
		expect(selectRecentReturnSales(null)).toEqual([]);
		expect(selectRecentReturnSales(undefined)).toEqual([]);
		expect(selectRecentReturnSales([])).toEqual([]);
		expect(selectRecentReturnSales([{ name: "SINV-1" }], { limit: 0 })).toEqual([]);
	});

	it("extracts and formats sale time for today vs earlier days", () => {
		const fmtTime = (t) => t.slice(0, 5);
		const fmtDate = (d) => d;

		const todaySale = {
			posting_date: "2026-12-10",
			posting_time: "9:05:12.500",
		};
		expect(extractInvoiceTime(todaySale)).toBe("09:05:12");
		expect(
			formatRecentSaleTime(todaySale, {
				formatTime: fmtTime,
				formatDate: fmtDate,
				today: "2026-12-10",
			})
		).toBe("09:05");

		const yesterdaySale = {
			posting_date: "2026-12-09",
			creation: "2026-12-09 16:45:00.000000",
		};
		expect(extractInvoiceTime(yesterdaySale)).toBe("16:45:00");
		expect(
			formatRecentSaleTime(yesterdaySale, {
				formatTime: fmtTime,
				formatDate: fmtDate,
				today: "2026-12-10",
			})
		).toBe("16:45 • 2026-12-09");

		const dateOnlySale = { posting_date: "2026-12-09" };
		expect(
			formatRecentSaleTime(dateOnlySale, {
				formatTime: fmtTime,
				formatDate: fmtDate,
				today: "2026-12-10",
			})
		).toBe("2026-12-09");
	});
});
