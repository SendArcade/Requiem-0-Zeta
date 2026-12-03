import {
  getAsset,
  getAssetBatch,
  pickImage,
  type DasAsset,
} from '@/lib/nft-data-rpc'
import {
  fetchCachedInventoryMetadata,
  type CachedNftMetadata,
} from '@/lib/nft-cache-client'
import {
  resolveNftDisplayMetadata,
  type NftCacheStatus,
  type NftMetadataCandidate,
} from '@/lib/nft-display-metadata'

export const INVENTORY_METADATA_CACHE_SECONDS = 86_400

interface InventoryMetadata {
  name: string | null
  symbol: string | null
  image: string | null
  uri: string | null
  collectionAddress: string | null
  collectionVerified: boolean
  collectionName: string | null
  cacheStatus?: NftCacheStatus | null
  cachedAt?: string | null
}

function assetCollectionAddress(asset: DasAsset): string | null {
  return (
    asset.grouping?.find((group) => group.group_key === 'collection')
      ?.group_value ?? null
  )
}

async function fetchAssets(mints: string[]): Promise<DasAsset[]> {
  if (mints.length === 0) return []
  try {
    return (await getAssetBatch(mints, INVENTORY_METADATA_CACHE_SECONDS)).filter(
      (asset): asset is DasAsset => !!asset,
    )
  } catch {
    const assets: DasAsset[] = []
    let nextIndex = 0
    await Promise.all(
      Array.from({ length: Math.min(8, mints.length) }, async () => {
        while (nextIndex < mints.length) {
          const mint = mints[nextIndex]
          nextIndex += 1
          try {
            assets.push(await getAsset(mint, INVENTORY_METADATA_CACHE_SECONDS))
          } catch {
            // Missing entries are hydrated by the browser fallback.
          }
        }
      }),
    )
    return assets
  }
}

function backendInventoryMetadata(metadata: CachedNftMetadata): InventoryMetadata {
  return inventoryMetadata(resolveNftDisplayMetadata({ cached: metadata }))
}

function inventoryMetadata(
  metadata: ReturnType<typeof resolveNftDisplayMetadata>,
): InventoryMetadata {
  return {
    name: metadata.name,
    symbol: metadata.symbol,
    image: metadata.image,
    uri: metadata.uri,
    collectionAddress: metadata.collectionAddress,
    collectionVerified: metadata.collectionVerified,
    collectionName: metadata.collectionName,
    ...(metadata.cacheStatus ? { cacheStatus: metadata.cacheStatus } : {}),
    ...(metadata.cachedAt ? { cachedAt: metadata.cachedAt } : {}),
  }
}

function dasMetadata(asset: DasAsset): NftMetadataCandidate {
  const collectionAddress = assetCollectionAddress(asset)
  return {
    name: asset.content?.metadata?.name?.trim() ?? null,
    symbol: asset.content?.metadata?.symbol?.trim() ?? null,
    image: pickImage(asset),
    uri: asset.content?.json_uri ?? null,
    collectionAddress,
    collectionVerified: !!collectionAddress,
    collectionName: null,
    attributes: asset.content?.metadata?.attributes ?? [],
  }
}

export async function fetchInventoryMetadata(mints: string[], config: string) {
  if (mints.length === 0) return {}

  try {
    const uniqueMints = [...new Set(mints)].sort()
    const backend = await fetchCachedInventoryMetadata(uniqueMints, config)
    const entries = new Map<string, InventoryMetadata>(
      backend
        ? [...backend].map(([mint, metadata]) => [
            mint,
            backendInventoryMetadata(metadata),
          ])
        : [],
    )
    const dasFallbackMints = backend
      ? uniqueMints.filter((mint) => {
          const metadata = entries.get(mint)
          return !metadata?.image || metadata.cacheStatus === 'STALE'
        })
      : uniqueMints
    const assets = await fetchAssets(dasFallbackMints)
    for (const asset of assets) {
      entries.set(asset.id, inventoryMetadata(resolveNftDisplayMetadata({
        cached: backend?.get(asset.id),
        das: dasMetadata(asset),
      })))
    }
    return Object.fromEntries(entries)
  } catch {
    // Inventory state is still useful if the metadata provider is unavailable.
    // The client hydrates only the missing entries as a fallback.
    return {}
  }
}
