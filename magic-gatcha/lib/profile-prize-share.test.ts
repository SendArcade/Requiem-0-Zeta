import { describe, expect, it } from 'vitest'

import { profilePrizeSharePayload } from '@/lib/profile-prize-share'
import type { OwnedNftItem } from '@/lib/types'

function prize(tier = 3): OwnedNftItem {
  return {
    id: 'mint-address',
    name: 'Monke #1234',
    image: 'https://example.com/monke.png',
    price: 1.2,
    listed: false,
    rank: 42,
    owner: 'wallet-address',
    compressed: false,
    attributes: [],
    collectionSlug: 'smb-gen2',
    collectionName: 'Solana Monkey Business Gen2',
    gachaBuyback: {
      value: 0.85,
      referencePrice: 1,
      buybackPct: 85,
      tier,
      config: 'config-address',
      lastDelivered: 1_755_000_000,
      expiresAt: 1_755_172_800,
      status: 'available',
    },
  }
}

describe('profile prize sharing', () => {
  it('reconstructs an accurate share result from the on-chain prize fields', () => {
    const item = prize()
    const payload = profilePrizeSharePayload(item, 1, {
      slug: item.collectionSlug,
      name: item.collectionName,
    })

    expect(payload).toMatchObject({
      result: {
        pack: 'booster-pack',
        tier: 'legendary',
        value: 1,
        mint: 'mint-address',
        nft: item,
        collection: {
          slug: 'smb-gen2',
          name: 'Solana Monkey Business Gen2',
        },
      },
      packImage: '/brand/packs/bx-00-cobalt-drake.webp',
    })
  })

  it('refuses to guess when the prize tier is invalid', () => {
    expect(profilePrizeSharePayload(prize(4), 0)).toBeNull()
  })

  it('requires an active prize record', () => {
    const item = prize()
    delete item.gachaBuyback
    expect(profilePrizeSharePayload(item, 0)).toBeNull()
  })
})
