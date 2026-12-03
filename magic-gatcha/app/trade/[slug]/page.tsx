import { notFound } from 'next/navigation'
import { getVisibleCollection, HOME_COLLECTIONS } from '@/lib/collections'
import { getAssetsByGroup, pickImage, type DasAsset } from '@/lib/nft-data-rpc'
import { assetPrice, collectionStats, isListed, rarityRank } from '@/lib/pricing'
import { PUBLIC_COLLECTION_CACHE_SECONDS } from '@/lib/public-cache'
import type { CollectionDetail, ItemsResponse, NftItem } from '@/lib/types'
import { TradeView } from '@/components/trade/trade-view'

export const revalidate = 86400
export const dynamicParams = false
const INITIAL_ITEM_LIMIT = 24

export function generateStaticParams() {
  return HOME_COLLECTIONS.map((c) => ({ slug: c.slug }))
}

function itemFromAsset(
  asset: DasAsset,
  baseFloor: number,
  supply: number,
): NftItem {
  return {
    id: asset.id,
    name: asset.content?.metadata?.name ?? 'Unknown',
    image: pickImage(asset),
    price: assetPrice(asset.id, baseFloor),
    listed: isListed(asset.id),
    rank: rarityRank(asset.id, supply || 10000),
    owner: asset.ownership?.owner ?? null,
    compressed: !!asset.compression?.compressed,
    attributes: asset.content?.metadata?.attributes ?? [],
  }
}

async function loadTradeData(
  slug: string,
): Promise<{ detail: CollectionDetail; initialItems?: ItemsResponse } | null> {
  const collection = getVisibleCollection(slug)
  if (!collection) return null

  let sample: Awaited<ReturnType<typeof getAssetsByGroup>> | null = null
  try {
    sample = await getAssetsByGroup(
      collection.address,
      1,
      200,
      PUBLIC_COLLECTION_CACHE_SECONDS,
    )
  } catch (error) {
    // Keep the route deployable and let the client retry when the external
    // collection indexer is temporarily unavailable.
    console.error(`Unable to pre-render collection items for ${slug}`, error)
  }
  const supply = collection.supply
  const sampleItems = sample?.items ?? []
  const image = collection.image ?? (sampleItems[0] ? pickImage(sampleItems[0]) : null)
  const initialItems = sampleItems
    .slice(0, INITIAL_ITEM_LIMIT)
    .map((asset) => itemFromAsset(asset, collection.baseFloor, supply))

  const traitMap = new Map<string, Map<string, number>>()
  for (const asset of sampleItems) {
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

  return {
    detail: {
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
    },
    ...(sample
      ? {
          initialItems: {
            items: initialItems,
            page: 1,
            total: supply,
            hasMore:
              initialItems.length === INITIAL_ITEM_LIMIT && INITIAL_ITEM_LIMIT < supply,
          },
        }
      : {}),
  }
}

export default async function TradePage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const data = await loadTradeData(slug)
  if (!data) notFound()
  return <TradeView detail={data.detail} initialItems={data.initialItems} />
}
