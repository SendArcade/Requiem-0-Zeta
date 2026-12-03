export interface NftItem {
  id: string
  name: string
  image: string | null
  price: number
  listed: boolean
  rank: number
  owner: string | null
  compressed: boolean
  attributes: { trait_type: string; value: string | number }[]
}

export type GachaBuybackStatus = 'available' | 'expired' | 'paused' | 'disabled'

export interface GachaBuyback {
  value: number
  referencePrice: number
  buybackPct: number
  /** Zero-based prize tier: common, rare, epic, legendary. */
  tier: number
  /** Config PDA of the tenant holding this prize record. */
  config: string
  /**
   * Unix seconds of the delivery this offer belongs to. Identifies the
   * delivery: a re-won prize carries a strictly newer timestamp.
   */
  lastDelivered: number
  /** Last Unix second in which the on-chain program accepts the buyback. */
  expiresAt?: number
  /** Optional for compatibility with profile responses cached before this field existed. */
  status?: GachaBuybackStatus
}

export interface OwnedNftItem extends NftItem {
  collectionSlug: string
  collectionName: string
  /** Present for every wallet-held prize record, including expired offers. */
  gachaBuyback?: GachaBuyback
}

export interface OwnedNftsResponse {
  owner: string
  items: OwnedNftItem[]
  counts: { slug: string; name: string; count: number }[]
  total: number
}

export interface CollectionSummary {
  slug: string
  name: string
  address: string
  image: string | null
  verified: boolean
  supply: number
  floor: number
  sellNow: number
  volume24h: number
  volumeAll: number
  totalVolume: number
  marketCap: number
  sales24h: number
  priceDelta24h: number
  change24h: number
  listed: number
  listedPct: number
}

export interface CollectionDetail extends CollectionSummary {
  twitter?: string
  website?: string
  topTraits: { trait_type: string; values: { value: string; count: number }[] }[]
}

export interface ItemsResponse {
  items: NftItem[]
  page: number
  total: number
  hasMore: boolean
}
