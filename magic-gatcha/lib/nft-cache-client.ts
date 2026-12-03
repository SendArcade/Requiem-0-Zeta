import { SOL_RPC_ENDPOINT } from '@/lib/collections'
import type { NftCacheStatus } from '@/lib/nft-display-metadata'

export interface CachedNftMetadata {
  mint: string
  name: string | null
  symbol: string | null
  metadataUri: string
  image: string | null
  cacheStatus: NftCacheStatus | null
  cachedAt: string | null
  imageError: {
    code: string
    retryable: boolean
    retryAt: string
  } | null
}

interface CacheResponse {
  nfts?: unknown
}

export interface CachedRecentNft {
  id: string
  mint: string
  who: string
  ago: string
  name: string
  image: string | null
  tier: 'common' | 'rare' | 'epic' | 'legendary'
  value: number
  signature: string
  explorerUrl: string
}

function cacheSettings(): {
  baseUrl: URL
  cluster: 'mainnet' | 'devnet'
} | null {
  const value = process.env.NFT_CACHE_API_URL?.trim()
  if (!value) return null
  try {
    const explicitCluster = process.env.NFT_CACHE_CLUSTER?.trim()
    return {
      baseUrl: new URL(value),
      cluster:
        explicitCluster === 'mainnet' || explicitCluster === 'devnet'
          ? explicitCluster
          : SOL_RPC_ENDPOINT.includes('devnet')
            ? 'devnet'
            : 'mainnet',
    }
  } catch {
    return null
  }
}

export function parseCachedNftMetadata(
  value: unknown,
  statusOverride?: string | null,
): CachedNftMetadata | null {
  if (!value || typeof value !== 'object') return null
  const payload = value as Partial<CachedNftMetadata>
  if (typeof payload.mint !== 'string' || !payload.mint) return null
  const name = typeof payload.name === 'string' && payload.name.trim()
    ? payload.name.trim().slice(0, 256)
    : null
  const symbol = typeof payload.symbol === 'string' && payload.symbol.trim()
    ? payload.symbol.trim().slice(0, 64)
    : null
  const metadataUri = typeof payload.metadataUri === 'string'
    ? payload.metadataUri.trim()
    : ''
  const image = typeof payload.image === 'string' && payload.image.trim()
    ? payload.image
    : null
  const rawStatus = statusOverride ?? payload.cacheStatus
  const cacheStatus = rawStatus === 'HIT' || rawStatus === 'MISS' || rawStatus === 'STALE'
    ? rawStatus
    : null
  const cachedAt = typeof payload.cachedAt === 'string' && payload.cachedAt.trim()
    ? payload.cachedAt
    : null
  const rawImageError = payload.imageError
  const imageError = rawImageError
    && typeof rawImageError === 'object'
    && typeof rawImageError.code === 'string'
    && typeof rawImageError.retryable === 'boolean'
    && typeof rawImageError.retryAt === 'string'
    ? {
        code: rawImageError.code,
        retryable: rawImageError.retryable,
        retryAt: rawImageError.retryAt,
      }
    : null
  if (!name && !symbol && !metadataUri) return null
  return {
    mint: payload.mint,
    name,
    symbol,
    metadataUri,
    image,
    cacheStatus,
    cachedAt,
    imageError,
  }
}

export async function fetchCachedInventoryMetadata(
  mints: string[],
  config: string,
): Promise<Map<string, CachedNftMetadata> | null> {
  const settings = cacheSettings()
  if (!settings) return null
  const url = new URL(`/v1/gacha/${encodeURIComponent(config)}/nfts`, settings.baseUrl)
  url.searchParams.set('cluster', settings.cluster)
  try {
    const response = await fetch(url, { cache: 'no-store' })
    if (!response.ok) return null
    const payload = (await response.json()) as CacheResponse
    if (!Array.isArray(payload.nfts)) return null
    const requested = new Set(mints)
    return new Map(
      payload.nfts
        .map((value) => parseCachedNftMetadata(value))
        .filter((metadata): metadata is CachedNftMetadata => (
          !!metadata && requested.has(metadata.mint)
        ))
        .map((metadata) => [metadata.mint, metadata]),
    )
  } catch {
    return null
  }
}

export async function fetchCachedNftMetadata(
  mint: string,
  config?: string,
): Promise<CachedNftMetadata | null> {
  const settings = cacheSettings()
  if (!settings) return null
  const url = new URL(`/v1/nfts/${encodeURIComponent(mint)}`, settings.baseUrl)
  url.searchParams.set('cluster', settings.cluster)
  if (config) url.searchParams.set('config', config)
  try {
    const response = await fetch(url, { cache: 'no-store' })
    if (!response.ok) return null
    return parseCachedNftMetadata(
      await response.json(),
      response.headers.get('x-nft-cache'),
    )
  } catch {
    return null
  }
}

export async function fetchCachedNftMetadataBatch(
  mints: string[],
  concurrency = 8,
): Promise<Map<string, CachedNftMetadata>> {
  const unique = [...new Set(mints)]
  const results = new Map<string, CachedNftMetadata>()
  let nextIndex = 0
  await Promise.all(
    Array.from({ length: Math.min(concurrency, unique.length) }, async () => {
      while (nextIndex < unique.length) {
        const mint = unique[nextIndex]
        nextIndex += 1
        const metadata = await fetchCachedNftMetadata(mint)
        if (metadata) results.set(mint, metadata)
      }
    }),
  )
  return results
}

function parseCachedRecentNft(value: unknown): CachedRecentNft | null {
  if (!value || typeof value !== 'object') return null
  const entry = value as Partial<CachedRecentNft>
  if (
    typeof entry.id !== 'string'
    || typeof entry.mint !== 'string'
    || typeof entry.who !== 'string'
    || typeof entry.ago !== 'string'
    || typeof entry.name !== 'string'
    || (entry.image !== null && typeof entry.image !== 'string')
    || !['common', 'rare', 'epic', 'legendary'].includes(entry.tier ?? '')
    || typeof entry.value !== 'number'
    || !Number.isFinite(entry.value)
    || entry.value < 0
    || typeof entry.signature !== 'string'
    || typeof entry.explorerUrl !== 'string'
  ) return null
  return entry as CachedRecentNft
}

export async function fetchCachedRecentNfts(
  config: string,
): Promise<CachedRecentNft[] | null> {
  const settings = cacheSettings()
  if (!settings) return null
  const url = new URL(
    `/v1/gacha/${encodeURIComponent(config)}/recent-nfts`,
    settings.baseUrl,
  )
  url.searchParams.set('cluster', settings.cluster)
  try {
    const response = await fetch(url, { cache: 'no-store' })
    if (!response.ok) return null
    const payload = await response.json() as { entries?: unknown }
    if (!Array.isArray(payload.entries)) return null
    return payload.entries
      .slice(0, 10)
      .map(parseCachedRecentNft)
      .filter((entry): entry is CachedRecentNft => !!entry)
  } catch {
    return null
  }
}
