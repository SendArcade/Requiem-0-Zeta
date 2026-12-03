import { NextResponse } from 'next/server'
import { getVisibleCollection } from '@/lib/collections'
import { getAssetsByGroup, pickImage } from '@/lib/nft-data-rpc'
import { collectionStats } from '@/lib/pricing'
import {
  PUBLIC_COLLECTION_CACHE_HEADERS,
  PUBLIC_COLLECTION_CACHE_SECONDS,
} from '@/lib/public-cache'
import type { CollectionDetail } from '@/lib/types'

export const revalidate = 86400

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const collection = getVisibleCollection(slug)
  if (!collection) {
    return NextResponse.json({ error: 'Collection not found' }, { status: 404 })
  }

  // Sample a page of items to build real trait distributions for filters.
  // Supply is a known fixed mint count from the registry (NFT data RPC does not
  // return a reliable full-collection count cheaply).
  const sample = await getAssetsByGroup(
    collection.address,
    1,
    200,
    PUBLIC_COLLECTION_CACHE_SECONDS,
  )
  const supply = collection.supply
  const image = collection.image ?? (sample.items?.[0] ? pickImage(sample.items[0]) : null)

  const traitMap = new Map<string, Map<string, number>>()
  for (const asset of sample.items ?? []) {
    for (const attr of asset.content?.metadata?.attributes ?? []) {
      if (!attr?.trait_type) continue
      const tt = String(attr.trait_type)
      const val = String(attr.value)
      if (!traitMap.has(tt)) traitMap.set(tt, new Map())
      const vm = traitMap.get(tt)!
      vm.set(val, (vm.get(val) ?? 0) + 1)
    }
  }

  const topTraits = Array.from(traitMap.entries())
    .map(([trait_type, vm]) => ({
      trait_type,
      values: Array.from(vm.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 30),
    }))
    .sort((a, b) => b.values.length - a.values.length)
    .slice(0, 12)

  const stats = collectionStats(collection.slug, collection.baseFloor, supply)

  const detail: CollectionDetail = {
    slug: collection.slug,
    name: collection.name,
    address: collection.address,
    image,
    verified: !!collection.verified,
    supply,
    ...stats,
    twitter: collection.twitter,
    website: collection.website,
    topTraits,
  }
  return NextResponse.json(detail, { headers: PUBLIC_COLLECTION_CACHE_HEADERS })
}
