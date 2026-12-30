import { describe, expect, it, vi } from 'vitest'
import source from '@/pages/POSSale.vue?raw'
import { canSubmitQuickCash, protectQuickCashSubmit } from '../quickCashSale'
const host = () => ({ navigator: { onLine: true }, sessionStorage: { getItem: () => null } })
describe('quick cash live connectivity', () => {
 it.each(['navigator', 'store', 'pending'])('rechecks %s after payment methods await and releases both locks', async (failure) => {
  const body = source.slice(source.indexOf('async function handleQuickCashSale()'), source.indexOf('\nasync function handleDeleteFailedInvoice'))
  const browser = host(), busy = { value: false }, store = { isOffline: false }, submit = vi.fn(), defer = vi.fn()
  const load = vi.fn(async () => {
   if (failure === 'navigator') browser.navigator.onLine = false
   if (failure === 'store') store.isOffline = true
   if (failure === 'pending') browser.raffPosOffline = { isPendingLocalSave: () => true }
   return []
  })
  const deps = { canStartQuickCash: () => true, quickSaleBusy: busy, cartStore: { customer: 'CUST', itemCount: 1, grandTotal: 350 }, offlineStore: store, window: browser, shiftStore: {}, setReloadDeferred: defer, pickCashMethod: () => ({ type: 'Cash' }), loadQuickSaleMethods: load, canSubmitQuickCash: (offline) => canSubmitQuickCash(offline, browser), showWarning: vi.fn(), __: (text) => text, log: { warn: vi.fn() }, handleProceedToPayment: vi.fn(), posSettingsStore: {}, quickSaleBlocker: () => null, protectQuickCashSubmit, handlePaymentCompleted: submit }
  await new Function(...Object.keys(deps), `${body}; return handleQuickCashSale`)(...Object.values(deps))()
  expect(load).toHaveBeenCalledOnce()
  expect(submit).not.toHaveBeenCalled()
  expect(busy.value).toBe(false)
  expect(browser.__RAFF_PENDING_PAYMENT__).toBe(false)
  expect(defer).toHaveBeenLastCalledWith(false)
 })
 it('routes through Raff and checks connectivity again when the guard calls submit', async () => {
  const browser = host(), submit = vi.fn()
  browser.raffPosOffline = { protectQuickSale: vi.fn(async (callback) => { browser.navigator.onLine = false; return callback() }) }
  expect(await protectQuickCashSubmit(submit, () => false, browser)).toBe(false)
  expect(browser.raffPosOffline.protectQuickSale).toHaveBeenCalledOnce()
  expect(submit).not.toHaveBeenCalled()
 })
 it('fails closed with an unresolved worker save even when online', () => {
  const browser = host(); browser.sessionStorage.getItem = () => 'unresolved-save'
  expect(canSubmitQuickCash(false, browser)).toBe(false)
 })
})
