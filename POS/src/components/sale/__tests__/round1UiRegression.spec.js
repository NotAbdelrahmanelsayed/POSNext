import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("Round 1 UI regressions", () => {
	it("keeps undo feedback and cart contents inside safe layout areas", () => {
		const cart = read("../InvoiceCart.vue");
		expect(cart).toContain("top-[calc(env(safe-area-inset-top)+136px)]");
		expect(cart).toContain("pointer-events-none fixed");
		expect(cart).toContain("min-w-0 flex-col h-full overflow-x-hidden");
		expect(cart).toContain("break-words text-[13px]");
		expect(cart).toContain("<bdi dir=\"ltr\">");
		expect(cart).toContain('v-if="Number(taxAmount) !== 0"');
	});

	it("keeps touch input sizes and numeric direction consistent", () => {
		const expense = read("../ExpenseDialog.vue");
		const closing = read("../../ShiftClosingDialog.vue");
		const payment = read("../PaymentDialog.vue");
		expect(expense).toContain("[&_input]:min-h-[44px]");
		expect(closing).toContain("grid-cols-2 min-[360px]:grid-cols-3");
		expect(closing).toContain("[&_input]:min-w-[44px]");
		expect(closing).toContain('dir="ltr"');
		expect(payment).toContain('ref="mobileAmountInputRef"');
		expect(payment).toMatch(/ref="mobileAmountInputRef"\s+dir="ltr"/);
	});

	it("has unique Arabic keys for the reported English leaks", () => {
		const rows = read("../../../../../pos_next/translations/ar.csv")
			.trimEnd()
			.split(/\r?\n/)
			.map((line) => line.match(/^"((?:[^"]|"")*)"/ )?.[1].replaceAll('""', '"'))
			.filter(Boolean);
		const keys = new Set(rows);
		expect(rows.length).toBe(keys.size);
		for (const key of [
			"Refresh items and customers",
			"Hide invoice details for {0} transactions",
			"Show invoice details for {0} transactions",
			"Search by item code, name, item group or scan barcode",
			"Nos",
			"Card",
		]) expect(keys.has(key)).toBe(true);
	});
});
