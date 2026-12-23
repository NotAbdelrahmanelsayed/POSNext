/**
 * Pure helpers for selecting and formatting recent returnable sales
 * shown when the Return Invoice dialog opens with an empty search.
 */

export const RECENT_RETURN_LIMIT = 5;

/**
 * Parse a Frappe time string (e.g. "9:05:12.123456" or "14:35:00") into HH:MM:SS.
 * Returns null if the input is not a valid time string.
 */
function normalizeTimePart(value) {
	if (typeof value !== "string") return null;
	const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(value.trim());
	if (!match) return null;
	const hours = match[1].padStart(2, "0");
	const minutes = match[2];
	const seconds = match[3] || "00";
	return `${hours}:${minutes}:${seconds}`;
}

/**
 * Extract the time portion (HH:MM:SS) from an invoice's posting_time or creation.
 */
export function extractInvoiceTime(invoice) {
	if (!invoice || typeof invoice !== "object") return null;

	const fromPostingTime = normalizeTimePart(invoice.posting_time);
	if (fromPostingTime) return fromPostingTime;

	if (typeof invoice.creation === "string") {
		const parts = invoice.creation.trim().split(/[T\s]+/);
		if (parts.length >= 2) {
			return normalizeTimePart(parts[1]);
		}
	}

	return null;
}

/**
 * Derive a comparable timestamp (epoch ms) for newest-first sorting.
 * Prefers `creation` when present, then `posting_date` + `posting_time`.
 * Returns null if no valid date/timestamp is available.
 */
export function getInvoiceTimestamp(invoice) {
	if (!invoice || typeof invoice !== "object") return null;

	if (typeof invoice.creation === "string" && invoice.creation.trim()) {
		const iso = invoice.creation.trim().replace(" ", "T");
		const parsed = Date.parse(iso);
		if (Number.isFinite(parsed)) return parsed;
	}

	if (typeof invoice.posting_date === "string" && invoice.posting_date.trim()) {
		const datePart = invoice.posting_date.trim();
		const timePart = normalizeTimePart(invoice.posting_time) || "00:00:00";
		const parsed = Date.parse(`${datePart}T${timePart}`);
		if (Number.isFinite(parsed)) return parsed;
	}

	return null;
}

/**
 * Select the latest returnable sales for the current shift/profile, newest first.
 *
 * Scoping rules:
 * - Excludes return invoices, cancelled/draft invoices, and Credit Note Issued.
 * - If `posProfile` is provided, excludes invoices explicitly belonging to another profile.
 * - If `posOpeningShift` is provided and at least one invoice matches that shift,
 *   returns only the current shift's sales; otherwise falls back to the current profile.
 */
export function selectRecentReturnSales(
	invoices,
	{ posOpeningShift = null, posProfile = null, limit = RECENT_RETURN_LIMIT } = {}
) {
	if (!Array.isArray(invoices) || limit <= 0) return [];

	const returnable = invoices.filter((inv) => {
		if (!inv || typeof inv !== "object" || !inv.name) return false;
		if (inv.is_return) return false;
		if (inv.docstatus !== undefined && inv.docstatus !== 1) return false;
		if (
			inv.status === "Credit Note Issued" &&
			!(Number(inv.total_original_qty) > Number(inv.total_returned_qty))
		) return false;
		if (posProfile && inv.pos_profile && inv.pos_profile !== posProfile) return false;
		return true;
	});

	let scoped = returnable;
	if (posOpeningShift) {
		const shiftMatches = returnable.filter(
			(inv) => inv.posa_pos_opening_shift === posOpeningShift
		);
		if (shiftMatches.length > 0) {
			scoped = shiftMatches;
		}
	}

	const sorted = [...scoped].sort((a, b) => {
		const tsA = getInvoiceTimestamp(a);
		const tsB = getInvoiceTimestamp(b);
		if (tsA === null && tsB === null) return 0;
		if (tsA === null) return 1;
		if (tsB === null) return -1;
		return tsB - tsA;
	});

	return sorted.slice(0, limit);
}

/**
 * Format a compact time/date label for a recent sale row.
 * Shows time only for today's sales when `today` (YYYY-MM-DD) matches `posting_date`,
 * or "time • date" for earlier days (falling back gracefully when either is missing).
 */
export function formatRecentSaleTime(
	invoice,
	{ formatTime = (t) => t, formatDate = (d) => d, today = null } = {}
) {
	if (!invoice || typeof invoice !== "object") return "";

	const rawTime = extractInvoiceTime(invoice);
	const timeStr = rawTime ? formatTime(rawTime) : "";
	const dateStr = invoice.posting_date ? formatDate(invoice.posting_date) : "";

	if (today && invoice.posting_date === today && timeStr) {
		return timeStr;
	}

	return [timeStr, dateStr].filter(Boolean).join(" • ");
}
