import { describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import MobileQuickSaleBar from "@/components/sale/MobileQuickSaleBar.vue"
import saleSource from "@/pages/POSSale.vue?raw"
import {
	canStartQuickCash,
	canSubmitQuickCash,
	protectQuickCashSubmit,
} from "../quickCashSale"

const browser = () => ({
	navigator: { onLine: true },
	sessionStorage: { getItem: () => null },
})
const body = saleSource.slice(
	saleSource.indexOf("async function handleQuickCashSale()"),
	saleSource.indexOf("\nasync function handleDeleteFailedInvoice"),
)

describe("quick cash single ownership", () => {
	it("marks the quick cash bar entry point as bridge-managed", () => {
		const wrapper = mount(MobileQuickSaleBar, {
			global: { mocks: { __: (text) => text } },
		})
		wrapper.get('[data-raff-quickcash-managed="1"]').element.click()
		expect(wrapper.emitted("pay-cash")).toHaveLength(1)
		wrapper.unmount()
	})
	it.each([undefined, {}, { protectQuickSale: true }])(
		"refuses submission with a missing or invalid bridge: %j",
		async (guard) => {
			const host = browser(),
				submit = vi.fn(),
				unavailable = vi.fn()
			host.raffPosOffline = guard
			host.__RAFF_POS_OFFLINE__ = { protectQuickSale: (fn) => fn() }
			expect(
				await protectQuickCashSubmit(submit, () => false, host, unavailable),
			).toBe(false)
			expect(submit).not.toHaveBeenCalled()
			expect(unavailable).toHaveBeenCalledOnce()
		},
	)
	it.each(["resolve", "reject", "missing"])(
		"awaits the actual page submit and releases every local lock: %s",
		async (outcome) => {
			const host = browser(),
				busy = { value: false },
				defer = vi.fn(),
				warning = vi.fn()
			let finish
			const pending = new Promise((resolve, reject) => {
				finish =
					outcome === "reject"
						? () => reject(new Error("submit failed"))
						: resolve
			})
			const submit = vi.fn(() => pending)
			host.raffPosOffline =
				outcome === "missing"
					? undefined
					: { protectQuickSale: vi.fn((fn) => fn()) }
			const deps = {
				canStartQuickCash,
				quickSaleBusy: busy,
				cartStore: { customer: "CUST", itemCount: 1, grandTotal: 35 },
				offlineStore: { isOffline: false },
				window: host,
				shiftStore: {},
				setReloadDeferred: defer,
				pickCashMethod: () => ({ type: "Cash" }),
				loadQuickSaleMethods: async () => [],
				canSubmitQuickCash: (offline) => canSubmitQuickCash(offline, host),
				showWarning: warning,
				__: (text) => text,
				log: { warn: vi.fn() },
				handleProceedToPayment: vi.fn(),
				posSettingsStore: {},
				quickSaleBlocker: () => null,
				protectQuickCashSubmit,
				handlePaymentCompleted: submit,
				buildQuickCashPayment: () => ({ paid_amount: 35 }),
			}
			const checkout = new Function(
				...Object.keys(deps),
				`${body}; return handleQuickCashSale`,
			)(...Object.values(deps))
			const running = checkout()
			if (outcome !== "missing") {
				await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce())
				expect(busy.value).toBe(true)
				expect(host.__RAFF_PENDING_PAYMENT__).toBe(true)
				expect(defer.mock.calls).toEqual([[true]])
				await checkout()
				expect(submit).toHaveBeenCalledOnce()
				const completed =
					outcome === "reject"
						? expect(running).rejects.toThrow("submit failed")
						: expect(running).resolves.toBeUndefined()
				finish()
				await completed
				expect(host.raffPosOffline.protectQuickSale).toHaveBeenCalledOnce()
			} else {
				await running
				expect(submit).not.toHaveBeenCalled()
				expect(warning).toHaveBeenCalledWith(
					"تعذّر إتمام الدفع السريع، استخدم دفع آخر",
				)
			}
			expect(busy.value).toBe(false)
			expect(host.__RAFF_PENDING_PAYMENT__).toBe(false)
			expect(defer.mock.calls).toEqual([[true], [false]])
		},
	)
})
