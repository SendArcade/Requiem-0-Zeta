import {
  rarityFromTier,
  type GachaResult,
} from '@/lib/gacha'
import { packPresentationForTenant } from '@/lib/pack-catalog'
import type { OwnedNftItem } from '@/lib/types'

export interface PrizeCollection {
  slug: string
  name: string
}

export interface ProfilePrizeSharePayload {
  result: GachaResult
  packImage: string
}

export function profilePrizeSharePayload(
  item: OwnedNftItem,
  tenantIndex: number,
  collection: PrizeCollection | null = null,
): ProfilePrizeSharePayload | null {
  const buyback = item.gachaBuyback
  if (!buyback || buyback.tier < 0 || buyback.tier > 3) return null

  const pack = packPresentationForTenant(tenantIndex)
  return {
    result: {
      pack: pack.id,
      tier: rarityFromTier(buyback.tier),
      value: buyback.referencePrice,
      ...(collection ? { collection } : {}),
      nft: item,
      mint: item.id,
    },
    packImage: pack.image,
  }
}
