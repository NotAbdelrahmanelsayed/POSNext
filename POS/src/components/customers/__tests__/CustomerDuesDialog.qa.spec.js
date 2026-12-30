import { describe, expect, it } from "vitest"
import duesSource from "../CustomerDuesDialog.vue?raw"
import paymentSource from "@/components/sale/PaymentDialog.vue?raw"
import openingSource from "@/components/ShiftOpeningDialog.vue?raw"
import saleSource from "@/pages/POSSale.vue?raw"

describe("Round 1 customer dues and opening balance regressions", () => {
	it("passes company through both due payment dialogs", () => {
		expect(duesSource.match(/:company="company"/g)).toHaveLength(2)
	})

	it("shows the mobile completion action for a valid partial payment", () => {
		expect(paymentSource).toContain("remainingAmount === 0 || allowPartialPayment")
		expect(paymentSource).toContain(":disabled=\"isSubmitting || !canComplete\"")
	})

	it("sets the opening balance input direction to LTR", () => {
		expect(openingSource).toMatch(/<Input[\s\S]*?min="0"[\s\S]*?dir="ltr"/)
	})

	it("guards quick cash against offline, pending, and concurrent submissions", () => {
		const handler = saleSource.slice(
			saleSource.indexOf("async function handleQuickCashSale()"),
			saleSource.indexOf("async function handleDeleteFailedInvoice()"),
		)
		expect(handler).toContain("window.__RAFF_PENDING_PAYMENT__ = true")
		expect(handler).toContain("window.__RAFF_PENDING_PAYMENT__ = false")
		expect(handler).toContain("setReloadDeferred(true)")
		expect(handler).toContain("offlineStore.isOffline")
	})
})
