import { describe, expect, it, vi } from 'vitest'
import source from '../CustomerDuesDialog.vue?raw'
import { prepareDuePayment } from '@/utils/customerDuePayment'

function setup(single = false, reject = false) {
 const show = { value: true }, busy = { value: false }, error = vi.fn()
 const call = reject ? vi.fn().mockRejectedValue(new Error('رفض الدفع')) : vi.fn().mockResolvedValue({ allocations: [] })
 const deps = { prepareDuePayment, payingLump: busy, payingSingle: busy, showLumpSumPayment: show, showSinglePayment: show, statement: { value: { summary: { total_due: 350 } } }, selectedSingleInvoice: { value: { name: 'INV', outstanding_amount: 350 } }, showError: error, __: (text) => text, call, customerId: { value: 'CUST' }, props: {}, currentShift: { value: {} }, showSuccess: vi.fn(), loadStatement: vi.fn(), emit: vi.fn() }
 const start = single ? 'async function handleSinglePaymentCompleted(' : 'async function handleLumpSumCompleted('
 const end = single ? '\nfunction shareViaWhatsApp' : '\nasync function handleSinglePaymentCompleted'
 const body = source.slice(source.indexOf(start), source.indexOf(end))
 const run = new Function(...Object.keys(deps), `${body}; return ${single ? 'handleSinglePaymentCompleted' : 'handleLumpSumCompleted'}`)(...Object.values(deps))
 return { run, show, busy, error, call }
}
const payments = [{ mode_of_payment: 'Card', type: 'Bank', amount: 200 }, { mode_of_payment: 'Cash', type: 'Cash', amount: 200 }]
describe.each([false, true])('dues owner single=%s', (single) => {
 it('keeps the dialog open when validation rejects a wallet overpayment', async () => {
  const state = setup(single)
  await state.run({ payments: [{ mode_of_payment: 'Vodafone Cash', type: 'Bank', amount: 500, is_wallet_payment: true }] })
  expect(state.show.value).toBe(true)
  expect(state.call).not.toHaveBeenCalled()
  expect(state.error).toHaveBeenCalled()
 })
 it('keeps the dialog open and releases its lock after a server rejection', async () => {
  const state = setup(single, true)
  await state.run({ payments })
  expect(state.show.value).toBe(true)
  expect(state.busy.value).toBe(false)
 })
 it('sends Card 200 plus Cash 150 and closes only on success', async () => {
  const state = setup(single)
  await state.run({ payments, change_amount: 50 })
  expect(state.call.mock.calls[0][1].payments.map((row) => row.amount)).toEqual([200, 150])
  expect(state.show.value).toBe(false)
  expect(state.busy.value).toBe(false)
 })
})
