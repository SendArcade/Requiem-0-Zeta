import type { GachaBuyback, GachaBuybackStatus } from '@/lib/types'

interface BuybackStatusInput {
  lastDelivered: number
  windowSeconds: number
  nowSeconds: number
  programPaused: boolean
  buybackPaused: boolean
  buybackBps: number
}

export function profileBuybackStatus({
  lastDelivered,
  windowSeconds,
  nowSeconds,
  programPaused,
  buybackPaused,
  buybackBps,
}: BuybackStatusInput): GachaBuybackStatus {
  if (lastDelivered + windowSeconds < nowSeconds) return 'expired'
  if (programPaused || buybackPaused) return 'paused'
  if (buybackBps <= 0) return 'disabled'
  return 'available'
}

export function currentProfileBuybackStatus(
  buyback: GachaBuyback,
  nowSeconds = Math.floor(Date.now() / 1000),
): GachaBuybackStatus {
  if (buyback.expiresAt != null && buyback.expiresAt < nowSeconds) {
    return 'expired'
  }
  return buyback.status ?? 'available'
}

export function unavailableBuybackLabel(status: GachaBuybackStatus): string | null {
  if (status === 'expired') return 'Buyback window expired'
  if (status === 'paused') return 'Buyback paused'
  if (status === 'disabled') return 'Buyback unavailable'
  return null
}
