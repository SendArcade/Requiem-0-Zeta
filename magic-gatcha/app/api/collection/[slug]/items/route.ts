import { NextResponse } from 'next/server'
import { getVisibleCollection } from '@/lib/collections'
import { getAssetsByGroup, pickImage } from '@/lib/nft-data-rpc'
import { assetPrice, isListed, rarityRank } from '@/lib/pricing'
import {
  PUBLIC_COLLECTION_CACHE_HEADERS,
  PUBLIC_COLLECTION_CACHE_SECONDS,
} from '@/lib/public-cache'
import type { ItemsResponse, NftItem } from '@/lib/types'

export const revalidate = 86400

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const collection = getVisibleCollection(slug)
  if (!collection) {
    return NextResponse.json({ error: 'Collection not found' }, { status: 404 })
  }

  const { searchParams } = new URL(req.url)
  const page = Math.max(1, Number(searchParams.get('page') ?? '1'))
  const limit = Math.min(48, Math.max(1, Number(searchParams.get('limit') ?? '24')))
  const onlyListed = searchParams.get('listed') === '1'

  const supply = collection.supply
  let res
  try {
    res = await getAssetsByGroup(
      collection.address,
      page,
      limit,
      PUBLIC_COLLECTION_CACHE_SECONDS,
    )
  } catch (error) {
    console.error(`Unable to load collection items for ${slug}`, error)
    return NextResponse.json(
      { error: 'NFT data is temporarily unavailable. Please try again.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  const items: NftItem[] = (res.items ?? []).map((asset) => {
    const listed = isListed(asset.id)
    return {
      id: asset.id,
      name: asset.content?.metadata?.name ?? 'Unknown',
      image: pickImage(asset),
      price: assetPrice(asset.id, collection.baseFloor),
      listed,
      rank: rarityRank(asset.id, supply || 10000),
      owner: asset.ownership?.owner ?? null,
      compressed: !!asset.compression?.compressed,
      attributes: asset.content?.metadata?.attributes ?? [],
    }
  })

  const filtered = onlyListed ? items.filter((i) => i.listed) : items

  const response: ItemsResponse = {
    items: filtered,
    page,
    total: supply,
    hasMore: (res.items?.length ?? 0) === limit && page * limit < supply,
  }
  return NextResponse.json(response, { headers: PUBLIC_COLLECTION_CACHE_HEADERS })
}
