import 'server-only'

import { unstable_cache } from 'next/cache'
import { normalizeDisplayImageUrl } from '@/lib/image-proxy'
import type { NftMetadataCandidate } from '@/lib/nft-display-metadata'

function cleanEnv(value: string | undefined): string {
  return value?.trim().replace(/^['"]+|['"]+$/g, '').trim() ?? ''
}

/** Resolve the NFT data RPC endpoint from generic env vars. */
function getNftDataEndpoint(): string {
  const endpoint =
    cleanEnv(process.env.SOL_COLLECTIONS_RPC_ENDPOINT) ||
    cleanEnv(process.env.NFT_DATA_RPC_ENDPOINT)
  const apiKey = cleanEnv(process.env.NFT_DATA_API_KEY)

  if (!endpoint) {
    throw new Error(
      'Collection RPC is not configured. Set SOL_COLLECTIONS_RPC_ENDPOINT.',
    )
  }
  const withKey = apiKey ? endpoint.replace('{apiKey}', encodeURIComponent(apiKey)) : endpoint

  try {
    return new URL(withKey).toString()
  } catch {
    return withKey
  }
}

type RpcParams = Record<string, unknown>

interface RpcEnvelope<T> {
  result?: T
  error?: { code?: number; message?: string }
}

const RETRYABLE_RPC_ERROR = /timeout|timed out|rate limit|too many requests|temporar|unavailable|internal|database error/i
const RPC_TIMEOUT_MS = 10_000
const MAX_RETRY_RESPONSE_MS = 5_000

async function requestRpc<T>(
  endpoint: string,
  method: string,
  params: RpcParams,
): Promise<T> {
  let lastError: Error | null = null

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const startedAt = Date.now()
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), RPC_TIMEOUT_MS)
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        cache: 'no-store',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 'nft-data',
          method,
          params,
        }),
      })

      if (!res.ok) {
        const error = new Error(`NFT data RPC ${method} failed: ${res.status}`)
        if (res.status === 429 || res.status >= 500) throw error
        throw Object.assign(error, { retryable: false })
      }

      const json = (await res.json()) as RpcEnvelope<T>
      if (json.error) {
        const error = new Error(
          `NFT data RPC ${method} error: ${json.error.message ?? 'Unknown RPC error'}`,
        )
        const returnedQuickly = Date.now() - startedAt < MAX_RETRY_RESPONSE_MS
        if (
          !RETRYABLE_RPC_ERROR.test(json.error.message ?? '') ||
          !returnedQuickly
        ) {
          throw Object.assign(error, { retryable: false })
        }
        throw error
      }
      if (json.result === undefined) {
        throw Object.assign(
          new Error(`NFT data RPC ${method} returned no result`),
          { retryable: false },
        )
      }
      return json.result
    } catch (error) {
      lastError = controller.signal.aborted
        ? Object.assign(
            new Error(`NFT data RPC ${method} timed out after ${RPC_TIMEOUT_MS / 1000}s`),
            { retryable: false },
          )
        : error instanceof Error
          ? error
          : new Error(String(error))
      const retryable = (error as Error & { retryable?: boolean }).retryable !== false
      if (controller.signal.aborted || !retryable || attempt === 1) break
    } finally {
      clearTimeout(timeout)
    }
  }

  throw lastError ?? new Error(`NFT data RPC ${method} failed`)
}

export async function nftDataRpc<T = unknown>(
  method: string,
  params: RpcParams,
  revalidate = 60,
  endpoint = getNftDataEndpoint(),
): Promise<T> {
  const cachedRequest = unstable_cache(
    () => requestRpc<T>(endpoint, method, params),
    ['nft-data-rpc', endpoint, method, JSON.stringify(params)],
    { revalidate, tags: ['nft-data', method] },
  )

  // Cache only the validated result. Failed JSON-RPC envelopes are thrown from
  // requestRpc and therefore cannot poison the persistent Next.js data cache.
  return cachedRequest()
}

// ---- NFT data RPC types, trimmed to what we use ----
export interface DasAsset {
  id: string
  creators?: { address?: unknown; verified?: unknown }[]
  grouping?: { group_key?: string; group_value?: string }[]
  content?: {
    json_uri?: string
    metadata?: {
      name?: string
      symbol?: string
      attributes?: { trait_type: string; value: string | number }[]
    }
    links?: { image?: string }
    files?: { uri?: string; cdn_uri?: string }[]
  }
  ownership?: { owner?: string }
  compression?: { compressed?: boolean }
}

const LEGACY_TENSOR_SLUG_BY_VERIFIED_CREATOR = new Map([
  ['3okMT8RC3JUJu5ipUPPCRDmDfBQoTiXbxHdzCeuiBnPF', 'solsocks'],
])

function legacyTensorImage(asset: DasAsset): string | null {
  const creator = asset.creators?.find((candidate) => (
    candidate.verified === true
    && typeof candidate.address === 'string'
    && LEGACY_TENSOR_SLUG_BY_VERIFIED_CREATOR.has(candidate.address)
  ))
  const legacyMetadataMatch = asset.content?.metadata?.symbol === 'SOCK'
    && /^SolSock #\d+$/.test(asset.content.metadata.name?.trim() ?? '')
  const slug = creator && typeof creator.address === 'string'
    ? LEGACY_TENSOR_SLUG_BY_VERIFIED_CREATOR.get(creator.address)
    : legacyMetadataMatch
      ? 'solsocks'
      : null
  if (!slug) return null

  const image = asset.content?.links?.image
    ?? asset.content?.files?.find((file) => file.uri)?.uri
  if (!image) return null

  return `https://prod-image-cdn.tensor.trade/images/slug=${slug}/400x400/freeze=false/${encodeURIComponent(image)}`
}

export interface AssetsByGroupResult {
  total: number
  limit: number
  page: number
  items: DasAsset[]
}

export interface AssetsByOwnerResult {
  total: number
  limit: number
  page: number
  items: DasAsset[]
}

export async function getAssetsByGroup(
  collectionAddress: string,
  page: number,
  limit: number,
  revalidate = 60,
  sort = true,
): Promise<AssetsByGroupResult> {
  const params: RpcParams = {
    groupKey: 'collection',
    groupValue: collectionAddress,
    page,
    limit,
  }
  // Some NFT data RPC providers report `total` differently when sort is set.
  // Only include it when ordering is needed.
  if (sort) {
    params.sortBy = { sortBy: 'id', sortDirection: 'asc' }
  }
  return nftDataRpc<AssetsByGroupResult>('getAssetsByGroup', params, revalidate)
}

export async function getAssetsByOwner(
  ownerAddress: string,
  page: number,
  limit: number,
  revalidate = 60,
): Promise<AssetsByOwnerResult> {
  return nftDataRpc<AssetsByOwnerResult>('getAssetsByOwner', {
    ownerAddress,
    page,
    limit,
    displayOptions: {
      showUnverifiedCollections: true,
    },
  }, revalidate)
}

/**
 * Same owner query against an explicit endpoint. The gacha can run on a
 * different chain than the collections data RPC (devnet machine, mainnet
 * browsing), so callers sometimes need the wallet's assets as the gacha
 * chain sees them.
 */
export async function getAssetsByOwnerAt(
  endpoint: string,
  ownerAddress: string,
  page: number,
  limit: number,
  revalidate = 60,
): Promise<AssetsByOwnerResult> {
  return nftDataRpc<AssetsByOwnerResult>('getAssetsByOwner', {
    ownerAddress,
    page,
    limit,
    displayOptions: {
      showUnverifiedCollections: true,
    },
  }, revalidate, endpoint)
}

export async function getAssetBatch(
  assetIds: string[],
  revalidate = 60,
): Promise<(DasAsset | null)[]> {
  if (assetIds.length === 0) return []
  return nftDataRpc<(DasAsset | null)[]>(
    'getAssetBatch',
    { ids: assetIds },
    revalidate,
  )
}

export async function getAsset(
  assetId: string,
  revalidate = 60,
): Promise<DasAsset> {
  return nftDataRpc<DasAsset>('getAsset', { id: assetId }, revalidate)
}

export async function getCollectionSupply(
  collectionAddress: string,
): Promise<number> {
  const res = await getAssetsByGroup(collectionAddress, 1, 1, 3600, false)
  return res.total ?? 0
}

export function pickImage(asset: DasAsset): string | null {
  const legacyImage = legacyTensorImage(asset)
  if (legacyImage) return normalizeDisplayImageUrl(legacyImage)
  const cdnUri = asset.content?.files?.find((file) => file.cdn_uri)?.cdn_uri
  if (cdnUri) return normalizeDisplayImageUrl(cdnUri)
  const link = asset.content?.links?.image
  if (link) return normalizeDisplayImageUrl(link)
  const fileUri = asset.content?.files?.find((file) => file.uri)?.uri
  if (fileUri) return normalizeDisplayImageUrl(fileUri)
  return imageFromInlineMetadata(asset.content?.json_uri)
}

export function nftMetadataFromDasAsset(asset: DasAsset): NftMetadataCandidate {
  const collectionAddress = asset.grouping?.find(
    (group) => group.group_key === 'collection',
  )?.group_value ?? null
  return {
    name: asset.content?.metadata?.name?.trim() || null,
    symbol: asset.content?.metadata?.symbol?.trim() || null,
    image: pickImage(asset),
    uri: asset.content?.json_uri ?? null,
    collectionAddress,
    collectionVerified: !!collectionAddress,
    collectionName: null,
    attributes: asset.content?.metadata?.attributes ?? [],
  }
}

// Some mints (notably devnet test NFTs) inline their metadata JSON as a
// data: URI instead of hosting it, so the image only exists inside it.
function imageFromInlineMetadata(jsonUri: string | undefined): string | null {
  if (!jsonUri?.startsWith('data:application/json')) return null
  try {
    const payload = jsonUri.slice(jsonUri.indexOf(',') + 1)
    const json = jsonUri.includes(';base64')
      ? Buffer.from(payload, 'base64').toString('utf8')
      : decodeURIComponent(payload)
    const image = (JSON.parse(json) as { image?: unknown }).image
    return typeof image === 'string' ? normalizeDisplayImageUrl(image) : null
  } catch {
    return null
  }
}
