import { NextResponse } from 'next/server'
import { PublicKey } from '@solana/web3.js'

import {
  getAssetBatch,
  pickImage,
  type DasAsset,
} from '@/lib/nft-data-rpc'

const MAX_MINTS = 500
const BATCH_SIZE = 100

interface MetadataRequest {
  mints?: unknown
}

function collectionAddress(asset: DasAsset): string | null {
  return (
    asset.grouping?.find((group) => group.group_key === 'collection')
      ?.group_value ?? null
  )
}

function metadataFromAsset(asset: DasAsset) {
  const collection = collectionAddress(asset)
  return {
    name: asset.content?.metadata?.name?.trim() || null,
    symbol: asset.content?.metadata?.symbol?.trim() || null,
    image: pickImage(asset),
    uri: asset.content?.json_uri ?? null,
    collectionAddress: collection,
    collectionVerified: !!collection,
    collectionName: null,
  }
}

function parseMints(input: unknown): string[] | null {
  if (!Array.isArray(input) || input.length > MAX_MINTS) return null

  const mints: string[] = []
  const seen = new Set<string>()
  for (const value of input) {
    if (typeof value !== 'string') return null
    try {
      const mint = new PublicKey(value).toBase58()
      if (!seen.has(mint)) {
        seen.add(mint)
        mints.push(mint)
      }
    } catch {
      return null
    }
  }
  return mints
}

export async function POST(request: Request) {
  let body: MetadataRequest
  try {
    body = (await request.json()) as MetadataRequest
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const mints = parseMints(body.mints)
  if (!mints) {
    return NextResponse.json(
      { error: `mints must contain at most ${MAX_MINTS} valid mint addresses` },
      { status: 400 },
    )
  }

  try {
    const assets: (DasAsset | null)[] = []
    for (let index = 0; index < mints.length; index += BATCH_SIZE) {
      assets.push(...await getAssetBatch(mints.slice(index, index + BATCH_SIZE), 60))
    }
    const requested = new Set(mints)
    return NextResponse.json({
      metadata: Object.fromEntries(
        assets
          .filter((asset): asset is DasAsset => (
            !!asset && requested.has(asset.id)
          ))
          .map((asset) => [asset.id, metadataFromAsset(asset)]),
      ),
    }, {
      headers: { 'Cache-Control': 'private, max-age=60' },
    })
  } catch {
    return NextResponse.json(
      { error: 'NFT metadata provider unavailable' },
      { status: 502 },
    )
  }
}
