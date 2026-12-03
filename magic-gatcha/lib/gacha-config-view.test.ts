import { BN } from '@anchor-lang/core'
import { describe, expect, it } from 'vitest'

import { gachaConfigView } from '@/lib/gacha-config-view'
import type { ConfigAccount } from '@/lib/nft-gacha/program'

function fakeConfig(overrides: Partial<ConfigAccount> = {}): ConfigAccount {
  return {
    name: 'CX-13 Bahamut Blitz Pack',
    priceLamports: new BN(3_150_000_000),
    tierOdds: [5_500, 2_500, 1_800, 200],
    buybackBps: 8_500,
    buybackPaused: false,
    paused: false,
    totalInventory: new BN(10),
    inFlight: new BN(2),
    ...overrides,
  } as ConfigAccount
}

describe('gachaConfigView', () => {
  it('uses the tenant account for the initial name and SOL price', () => {
    expect(gachaConfigView(fakeConfig(), 5)).toEqual({
      name: 'CX-13 Bahamut Blitz Pack',
      priceSol: 3.15,
      odds: {
        common: 0.55,
        rare: 0.25,
        epic: 0.18,
        legendary: 0.02,
      },
      buybackPct: 85,
      buybackPaused: false,
      paused: false,
      soldOut: false,
    })
  })

  it('reports the admin pause', () => {
    expect(gachaConfigView(fakeConfig({ paused: true }), 5).paused).toBe(true)
  })

  it('marks the pack sold out when every prize is reserved', () => {
    const config = fakeConfig({
      totalInventory: new BN(4),
      inFlight: new BN(4),
    })
    expect(gachaConfigView(config, 5).soldOut).toBe(true)
  })

  it('marks the pack sold out when the common bucket is empty', () => {
    // A rip requires a stocked common bucket for the down-only cascade even
    // when higher tiers still hold inventory.
    expect(gachaConfigView(fakeConfig(), 0).soldOut).toBe(true)
  })
})
