import 'server-only'

import {
  COLLECTIONS,
  getCollectionByAddress,
  type CollectionDef,
} from '@/lib/collections'
import { normalizeDisplayImageUrl } from '@/lib/image-proxy'
import {
  deriveTierFromRank,
  formatReferenceSol,
  lamportsToSolString,
  type DepositTierId,
} from '@/lib/nft-enrichment-utils'

const DEFAULT_RARITY_API_BASE = 'https://api.howrare.is/v0.1'
const SALE_SIGNATURE_LIMIT = 50
const PARSED_TRANSACTION_LIMIT = 20

interface DataRpcConfig {
  endpoint: string
  apiKey: string | null
}

interface DasAsset {
  id: string
  grouping?: { group_key?: string; group_value?: string }[]
  content?: {
    metadata?: { name?: string }
    links?: { image?: string }
    files?: { uri?: string; cdn_uri?: string }[]
  }
}

interface AssetSignatureResult {
  items?: unknown[]
}

interface ParsedTransaction {
  type?: string
  description?: string
  signature?: string
  transactionError?: unknown
  events?: {
    nft?: {
      amount?: number | string
      nfts?: { mint?: string }[]
    }
  }
}

interface RarityItem {
  id?: number | string
  mint?: string
  name?: string
  image?: string
  rank?: number | string
  link?: string
}

interface RarityHit {
  collection: CollectionDef
  item: RarityItem
  rank: number
}

export interface NftDepositEnrichment {
  mint: string
  name: string | null
  image: string | null
  collectionName: string | null
  collectionAddress: string | null
  referencePriceSol: string | null
  rarityRank: number | null
  tier: DepositTierId | null
  rarityUrl: string | null
  dataRpcConfigured: boolean
  transactionApiConfigured: boolean
  sources: {
    metadata?: string
    price?: string
    rarity?: string
    tier?: string
  }
}

function cleanEnv(value: string | undefined): string | null {
  const cleaned = value?.trim().replace(/^['"]+|['"]+$/g, '').trim()
  return cleaned || null
}

function cleanApiKey(value: string | null): string | null {
  if (!value || value.startsWith('http')) return null
  const cleaned = value.replace(/[^a-zA-Z0-9_-]/g, '')
  return cleaned || null
}

function apiKeyFromUrl(value: string): string | null {
  try {
    const url = new URL(value)
    return cleanApiKey(url.searchParams.get('api-key'))
  } catch {
    return null
  }
}

function configuredCredential(): string | null {
  return cleanEnv(process.env.NFT_DATA_API_KEY)
}

function applyApiKeyPlaceholder(value: string, apiKey: string | null): string {
  if (!apiKey) return value
  return value.replace('{apiKey}', encodeURIComponent(apiKey))
}

function resolveDataRpcConfig(): DataRpcConfig | null {
  const explicitEndpoint =
    cleanEnv(process.env.SOL_COLLECTIONS_RPC_ENDPOINT) ??
    cleanEnv(process.env.NFT_DATA_RPC_ENDPOINT)
  const credential = configuredCredential()
  const credentialKey = cleanApiKey(credential) ?? (credential ? apiKeyFromUrl(credential) : null)
  const endpointValue = explicitEndpoint ?? (credential?.startsWith('http') ? credential : null)

  if (endpointValue) {
    const endpoint = applyApiKeyPlaceholder(endpointValue, credentialKey)
    try {
      const url = new URL(endpoint)
      return {
        endpoint: url.toString(),
        apiKey: apiKeyFromUrl(url.toString()) ?? credentialKey,
      }
    } catch {
      return { endpoint, apiKey: credentialKey }
    }
  }

  return null
}

function resolveTransactionEndpoint(config: DataRpcConfig | null): string | null {
  const explicitEndpoint = cleanEnv(process.env.NFT_TRANSACTION_API_ENDPOINT)
  const explicitKey = cleanApiKey(cleanEnv(process.env.NFT_TRANSACTION_API_KEY))
  const apiKey = explicitKey ?? config?.apiKey ?? cleanApiKey(configuredCredential())

  if (explicitEndpoint) {
    const endpoint = applyApiKeyPlaceholder(explicitEndpoint, apiKey)
    try {
      return new URL(endpoint).toString()
    } catch {
      return endpoint
    }
  }

  if (!apiKey || !config) return null
  try {
    const origin = new URL(config.endpoint).origin
    return `${origin}/v0/transactions?api-key=${encodeURIComponent(apiKey)}`
  } catch {
    return null
  }
}

async function nftDataRpc<T>(
  config: DataRpcConfig | null,
  method: string,
  params: Record<string, unknown>,
  revalidate = 60,
): Promise<T | null> {
  if (!config) return null

  const response = await fetch(config.endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 'nft-enrichment',
      method,
      params,
    }),
    next: { revalidate },
  })

  if (!response.ok) {
    throw new Error(`NFT data RPC ${method} failed: ${response.status}`)
  }

  const json = await response.json()
  if (json.error) {
    throw new Error(`NFT data RPC ${method} error: ${json.error.message}`)
  }
  return json.result as T
}

async function fetchAsset(
  mint: string,
  config: DataRpcConfig | null,
): Promise<DasAsset | null> {
  return nftDataRpc<DasAsset>(
    config,
    'getAsset',
    {
      id: mint,
      options: { showCollectionMetadata: true },
    },
    300,
  )
}

function pickAssetImage(asset: DasAsset | null): string | null {
  if (!asset) return null
  const link = asset.content?.links?.image
  if (link) return link
  const file = asset.content?.files?.find((item) => item.cdn_uri || item.uri)
  return file?.cdn_uri || file?.uri || null
}

function assetCollectionAddress(asset: DasAsset | null): string | null {
  return (
    asset?.grouping?.find((group) => group.group_key === 'collection')?.group_value ??
    null
  )
}

function rarityApiBase(): string {
  return (
    cleanEnv(process.env.NFT_RARITY_API_BASE) ??
    DEFAULT_RARITY_API_BASE
  ).replace(/\/+$/, '')
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
}

function rarityItemsFromResponse(json: unknown): RarityItem[] {
  const root = asRecord(json)
  const result = asRecord(root?.result)
  const data = asRecord(result?.data) ?? asRecord(root?.data)
  const candidates = [
    data?.items,
    result?.items,
    root?.items,
    Array.isArray(result?.data) ? result?.data : null,
    Array.isArray(root?.data) ? root?.data : null,
  ]
  return (candidates.find(Array.isArray) ?? []) as RarityItem[]
}

function positiveInteger(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 1) return null
  return parsed
}

async function fetchRarityHitForCollection(
  mint: string,
  collection: CollectionDef,
): Promise<RarityHit | null> {
  if (!collection.raritySlug) return null

  const response = await fetch(
    `${rarityApiBase()}/collections/${encodeURIComponent(collection.raritySlug)}/`,
    { next: { revalidate: 3600 } },
  )
  if (!response.ok) return null

  const items = rarityItemsFromResponse(await response.json())
  const item = items.find((candidate) => candidate.mint === mint)
  const rank = positiveInteger(item?.rank)
  if (!item || !rank) return null

  return { collection, item, rank }
}

async function findRarityHit(
  mint: string,
  collection: CollectionDef | undefined,
): Promise<RarityHit | null> {
  const candidates = collection?.raritySlug
    ? [collection]
    : COLLECTIONS.filter((candidate) => candidate.raritySlug)

  for (const candidate of candidates) {
    const hit = await fetchRarityHitForCollection(mint, candidate)
    if (hit) return hit
  }
  return null
}

function signatureFromHistoryItem(value: unknown): string | null {
  if (typeof value === 'string') return value
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0]
  const record = asRecord(value)
  const signature = record?.signature
  return typeof signature === 'string' ? signature : null
}

async function fetchAssetSignatures(
  mint: string,
  config: DataRpcConfig | null,
): Promise<string[]> {
  const result = await nftDataRpc<AssetSignatureResult>(
    config,
    'getSignaturesForAsset',
    { id: mint, page: 1, limit: SALE_SIGNATURE_LIMIT },
    300,
  )
  return (
    result?.items
      ?.map(signatureFromHistoryItem)
      .filter((signature): signature is string => !!signature)
      .slice(0, PARSED_TRANSACTION_LIMIT) ?? []
  )
}

async function fetchParsedTransactions(
  signatures: string[],
  endpoint: string | null,
): Promise<ParsedTransaction[]> {
  if (!endpoint || signatures.length === 0) return []

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transactions: signatures }),
    next: { revalidate: 300 },
  })
  if (!response.ok) return []

  const json = await response.json()
  return Array.isArray(json) ? (json as ParsedTransaction[]) : []
}

function positiveLamports(value: unknown): bigint | null {
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value <= 0) return null
    return BigInt(value)
  }
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null
  const parsed = BigInt(value)
  return parsed > BigInt(0) ? parsed : null
}

function nftEventMatchesMint(tx: ParsedTransaction, mint: string): boolean {
  const nfts = tx.events?.nft?.nfts
  return !nfts?.length || nfts.some((nft) => nft.mint === mint)
}

function salePriceFromDescription(description: string | undefined): string | null {
  const match = description?.match(/(?:for|price)\s+([0-9][0-9,.]*)\s+SOL/i)
  if (!match) return null
  return formatReferenceSol(Number(match[1].replace(/,/g, '')))
}

function salePriceFromParsedTransaction(
  tx: ParsedTransaction,
  mint: string,
): string | null {
  if (tx.transactionError || !nftEventMatchesMint(tx, mint)) return null

  const lamports = positiveLamports(tx.events?.nft?.amount)
  if (lamports) return lamportsToSolString(lamports)

  const type = tx.type ?? ''
  if (type.includes('NFT') || type.includes('SALE')) {
    return salePriceFromDescription(tx.description)
  }
  return null
}

async function fetchLatestSalePrice(
  mint: string,
  config: DataRpcConfig | null,
  transactionEndpoint: string | null,
): Promise<string | null> {
  if (!config || !transactionEndpoint) return null

  const signatures = await fetchAssetSignatures(mint, config)
  const parsed = await fetchParsedTransactions(signatures, transactionEndpoint)

  for (const tx of parsed) {
    const price = salePriceFromParsedTransaction(tx, mint)
    if (price) return price
  }
  return null
}

export async function enrichNftDeposit(
  mint: string,
): Promise<NftDepositEnrichment> {
  const dataRpcConfig = resolveDataRpcConfig()
  const transactionEndpoint = resolveTransactionEndpoint(dataRpcConfig)
  const asset = await fetchAsset(mint, dataRpcConfig)
  const assetCollection = assetCollectionAddress(asset)
  const registryCollection = assetCollection
    ? getCollectionByAddress(assetCollection)
    : undefined
  const [rarityHit, latestSalePrice] = await Promise.all([
    findRarityHit(mint, registryCollection),
    fetchLatestSalePrice(mint, dataRpcConfig, transactionEndpoint),
  ])
  const collection = registryCollection ?? rarityHit?.collection
  const rarityRank = rarityHit?.rank ?? null
  const tier = deriveTierFromRank(rarityRank, collection?.supply)
  const referencePriceSol = latestSalePrice
  const name = asset?.content?.metadata?.name ?? rarityHit?.item.name ?? null
  const image = normalizeDisplayImageUrl(
    pickAssetImage(asset) ?? rarityHit?.item.image,
  )

  return {
    mint,
    name,
    image,
    collectionName: collection?.name ?? null,
    collectionAddress: assetCollection ?? collection?.address ?? null,
    referencePriceSol,
    rarityRank,
    tier,
    rarityUrl: rarityHit?.item.link ?? null,
    dataRpcConfigured: !!dataRpcConfig,
    transactionApiConfigured: !!transactionEndpoint,
    sources: {
      metadata: asset ? 'NFT data RPC' : rarityHit ? 'rarity index' : undefined,
      price: latestSalePrice ? 'latest parsed sale' : undefined,
      rarity: rarityHit ? 'rarity index' : undefined,
      tier: tier === null ? undefined : 'rarity percentile',
    },
  }
}
