import 'server-only'

import { Connection, PublicKey } from '@solana/web3.js'
import type { NftMetadataCandidate } from '@/lib/nft-display-metadata'
import {
  decodeMetaplexMetadata,
  jsonAttributesField,
  jsonCollectionName,
  jsonImageField,
  jsonStringField,
  normalizeNftUri,
  parseJsonDataUri,
  resolveMetadataImage,
} from '@/lib/nft-metadata'

export interface OnChainMetadata extends NftMetadataCandidate {
  name: string | null
  symbol: string | null
  image: string | null
  uri: string | null
  collectionAddress: string | null
  collectionVerified: boolean
  collectionName: string | null
  attributes: { trait_type: string; value: string | number }[]
}

const TOKEN_METADATA_PROGRAM_ID = new PublicKey(
  'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s',
)
const METADATA_REVALIDATE_SECONDS = 86_400

function metadataPda(mint: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from('metadata'), TOKEN_METADATA_PROGRAM_ID.toBuffer(), mint.toBuffer()],
    TOKEN_METADATA_PROGRAM_ID,
  )[0]
}

interface MetadataJsonResult {
  value: unknown
  baseUrl: string | null
}

async function fetchMetadataJson(uri: string | null): Promise<MetadataJsonResult> {
  const normalized = normalizeNftUri(uri)
  if (!normalized) return { value: null, baseUrl: null }
  if (normalized.startsWith('data:')) {
    return { value: parseJsonDataUri(normalized), baseUrl: null }
  }
  if (!/^https?:\/\//.test(normalized)) return { value: null, baseUrl: null }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 3000)
  try {
    const response = await fetch(normalized, {
      signal: controller.signal,
      next: { revalidate: METADATA_REVALIDATE_SECONDS },
    })
    if (!response.ok) return { value: null, baseUrl: normalized }
    return { value: await response.json(), baseUrl: response.url || normalized }
  } catch {
    return { value: null, baseUrl: normalized }
  } finally {
    clearTimeout(timeout)
  }
}

export async function fetchOnChainMetadata(
  connection: Connection,
  mint: PublicKey,
): Promise<OnChainMetadata | null> {
  const account = await connection.getAccountInfo(metadataPda(mint), 'confirmed')
  if (!account) return null
  const base = decodeMetaplexMetadata(account.data)
  if (!base) return null
  const json = await fetchMetadataJson(base.uri)

  return {
    name: jsonStringField(json.value, 'name') || base.name,
    symbol: jsonStringField(json.value, 'symbol') || base.symbol,
    image: resolveMetadataImage(jsonImageField(json.value), json.baseUrl),
    uri: base.uri,
    collectionAddress: base.collectionAddress,
    collectionVerified: !!base.collectionAddress,
    collectionName: jsonCollectionName(json.value),
    attributes: jsonAttributesField(json.value),
  }
}
