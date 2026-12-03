import { BN } from '@anchor-lang/core'
import { describe, expect, it } from 'vitest'

import {
  adjustLamportsByBps,
  canEditReferencePrice,
  canMovePrizeTier,
  chunkPriceUpdateMints,
  parsePercentToBps,
} from '@/components/inventory/inventory-admin'
import { MAX_PRICE_UPDATES_PER_TX } from '@/lib/nft-gacha/program'

describe('inventory reference price permissions', () => {
  it.each([
    { isAdmin: true, isOperator: false, expected: true },
    { isAdmin: false, isOperator: true, expected: true },
    { isAdmin: true, isOperator: true, expected: true },
    { isAdmin: false, isOperator: false, expected: false },
  ])(
    'returns $expected for admin=$isAdmin and operator=$isOperator',
    ({ isAdmin, isOperator, expected }) => {
      expect(canEditReferencePrice(isAdmin, isOperator)).toBe(expected)
    },
  )
})

describe('inventory tier move permissions', () => {
  it.each([
    { isAdmin: true, isOperator: false, expected: true },
    { isAdmin: false, isOperator: true, expected: true },
    { isAdmin: true, isOperator: true, expected: true },
    { isAdmin: false, isOperator: false, expected: false },
  ])(
    'returns $expected for admin=$isAdmin and operator=$isOperator',
    ({ isAdmin, isOperator, expected }) => {
      expect(canMovePrizeTier(isAdmin, isOperator)).toBe(expected)
    },
  )
})

describe('batch price update chunking', () => {
  const keys = (count: number) => Array.from({ length: count }, (_, i) => `mint-${i}`)

  it('returns no chunks for an empty selection', () => {
    expect(chunkPriceUpdateMints([])).toEqual([])
  })

  it('keeps a selection at the limit in a single transaction', () => {
    expect(chunkPriceUpdateMints(keys(MAX_PRICE_UPDATES_PER_TX))).toHaveLength(1)
  })

  it('splits one over the limit into two chunks preserving order', () => {
    const selection = keys(MAX_PRICE_UPDATES_PER_TX + 1)
    const chunks = chunkPriceUpdateMints(selection)
    expect(chunks).toHaveLength(2)
    expect(chunks[0]).toEqual(selection.slice(0, MAX_PRICE_UPDATES_PER_TX))
    expect(chunks[1]).toEqual(selection.slice(MAX_PRICE_UPDATES_PER_TX))
  })
})

describe('batch percentage price adjustments', () => {
  it.each([
    { value: '+10', bps: 1000 },
    { value: '10', bps: 1000 },
    { value: '-5', bps: -500 },
    { value: '2.5', bps: 250 },
    { value: '-0.01', bps: -1 },
    { value: '1000', bps: 100_000 },
    { value: '-99.99', bps: -9999 },
  ])('parses $value to $bps bps', ({ value, bps }) => {
    expect(parsePercentToBps(value)).toBe(bps)
  })

  it.each([
    { value: '', reason: 'empty' },
    { value: 'abc', reason: 'not a number' },
    { value: '1.234', reason: 'more than 2 decimals' },
    { value: '0', reason: 'zero change' },
    { value: '-100', reason: 'wipes the price' },
    { value: '-250', reason: 'below -100%' },
    { value: '1000.01', reason: 'above +1000%' },
  ])('rejects $value ($reason)', ({ value }) => {
    expect(() => parsePercentToBps(value)).toThrow()
  })

  it('applies basis points to lamport prices, flooring the result', () => {
    expect(adjustLamportsByBps(new BN(1_000_000_000), 1000).toString()).toBe(
      '1100000000',
    )
    expect(adjustLamportsByBps(new BN(1_000_000_000), -500).toString()).toBe(
      '950000000',
    )
    // 999 × 0.95 = 949.05 floors to 949 lamports.
    expect(adjustLamportsByBps(new BN(999), -500).toString()).toBe('949')
    expect(adjustLamportsByBps(new BN(0), 1000).toString()).toBe('0')
  })
})
