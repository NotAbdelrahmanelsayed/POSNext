import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("Round 1 UI regressions", () => {
	it("keeps undo feedback and cart contents inside safe layout areas", () => {
		const cart = read("../InvoiceCart.vue");
		expect(cart).toContain('role="status" aria-live="polite"');
		expect(cart).toContain("pointer-events-auto min-h-11");
		expect(cart).toContain("flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-white");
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
		const csv = read("../../../../../pos_next/translations/ar.csv");
		const rows = csv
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

		const translations = new Map(
			csv.trimEnd().split(/\r?\n/).flatMap((line) => {
				const fields = line.match(/^"((?:[^"]|"")*)","((?:[^"]|"")*)"/);
				return fields ? [fields.slice(1, 3).map((field) => field.replaceAll('""', '"'))] : [];
			}),
		);
		expect(translations.get("Remaining:")).toBe("المتبقي:");
		expect(translations.get("Count denominations (optional)")).toBe("عدّ الفئات النقدية (اختياري)");
		const payment = read("../PaymentDialog.vue");
		const closing = read("../../ShiftClosingDialog.vue");
		expect(payment).toContain('{{ __("Remaining:") }}');
		expect(closing.match(/__\("Count denominations \(optional\)"\)/g)).toHaveLength(2);
	});

	it("keeps the item name flexible beside the discount button", () => {
		const cart = read("../InvoiceCart.vue");
		expect(cart).toContain("gap-1.5 flex-1 min-w-0 flex-nowrap");
		expect(cart).toContain("min-w-0 flex-1 basis-0 break-words");
		expect(cart).toContain("min-h-11 min-w-11 shrink-0");
	});
});
