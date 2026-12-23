import { describe, expect, it } from "vitest"

vi.mock("@/utils/translation", () => ({ __: (text) => text }))

import {
	BRAND_FOOTER_TEXT,
	buildCustomerStatementHTML,
	formatStatementCurrency,
	formatStatementQuantity,
} from "@/utils/printCustomerStatement"
import { setLocale } from "@/utils/currency"

const statement = (creditItems) =>
	buildCustomerStatementHTML({
		companyName: "Example Company",
		customerName: "Example Customer",
		currency: "USD",
		summary: { total_due: 1220.8 },
		creditItems,
	})

describe("customer statement image HTML", () => {
	it("formats whole and fractional quantities without trailing zeroes", () => {
		expect(formatStatementQuantity(4)).toBe("4")
		expect(formatStatementQuantity(12.0)).toBe("12")
		expect(formatStatementQuantity(1.5)).toBe("1.5")
		expect(formatStatementQuantity(0.00001)).toBe("0.00001")
		expect(formatStatementQuantity(1.23456)).toBe("1.23456")
		expect(formatStatementQuantity(0.30000000000000004)).toBe("0.3")
	})

	it("formats money with the currency formatter used by the dialog", () => {
		expect(formatStatementCurrency(220.8, "USD")).toBe("$ 220.80")
	})

	it("keeps signed amounts LTR and the currency separate in both directions", () => {
		setLocale("en")
		const latinHtml = statement([
			{ item_name: "Latin currency", total_qty: 1, total_amount: -220.8 },
		])
		expect(latinHtml).toContain('<bdi dir="auto">$</bdi> <bdi dir="ltr">-220.80</bdi>')

		setLocale("ar")
		const arabicHtml = buildCustomerStatementHTML({
			companyName: "Example Company",
			customerName: "عميل",
			currency: "EGP",
			summary: { total_due: -220.8 },
			creditItems: [{ item_name: "صنف", total_qty: 1, total_amount: -220.8 }],
		})
		expect(arabicHtml).toContain('<bdi dir="ltr">-220.80</bdi> <bdi dir="auto">ج.م</bdi>')
		setLocale("en")
	})

	it("uses direction-isolated mixed text and a wrapping item column", () => {
		const html = statement([
			{
				item_name: "رولمان بلية 6003 صيني",
				total_qty: 4,
				uom: "قطعة",
				total_amount: 220.8,
			},
			{
				item_name: "موتور Gladiator",
				total_qty: 1.5,
				uom: "قطعة",
				total_amount: 1000,
			},
		])

		expect(html).toContain('<bdi dir="auto">رولمان بلية 6003 صيني</bdi>')
		expect(html).toContain('<bdi dir="ltr">4</bdi> <bdi dir="auto">قطعة</bdi>')
		expect(html).toContain("table-layout: fixed")
		expect(html).toContain("word-wrap: break-word")
	})

	it("uses only the public footer text", () => {
		const html = statement([])
		expect(BRAND_FOOTER_TEXT).toBe("Powered by Raff")
		expect(html).toContain('<bdi dir="ltr">Powered by Raff</bdi>')
		expect(html).not.toMatch(/Abdelrahman|01000488181/)
	})
})
