import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { Connection, PublicKey } from '@solana/web3.js'
import { COLLECTIONS, SOL_RPC_ENDPOINT, VISIBLE_COLLECTIONS } from '@/lib/collections'
import {
  getAssetsByOwner,
  getAssetsByOwnerAt,
  pickImage,
  type DasAsset,
} from '@/lib/nft-data-rpc'
import {
  createNftGachaProgram,
  fetchConfig,
  prizeRecordPda,
  resolveConfigRefFromRequest,
  resolveConfigRefs,
  type GachaConfigRef,
  type PrizeRecordAccount,
  TOKEN_PROGRAM_ID,
} from '@/lib/nft-gacha/program'
import { assetPrice, isListed, rarityRank } from '@/lib/pricing'
import { lamportsToSolNumber } from '@/lib/format'
import type { OwnedNftItem, OwnedNftsResponse } from '@/lib/types'
import { fetchCachedNftMetadataBatch } from '@/lib/nft-cache-client'
import { fetchOnChainMetadata } from '@/lib/nft-gacha/metadata'
import { profileBuybackStatus } from '@/lib/profile-buyback'
import { resolveNftDisplayMetadata } from '@/lib/nft-display-metadata'

export const revalidate = 60

const PAGE_LIMIT = 1000
const MAX_PAGES = 5
const MAX_DIRECT_TOKEN_ACCOUNTS = 2_000
const PROFILE_CACHE_SECONDS = 60
const PROFILE_STALE_SECONDS = 300
const profileCacheDirective =
  `public, max-age=${PROFILE_CACHE_SECONDS}, ` +
  `stale-while-revalidate=${PROFILE_STALE_SECONDS}, ` +
  `stale-if-error=${PROFILE_STALE_SECONDS}`

const PROFILE_CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=0, must-revalidate',
  'CDN-Cache-Control': profileCacheDirective,
  'Vercel-CDN-Cache-Control': profileCacheDirective,
} as const

// For post-buyback reconciliation: `?fresh=1` responses skip the CDN cache so
// the client can read the wallet's current holdings, not a pre-sale snapshot.
const PROFILE_NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'CDN-Cache-Control': 'no-store',
  'Vercel-CDN-Cache-Control': 'no-store',
} as const

/**
 * Invalidate the cached owned-NFT snapshots (Next data cache + CDN) after a
 * buyback, so a full page reload inside the cache TTL cannot resurrect a sold
 * card from a pre-sale snapshot. Purges every owner's variant of this path —
 * acceptable, the cache regenerates on demand.
 */
export async function POST() {
  revalidatePath('/api/profile/nfts')
  return NextResponse.json({ ok: true }, { headers: PROFILE_NO_STORE_HEADERS })
}

const collectionByAddress = new Map(VISIBLE_COLLECTIONS.map((c) => [c.address, c]))
const knownCollectionByAddress = new Map(COLLECTIONS.map((c) => [c.address, c]))

// Wallet NFTs outside the visible collections that came out of a gacha bucket
// group under this synthetic slug when their collection isn't in the catalog.
// A delivered prize record keeps them visible after the buyback window ends.
const GACHA_GROUP_SLUG = 'gacha-prizes'
const GACHA_GROUP_NAME = 'Pack Prizes'

export function ownedNftMintsFromParsedTokenAccounts(
  accounts: { account: { data: unknown } }[],
): string[] {
  return accounts.flatMap(({ account }) => {
    const data = account.data
    if (!data || typeof data !== 'object' || !('parsed' in data)) return []
    const parsed = (data as { parsed?: { type?: unknown; info?: unknown } }).parsed
    if (parsed?.type !== 'account' || !parsed.info || typeof parsed.info !== 'object') {
      return []
    }
    const info = parsed.info as {
      mint?: unknown
      tokenAmount?: { amount?: unknown; decimals?: unknown }
    }
    return typeof info.mint === 'string'
      && info.tokenAmount?.amount === '1'
      && info.tokenAmount.decimals === 0
      ? [info.mint]
      : []
  }).slice(0, MAX_DIRECT_TOKEN_ACCOUNTS)
}

async function fetchOwnedNftMints(owner: PublicKey): Promise<string[]> {
  try {
    const connection = new Connection(SOL_RPC_ENDPOINT, 'confirmed')
    const response = await connection.getParsedTokenAccountsByOwner(owner, {
      programId: TOKEN_PROGRAM_ID,
    })
    return ownedNftMintsFromParsedTokenAccounts(response.value)
  } catch {
    return []
  }
}

function directPrizeCandidate(mint: string, owner: string): OwnedNftItem {
  return {
    id: mint,
    name: `Prize ${mint.slice(0, 4)}...${mint.slice(-4)}`,
    image: null,
    price: 0,
    listed: false,
    rank: 0,
    owner,
    compressed: false,
    attributes: [],
    collectionSlug: GACHA_GROUP_SLUG,
    collectionName: GACHA_GROUP_NAME,
  }
}

async function hydrateMissingPrizeMetadata(
  items: OwnedNftItem[],
): Promise<OwnedNftItem[]> {
  const result = [...items]
  const connection = new Connection(SOL_RPC_ENDPOINT, 'confirmed')
  const missing = result
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.gachaBuyback && !item.image)

  for (let at = 0; at < missing.length; at += 8) {
    await Promise.all(
      missing.slice(at, at + 8).map(async ({ item, index }) => {
        try {
          const metadata = await fetchOnChainMetadata(
            connection,
            new PublicKey(item.id),
          )
          if (!metadata) return
          result[index] = {
            ...item,
            name: metadata.name ?? item.name,
            image: metadata.image ?? item.image,
          }
        } catch {
          // Keep the mint fallback when its metadata URI is unavailable.
        }
      }),
    )
  }
  return result
}

export function mergeDirectPrizeCandidates(
  assets: DasAsset[],
  candidates: OwnedNftItem[],
  directMints: string[],
  owner: string,
): OwnedNftItem[] {
  const indexedMints = new Set(assets.map((asset) => asset.id))
  return [
    ...candidates,
    ...directMints
      .filter((mint) => !indexedMints.has(mint))
      .map((mint) => directPrizeCandidate(mint, owner)),
  ]
}

function collectionAddress(asset: DasAsset): string | null {
  return (
    asset.grouping?.find((group) => group.group_key === 'collection')?.group_value ??
    null
  )
}

function ownedItemFromAsset(asset: DasAsset): OwnedNftItem | null {
  const collection = collectionByAddress.get(collectionAddress(asset) ?? '')
  if (!collection) return null

  return {
    id: asset.id,
    name: asset.content?.metadata?.name ?? 'Unknown',
    image: pickImage(asset),
    price: assetPrice(asset.id, collection.baseFloor),
    listed: isListed(asset.id),
    rank: rarityRank(asset.id, collection.supply || 10000),
    owner: asset.ownership?.owner ?? null,
    compressed: !!asset.compression?.compressed,
    attributes: asset.content?.metadata?.attributes ?? [],
    collectionSlug: collection.slug,
    collectionName: collection.name,
  }
}

// Assets outside the visible collections are only shown when a live prize
// record proves they came from a gacha bucket; price/rank gaps for unknown
// collections are filled from that record during `attachGachaBuybacks`.
function prizeCandidateFromAsset(asset: DasAsset): OwnedNftItem | null {
  if (asset.compression?.compressed) return null
  const known = knownCollectionByAddress.get(collectionAddress(asset) ?? '')
  return {
    id: asset.id,
    name: asset.content?.metadata?.name ?? 'Unknown',
    image: pickImage(asset),
    price: known ? assetPrice(asset.id, known.baseFloor) : 0,
    listed: isListed(asset.id),
    rank: known ? rarityRank(asset.id, known.supply || 10000) : 0,
    owner: asset.ownership?.owner ?? null,
    compressed: false,
    attributes: asset.content?.metadata?.attributes ?? [],
    collectionSlug: known?.slug ?? GACHA_GROUP_SLUG,
    collectionName: known?.name ?? GACHA_GROUP_NAME,
  }
}

async function attachGachaBuybacks(
  items: OwnedNftItem[],
  configRefs: GachaConfigRef[],
): Promise<OwnedNftItem[]> {
  if (items.length === 0) return items

  const program = createNftGachaProgram()
  const mints = items.map((item) => new PublicKey(item.id))
  // A prize record lives under exactly one tenant, so the first tenant with a
  // live record for a mint provides its prize and buyback metadata.
  const perTenant = await Promise.all(
    configRefs.map(async (configRef) => {
      try {
        const config = await fetchConfig(program, configRef.config)
        const pdas = mints.map((mint) => prizeRecordPda(mint, configRef))
        // getMultipleAccounts caps at 100 keys per request.
        const records: (PrizeRecordAccount | null)[] = []
        for (let at = 0; at < pdas.length; at += 100) {
          records.push(
            ...((await program.account.prizeRecord.fetchMultiple(
              pdas.slice(at, at + 100),
              'confirmed',
            )) as (PrizeRecordAccount | null)[]),
          )
        }
        return { config, records, configKey: configRef.config.toBase58() }
      } catch {
        return null
      }
    }),
  )

  const nowSeconds = Math.floor(Date.now() / 1000)
  return items.map((item, index) => {
    for (const tenant of perTenant) {
      const record = tenant?.records[index]
      if (!tenant || !record || record.inPool) continue
      const lastDelivered = record.lastDelivered.toNumber()
      const expiresAt =
        lastDelivered +
        tenant.config.buybackWindowSeconds.toNumber()

      const referencePriceLamports = BigInt(record.referencePrice.toString())
      const payoutLamports =
        (referencePriceLamports * BigInt(tenant.config.buybackBps)) /
        BigInt(10_000)
      const buybackPct = tenant.config.buybackBps / 100
      return {
        ...item,
        // Unknown-collection prizes carry no catalog pricing; the on-chain
        // record's reference price and rarity rank stand in.
        price: item.price || lamportsToSolNumber(referencePriceLamports),
        rank: item.rank || record.rarityRank,
        gachaBuyback: {
          referencePrice: lamportsToSolNumber(referencePriceLamports),
          value: lamportsToSolNumber(payoutLamports),
          buybackPct,
          tier: record.tier,
          config: tenant.configKey,
          lastDelivered,
          expiresAt,
          status: profileBuybackStatus({
            lastDelivered,
            windowSeconds: tenant.config.buybackWindowSeconds.toNumber(),
            nowSeconds,
            programPaused: tenant.config.paused,
            buybackPaused: tenant.config.buybackPaused,
            buybackBps: tenant.config.buybackBps,
          }),
        },
      }
    }
    return item
  })
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const owner = searchParams.get('owner')?.trim()
  if (!owner) {
    return NextResponse.json({ error: 'Wallet owner is required' }, { status: 400 })
  }

  let ownerKey: PublicKey
  try {
    ownerKey = new PublicKey(owner)
  } catch {
    return NextResponse.json({ error: 'Invalid wallet owner' }, { status: 400 })
  }

  // `config` accepts a comma-separated list; absent means every tenant.
  const requestedConfig = searchParams.get('config')
  let configRefs = resolveConfigRefs()
  if (requestedConfig) {
    const resolved = requestedConfig
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean)
      .map((value) => resolveConfigRefFromRequest(value))
    if (!resolved.length || resolved.some((ref) => !ref)) {
      return NextResponse.json(
        { error: 'Config does not match this gacha' },
        { status: 400 },
      )
    }
    configRefs = resolved as GachaConfigRef[]
  }

  const assets: DasAsset[] = []
  try {
    for (let page = 1; page <= MAX_PAGES; page++) {
      const res = await getAssetsByOwner(
        owner,
        page,
        PAGE_LIMIT,
        PROFILE_CACHE_SECONDS,
      )
      assets.push(...(res.items ?? []))
      if ((res.items?.length ?? 0) < PAGE_LIMIT || page * PAGE_LIMIT >= (res.total ?? 0)) {
        break
      }
    }
  } catch {
    // Direct token ownership below still recovers gacha buybacks when DAS is stale.
  }

  // The gacha may run on a different chain than the collections data RPC
  // (devnet machine, mainnet browsing), and pack prizes only exist where the
  // gacha runs. Merge the wallet's assets as the gacha chain sees them; when
  // the two endpoints match this hits the same request cache, and providers
  // without DAS support are simply skipped.
  try {
    const gachaAssets = await getAssetsByOwnerAt(
      SOL_RPC_ENDPOINT,
      owner,
      1,
      PAGE_LIMIT,
      PROFILE_CACHE_SECONDS,
    )
    const seen = new Set(assets.map((asset) => asset.id))
    for (const asset of gachaAssets.items ?? []) {
      if (!seen.has(asset.id)) assets.push(asset)
    }
  } catch {
    // The collections RPC stays the source of truth when the gacha chain's
    // RPC cannot answer DAS queries.
  }

  const visibleItems: OwnedNftItem[] = []
  const prizeCandidates: OwnedNftItem[] = []
  for (const asset of assets) {
    const visible = ownedItemFromAsset(asset)
    if (visible) {
      visibleItems.push(visible)
      continue
    }
    const candidate = prizeCandidateFromAsset(asset)
    if (candidate) prizeCandidates.push(candidate)
  }
  const directMints = await fetchOwnedNftMints(ownerKey)
  const allPrizeCandidates = mergeDirectPrizeCandidates(
    assets,
    prizeCandidates,
    directMints,
    owner,
  )

  // Candidates outside the visible collections stay when a delivered prize
  // record proves their gacha provenance, even after the buyback window ends.
  // Visible-collection items always stay in the API response.
  const attached = await attachGachaBuybacks(
    [...visibleItems, ...allPrizeCandidates],
    configRefs,
  )
  let items = attached
    .filter((item, index) => index < visibleItems.length || item.gachaBuyback)
    .sort((a, b) => a.collectionName.localeCompare(b.collectionName) || a.rank - b.rank)
  const cachedMetadata = await fetchCachedNftMetadataBatch(
    items.filter((item) => item.gachaBuyback).map((item) => item.id),
  )
  items = items.map((item) => {
    const cached = cachedMetadata.get(item.id)
    if (!cached) return item
    const display = resolveNftDisplayMetadata({
      cached,
      das: {
        name: item.name,
        image: item.image,
        attributes: item.attributes,
      },
    })
    return {
      ...item,
      name: display.name ?? item.name,
      image: display.image,
      attributes: display.attributes,
    }
  })
  items = await hydrateMissingPrizeMetadata(items)

  const visibleSlugs = new Set(VISIBLE_COLLECTIONS.map((collection) => collection.slug))
  const extraGroups = new Map<string, string>()
  for (const item of items) {
    if (!visibleSlugs.has(item.collectionSlug)) {
      extraGroups.set(item.collectionSlug, item.collectionName)
    }
  }

  const response: OwnedNftsResponse = {
    owner,
    items,
    counts: [
      ...VISIBLE_COLLECTIONS.map((collection) => ({
        slug: collection.slug,
        name: collection.name,
      })),
      ...[...extraGroups].map(([slug, name]) => ({ slug, name })),
    ].map((group) => ({
      ...group,
      count: items.filter((item) => item.collectionSlug === group.slug).length,
    })),
    total: items.length,
  }

  return NextResponse.json(response, {
    headers: searchParams.has('fresh')
      ? PROFILE_NO_STORE_HEADERS
      : PROFILE_CACHE_HEADERS,
  })
}
