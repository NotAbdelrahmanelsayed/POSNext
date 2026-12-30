import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
const rows = readFileSync(`${process.cwd()}/../pos_next/translations/ar.csv`, 'utf8')
 .trim().split(/\r?\n/).map((line) => [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((match) => (match[1] ?? match[2]).replaceAll('""', '"')))
describe('Arabic payment and UOM display labels', () => {
 it('has zero duplicate translation keys', () => {
  const keys = rows.map((row) => row[0])
  expect(keys.length - new Set(keys).size).toBe(0)
 })
 it.each([['Nos', 'قطعة'], ['Card', 'بطاقة'], ['Cash', 'نقدي'], ['Non-cash payment cannot exceed the outstanding balance', 'لا يمكن أن يتجاوز الدفع غير النقدي الرصيد المستحق']])('translates %s', (key, value) => {
  expect(rows.find((row) => row[0] === key)?.[1]).toBe(value)
 })
})
