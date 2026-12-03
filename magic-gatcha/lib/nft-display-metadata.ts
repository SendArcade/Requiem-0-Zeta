export type NftCacheStatus = 'HIT' | 'MISS' | 'STALE'

export interface NftMetadataCandidate {
  name?: string | null
  symbol?: string | null
  image?: string | null
  uri?: string | null
  collectionAddress?: string | null
  collectionVerified?: boolean
  collectionName?: string | null
  attributes?: { trait_type: string; value: string | number }[]
}

export interface CachedNftMetadataCandidate {
  name?: string | null
  symbol?: string | null
  image?: string | null
  metadataUri?: string | null
  cacheStatus?: NftCacheStatus | null
  cachedAt?: string | null
}

export interface ResolvedNftDisplayMetadata extends NftMetadataCandidate {
  name: string | null
  symbol: string | null
  image: string | null
  uri: string | null
  collectionAddress: string | null
  collectionVerified: boolean
  collectionName: string | null
  attributes: { trait_type: string; value: string | number }[]
  cacheStatus: NftCacheStatus | null
  cachedAt: string | null
}

function first<T>(...values: (T | null | undefined)[]): T | null {
  return values.find((value): value is T => value !== null && value !== undefined) ?? null
}

/**
 * The display contract shared by inventory, reveals, recent wins, and profile.
 * A fresh R2 record owns the hydrated name and media. A stale R2 record is only
 * a last-resort fallback behind live on-chain/JSON and DAS sources.
 */
export function resolveNftDisplayMetadata({
  onChain,
  cached,
  das,
}: {
  onChain?: NftMetadataCandidate | null
  cached?: CachedNftMetadataCandidate | null
  das?: NftMetadataCandidate | null
}): ResolvedNftDisplayMetadata {
  const cacheIsStale = cached?.cacheStatus === 'STALE'
  const hasFreshCache = !!cached && !cacheIsStale
  const name = hasFreshCache
    ? first(cached.name, onChain?.name, das?.name)
    : cacheIsStale
      ? first(onChain?.name, das?.name, cached?.name)
      : first(onChain?.name, das?.name)
  const symbol = hasFreshCache
    ? first(cached.symbol, onChain?.symbol, das?.symbol)
    : cacheIsStale
      ? first(onChain?.symbol, das?.symbol, cached?.symbol)
      : first(onChain?.symbol, das?.symbol)
  const cachedUri = cacheIsStale
    ? first(das?.uri, cached?.metadataUri)
    : first(cached?.metadataUri, das?.uri)
  // DAS media is normalized through the application image proxy. Prefer it
  // over raw JSON media when R2 has no usable image so every UI surface gets
  // the same resilient fallback as inventory.
  const image = cacheIsStale
    ? first(das?.image, onChain?.image, cached?.image)
    : first(cached?.image, das?.image, onChain?.image)
  const collectionAddress = first(
    onChain?.collectionAddress,
    das?.collectionAddress,
  )

  return {
    name,
    symbol,
    image,
    uri: first(onChain?.uri, cachedUri),
    collectionAddress,
    collectionVerified: onChain?.collectionAddress
      ? onChain.collectionVerified ?? false
      : das?.collectionVerified ?? false,
    collectionName: first(onChain?.collectionName, das?.collectionName),
    attributes: onChain?.attributes ?? das?.attributes ?? [],
    cacheStatus: cached?.cacheStatus ?? null,
    cachedAt: cached?.cachedAt ?? null,
  }
}
