import { NextResponse } from 'next/server'
import { PublicKey, Connection } from '@solana/web3.js'
import { getCollectionByAddress } from '@/lib/collections'
import { SOL_RPC_ENDPOINT } from '@/lib/collections'
import {
  getAsset,
  nftMetadataFromDasAsset,
} from '@/lib/nft-data-rpc'
import {
  createNftGachaProgram,
  fetchPrizeRecord,
  resolveConfigRefFromRequest,
  type GachaConfigRef,
} from '@/lib/nft-gacha/program'
import { assetPrice, isListed, rarityRank, round2 } from '@/lib/pricing'
import { getPack, rarityFromTier, type GachaResult } from '@/lib/gacha'
import { lamportsToSolNumber } from '@/lib/format'
import type { NftItem } from '@/lib/types'
import { fetchCachedNftMetadata } from '@/lib/nft-cache-client'
import { resolveNftDisplayMetadata } from '@/lib/nft-display-metadata'
import { fetchOnChainMetadata } from '@/lib/nft-gacha/metadata'

// Each reveal hydrates a freshly selected on-chain mint.
export const dynamic = 'force-dynamic'

function traceError(error: unknown): string {
  return (error instanceof Error ? error.message : String(error))
    .replace(/\s+/g, ' ')
    .slice(0, 240)
}

/**
 * Collection identity for NFTs minted before Metaplex Certified Collections:
 * no on-chain collection exists, only the deprecated `collection` field in
 * the JSON metadata. No address or Tensor slug, so the UI renders the name
 * as plain text.
 */
function legacyJsonCollection(
  name: string | null | undefined,
): GachaResult['collection'] {
  const trimmed = name?.trim()
  if (!trimmed) return undefined
  const slug = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return { slug: slug || 'collection', name: trimmed }
}

async function resolveCollectionMetadata(
  connection: Connection,
  address: string | null,
): Promise<GachaResult['collection']> {
  if (!address) return undefined
  const known = getCollectionByAddress(address)
  if (known) {
    return {
      slug: known.slug,
      name: known.name,
      address: known.address,
      tensorSlug: known.tensorSlug ?? known.slug,
    }
  }

  try {
    const name = (
      await fetchOnChainMetadata(connection, new PublicKey(address))
    )?.name?.trim()
    if (!name) return undefined
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    return { slug: slug || address, name, address }
  } catch {
    return undefined
  }
}

async function buildOnChainResult(
  packId: string,
  mintAddress: string,
  tierIndex: number,
  configRef: GachaConfigRef,
): Promise<GachaResult> {
  const mint = new PublicKey(mintAddress)
  const connection = new Connection(SOL_RPC_ENDPOINT, 'confirmed')
  const program = createNftGachaProgram(connection)
  const [record, metadata, cached] = await Promise.all([
    fetchPrizeRecord(mint, program, configRef),
    fetchOnChainMetadata(connection, mint),
    fetchCachedNftMetadata(mintAddress, configRef.config.toBase58()),
  ])
  const asset = !cached?.image || cached.cacheStatus === 'STALE'
    ? await getAsset(mintAddress, 300).catch(() => null)
    : null
  const display = resolveNftDisplayMetadata({
    onChain: metadata,
    cached,
    das: asset ? nftMetadataFromDasAsset(asset) : null,
  })
  const collection =
    (await resolveCollectionMetadata(
      connection,
      display.collectionAddress,
    )) ?? legacyJsonCollection(display.collectionName)
  const value = lamportsToSolNumber(record.referencePrice.toString())
  const name = display.name
    ?? `Prize ${mintAddress.slice(0, 4)}...${mintAddress.slice(-4)}`
  const tier = typeof record.tier === 'number' ? record.tier : tierIndex
  const nft: NftItem = {
    id: mintAddress,
    name,
    image: display.image,
    price: value,
    listed: false,
    rank: record.rarityRank || 0,
    owner: null,
    compressed: false,
    attributes: display.attributes,
  }

  return {
    pack: packId,
    tier: rarityFromTier(tier),
    value,
    ...(collection ? { collection } : {}),
    nft,
    mint: mintAddress,
  }
}

export async function POST(req: Request) {
  const requestId = `open-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  const startedAt = Date.now()
  const trace = (
    event: string,
    details: Record<string, string | number | boolean | null> = {},
  ) => {
    if (process.env.NODE_ENV !== 'development') return
    console.info(`[gacha-open] ${event}`, { requestId, ...details })
  }
  let packId = 'vault'
  let mint = ''
  let tierIndex = 0
  let requestedConfig = ''

  try {
    const body = await req.json()
    if (typeof body?.packId === 'string') packId = body.packId
    if (typeof body?.mint === 'string') mint = body.mint
    if (typeof body?.tier === 'number') tierIndex = body.tier
    if (typeof body?.config === 'string') requestedConfig = body.config
  } catch {
    // handled below
  }

  trace('request-start', { packId, mint, tierIndex, requestedConfig })

  const pack = getPack(packId)
  if (!pack) {
    trace('request-rejected', { reason: 'unknown-pack' })
    return NextResponse.json({ error: 'Unknown pack' }, { status: 400 })
  }
  if (!mint) {
    trace('request-rejected', { reason: 'missing-mint' })
    return NextResponse.json({ error: 'Missing selected mint' }, { status: 400 })
  }

  const configRef = resolveConfigRefFromRequest(requestedConfig)
  if (!configRef) {
    trace('request-rejected', { reason: 'config-mismatch' })
    return NextResponse.json({ error: 'Config does not match this gacha' }, { status: 400 })
  }

  try {
    const result = await buildOnChainResult(packId, mint, tierIndex, configRef)
    trace('on-chain-result-complete', {
      mint,
      elapsedMs: Date.now() - startedAt,
    })
    return NextResponse.json(result)
  } catch (error) {
    trace('on-chain-result-error', {
      mint,
      error: traceError(error),
      elapsedMs: Date.now() - startedAt,
    })
    // Fall back to the mainnet NFT data path for older demo data or non-program mints.
  }

  try {
    const [asset, cached] = await Promise.all([
      getAsset(mint, 30),
      fetchCachedNftMetadata(mint, configRef.config.toBase58()),
    ])
    const collectionAddress = asset.grouping?.find(
      (group) => group.group_key === 'collection',
    )?.group_value
    const connection = new Connection(SOL_RPC_ENDPOINT, 'confirmed')
    const collectionMeta = await resolveCollectionMetadata(
      connection,
      collectionAddress ?? null,
    )
    const collection = collectionAddress
      ? getCollectionByAddress(collectionAddress)
      : undefined
    const baseFloor = collection?.baseFloor ?? 0
    const supply = collection?.supply ?? 10000
    const display = resolveNftDisplayMetadata({
      cached,
      das: nftMetadataFromDasAsset(asset),
    })
    const nft: NftItem = {
      id: asset.id,
      name: display.name
        ?? `Prize ${mint.slice(0, 4)}...${mint.slice(-4)}`,
      image: display.image,
      price: assetPrice(asset.id, baseFloor),
      listed: isListed(asset.id),
      rank: rarityRank(asset.id, supply),
      owner: asset.ownership?.owner ?? null,
      compressed: !!asset.compression?.compressed,
      attributes: display.attributes,
    }
    const value = round2(nft.price)
    const result: GachaResult = {
      pack: pack.id,
      tier: rarityFromTier(tierIndex),
      value,
      ...(collectionMeta ? { collection: collectionMeta } : {}),
      nft,
      mint: asset.id,
    }

    trace('fallback-result-complete', {
      mint,
      elapsedMs: Date.now() - startedAt,
    })
    return NextResponse.json(result)
  } catch (error) {
    trace('fallback-result-error', {
      mint,
      error: traceError(error),
      elapsedMs: Date.now() - startedAt,
    })
    return NextResponse.json(
      { error: 'Could not fetch the selected prize right now. Try again.' },
      { status: 502 },
    )
  }
}
