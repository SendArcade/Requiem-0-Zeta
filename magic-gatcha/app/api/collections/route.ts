import { NextResponse } from 'next/server'
import { HOME_COLLECTIONS } from '@/lib/collections'
import { getAssetsByGroup, pickImage } from '@/lib/nft-data-rpc'
import { collectionStats } from '@/lib/pricing'
import {
  PUBLIC_COLLECTION_CACHE_HEADERS,
  PUBLIC_COLLECTION_CACHE_SECONDS,
} from '@/lib/public-cache'
import type { CollectionSummary } from '@/lib/types'

export const revalidate = 86400

export async function GET() {
  const results = await Promise.all(
    HOME_COLLECTIONS.map(async (c): Promise<CollectionSummary> => {
      const supply = c.supply
      let image: string | null = c.image ?? null
      try {
        if (!image) {
          const res = await getAssetsByGroup(
            c.address,
            1,
            1,
            PUBLIC_COLLECTION_CACHE_SECONDS,
            false,
          )
          image = res.items?.[0] ? pickImage(res.items[0]) : null
        }
      } catch {
        // keep defaults on failure
      }
      const stats = collectionStats(c.slug, c.baseFloor, supply)
      return {
        slug: c.slug,
        name: c.name,
        address: c.address,
        image,
        verified: !!c.verified,
        supply,
        ...stats,
      }
    }),
  )

  // Order by 24h volume desc (trending).
  results.sort((a, b) => b.volume24h - a.volume24h)
  return NextResponse.json(
    { collections: results },
    { headers: PUBLIC_COLLECTION_CACHE_HEADERS },
  )
}
