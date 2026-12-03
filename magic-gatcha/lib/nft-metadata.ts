import { PublicKey } from '@solana/web3.js'

import { normalizeDisplayImageUrl } from '@/lib/image-proxy'
import type { NftMetadataCandidate } from '@/lib/nft-display-metadata'

export interface DecodedMetaplexMetadata extends NftMetadataCandidate {
  name: string | null
  symbol: string | null
  image: null
  uri: string | null
  collectionAddress: string | null
  collectionVerified: boolean
  collectionName: null
  attributes: []
}

function readU32Le(data: Uint8Array, offset: number): number {
  return (
    data[offset] |
    (data[offset + 1] << 8) |
    (data[offset + 2] << 16) |
    (data[offset + 3] << 24)
  ) >>> 0
}

export function trimMetadataString(value: string): string {
  return value.replace(/\0+$/g, '').trim()
}

function readMetadataString(
  data: Uint8Array,
  offset: number,
): { value: string; offset: number } | null {
  if (offset + 4 > data.length) return null
  const length = readU32Le(data, offset)
  const start = offset + 4
  const end = start + length
  if (end > data.length) return null
  return {
    value: trimMetadataString(
      new TextDecoder().decode(data.subarray(start, end)),
    ),
    offset: end,
  }
}

function decodeMetadataCollection(
  data: Uint8Array,
  startOffset: number,
): { address: string | null; verified: boolean } {
  try {
    let offset = startOffset
    if (offset + 2 > data.length) return { address: null, verified: false }
    offset += 2

    if (offset >= data.length) return { address: null, verified: false }
    if (data[offset] === 1) {
      offset += 1
      if (offset + 4 > data.length) return { address: null, verified: false }
      const creatorCount = readU32Le(data, offset)
      offset += 4 + creatorCount * 34
    } else {
      offset += 1
    }

    if (offset + 2 > data.length) return { address: null, verified: false }
    offset += 2
    if (offset >= data.length) return { address: null, verified: false }
    offset += data[offset] === 1 ? 2 : 1
    if (offset >= data.length) return { address: null, verified: false }
    offset += data[offset] === 1 ? 2 : 1
    if (offset >= data.length || data[offset] !== 1) {
      return { address: null, verified: false }
    }
    offset += 1
    if (offset + 33 > data.length) return { address: null, verified: false }

    return {
      verified: data[offset] === 1,
      address: new PublicKey(data.subarray(offset + 1, offset + 33)).toBase58(),
    }
  } catch {
    return { address: null, verified: false }
  }
}

export function decodeMetaplexMetadata(
  data: Uint8Array,
): DecodedMetaplexMetadata | null {
  let offset = 1 + 32 + 32
  const name = readMetadataString(data, offset)
  if (!name) return null
  offset = name.offset
  const symbol = readMetadataString(data, offset)
  if (!symbol) return null
  offset = symbol.offset
  const uri = readMetadataString(data, offset)
  if (!uri) return null
  const collection = decodeMetadataCollection(data, uri.offset)

  return {
    name: name.value || null,
    symbol: symbol.value || null,
    image: null,
    uri: uri.value || null,
    collectionAddress: collection.address,
    collectionVerified: collection.verified,
    collectionName: null,
    attributes: [],
  }
}

export function normalizeNftUri(value: string | null | undefined): string | null {
  const uri = trimMetadataString(value ?? '')
  if (!uri) return null
  if (uri.startsWith('ipfs://ipfs/')) {
    return `https://ipfs.io/ipfs/${uri.slice('ipfs://ipfs/'.length)}`
  }
  if (uri.startsWith('ipfs://')) {
    return `https://ipfs.io/ipfs/${uri.slice('ipfs://'.length)}`
  }
  if (uri.startsWith('ar://')) {
    return `https://arweave.net/${uri.slice('ar://'.length)}`
  }
  return uri
}

export function parseJsonDataUri(uri: string): unknown | null {
  const commaIndex = uri.indexOf(',')
  if (!uri.startsWith('data:') || commaIndex === -1) return null

  try {
    const metadata = uri.slice(0, commaIndex)
    const payload = uri.slice(commaIndex + 1)
    const text = metadata.includes(';base64')
      ? new TextDecoder().decode(Uint8Array.from(atob(payload), (char) => char.charCodeAt(0)))
      : decodeURIComponent(payload)
    return JSON.parse(text)
  } catch {
    return null
  }
}

export function jsonStringField(value: unknown, key: string): string | null {
  if (!value || typeof value !== 'object') return null
  const field = (value as Record<string, unknown>)[key]
  return typeof field === 'string' ? field.trim() || null : null
}

export function jsonCollectionName(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null
  const collection = (value as Record<string, unknown>).collection
  if (typeof collection === 'string') return collection.trim() || null
  return jsonStringField(collection, 'name')
}

export function jsonImageField(value: unknown): string | null {
  const direct = jsonStringField(value, 'image') ?? jsonStringField(value, 'image_url')
  if (direct) return direct
  const properties = value && typeof value === 'object'
    ? (value as Record<string, unknown>).properties
    : null
  const files = properties && typeof properties === 'object'
    ? (properties as Record<string, unknown>).files
    : null
  if (!Array.isArray(files)) return null

  for (const file of files) {
    const uri = jsonStringField(file, 'uri')
    if (uri) return uri
  }
  return null
}

export function jsonAttributesField(
  value: unknown,
): { trait_type: string; value: string | number }[] {
  const attributes = value && typeof value === 'object'
    ? (value as Record<string, unknown>).attributes
    : null
  if (!Array.isArray(attributes)) return []

  return attributes.flatMap((attribute) => {
    if (!attribute || typeof attribute !== 'object') return []
    const record = attribute as Record<string, unknown>
    const trait = record.trait_type ?? record.traitType ?? record.type
    const traitValue = record.value
    if (typeof trait !== 'string') return []
    if (typeof traitValue !== 'string' && typeof traitValue !== 'number') return []
    return [{ trait_type: trait, value: traitValue }]
  })
}

export function resolveMetadataImage(
  value: string | null,
  baseUrl: string | null,
): string | null {
  if (!value) return null
  if (/^(?:https?:|ipfs:|ar:|data:|blob:|\/)/.test(value)) {
    return normalizeDisplayImageUrl(value)
  }
  const normalizedBase = normalizeNftUri(baseUrl)
  if (!normalizedBase) return normalizeDisplayImageUrl(value)
  try {
    return normalizeDisplayImageUrl(new URL(value, normalizedBase).toString())
  } catch {
    return normalizeDisplayImageUrl(value)
  }
}
