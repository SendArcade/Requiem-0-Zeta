import { describe, expect, it } from 'vitest'

import {
  fmtSolPrecise,
  formatWalletSolBalance,
  lamportsToSolNumber,
} from './format'

describe('SOL precision formatting', () => {
  it('preserves small values instead of rounding them to zero', () => {
    expect(fmtSolPrecise(0.001)).toBe('0.001')
    expect(fmtSolPrecise(0.00085)).toBe('0.00085')
  })

  it('keeps ordinary whole SOL values readable', () => {
    expect(fmtSolPrecise(1)).toBe('1.00')
  })

  it('converts lamports without discarding sub-cent values', () => {
    expect(lamportsToSolNumber('1000000')).toBe(0.001)
    expect(lamportsToSolNumber(BigInt(850000))).toBe(0.00085)
  })

  it('formats wallet balance states and confirmed lamports', () => {
    expect(formatWalletSolBalance(undefined)).toBe('Loading…')
    expect(formatWalletSolBalance(null)).toBe('Unavailable')
    expect(formatWalletSolBalance(0)).toBe('0.00 SOL')
    expect(formatWalletSolBalance(1_234_567_890)).toBe('1.23456789 SOL')
  })
})
