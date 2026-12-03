import { describe, expect, it } from 'vitest'

import {
  currentProfileBuybackStatus,
  profileBuybackStatus,
  unavailableBuybackLabel,
} from '@/lib/profile-buyback'
import type { GachaBuyback } from '@/lib/types'

const base = {
  lastDelivered: 1_000,
  windowSeconds: 100,
  nowSeconds: 1_050,
  programPaused: false,
  buybackPaused: false,
  buybackBps: 8_500,
}

describe('profile buyback status', () => {
  it('keeps an offer available through the final on-chain window second', () => {
    expect(profileBuybackStatus({ ...base, nowSeconds: 1_100 })).toBe('available')
  })

  it('marks each prize expired after its own delivery window', () => {
    expect(profileBuybackStatus({ ...base, nowSeconds: 1_101 })).toBe('expired')
  })

  it('distinguishes paused and disabled offers that are still in-window', () => {
    expect(profileBuybackStatus({ ...base, buybackPaused: true })).toBe('paused')
    expect(profileBuybackStatus({ ...base, programPaused: true })).toBe('paused')
    expect(profileBuybackStatus({ ...base, buybackBps: 0 })).toBe('disabled')
  })

  it('expires a cached available offer using its per-prize timestamp', () => {
    const buyback: GachaBuyback = {
      value: 0.85,
      referencePrice: 1,
      buybackPct: 85,
      tier: 3,
      config: 'config-address',
      lastDelivered: 1_000,
      expiresAt: 1_100,
      status: 'available',
    }

    expect(currentProfileBuybackStatus(buyback, 1_101)).toBe('expired')
    expect(unavailableBuybackLabel('expired')).toBe('Buyback window expired')
  })
})
