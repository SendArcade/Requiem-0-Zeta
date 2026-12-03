import { describe, expect, it } from 'vitest'

import {
  deriveTierFromRank,
  formatReferenceSol,
  lamportsToSolString,
} from '@/lib/nft-enrichment-utils'

describe('deriveTierFromRank', () => {
  it('maps the top 1 percent to legendary', () => {
    expect(deriveTierFromRank(100, 10_000)).toBe(3)
  })

  it('maps the next 9 percent to epic', () => {
    expect(deriveTierFromRank(1_000, 10_000)).toBe(2)
  })

  it('maps the next 25 percent to rare', () => {
    expect(deriveTierFromRank(3_500, 10_000)).toBe(1)
  })

  it('maps the remaining ranks to common', () => {
    expect(deriveTierFromRank(3_501, 10_000)).toBe(0)
  })

  it('ignores invalid ranks and supplies', () => {
    expect(deriveTierFromRank(0, 10_000)).toBeNull()
    expect(deriveTierFromRank(1, 0)).toBeNull()
  })
})

describe('SOL formatting', () => {
  it('formats lamports without trailing zeroes', () => {
    expect(lamportsToSolString(BigInt('16290000000'))).toBe('16.29')
  })

  it('formats collection floor references without trailing zeroes', () => {
    expect(formatReferenceSol(16.29)).toBe('16.29')
  })
})
