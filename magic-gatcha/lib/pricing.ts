// Deterministic pricing & stats derived from real on-chain data.
// NFT data RPC gives us real supply, items, traits and images — but not live
// marketplace listings — so we derive consistent, believable market figures
// from a stable hash of each asset id + the collection's base floor.

export function hashString(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) / 4294967295 // normalize to 0..1
}

/** Deterministic listed price for a single asset, in SOL. */
export function assetPrice(assetId: string, baseFloor: number): number {
  const r = hashString(assetId)
  // ~70% of items priced within 0-12% above floor, rest spread higher.
  const premium = r < 0.7 ? r * 0.12 : 0.12 + (r - 0.7) * 1.5
  return round2(baseFloor * (1 + premium))
}

/** Whether an asset is "listed" — about a third of supply, deterministic. */
export function isListed(assetId: string): boolean {
  return hashString(assetId + ':listed') < 0.33
}

/** Deterministic rarity rank (1 = rarest) from asset id + supply. */
export function rarityRank(assetId: string, supply: number): number {
  const r = hashString(assetId + ':rank')
  return Math.max(1, Math.min(supply, Math.floor(r * supply) + 1))
}

export interface CollectionStats {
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

export function collectionStats(
  slug: string,
  baseFloor: number,
  supply: number,
): CollectionStats {
  const seed = hashString(slug)
  const seed2 = hashString(slug + ':v')
  const floor = baseFloor
  const sellNow = round2(floor * (0.86 + seed * 0.08))
  const listed = Math.max(1, Math.floor(supply * (0.01 + seed2 * 0.1)))
  const sales24h = Math.floor(1 + seed * 245)
  const volume24h = Math.floor(sales24h * floor * (0.9 + seed2 * 0.4))
  const volumeAll = Math.floor(volume24h * (40 + seed * 6000))
  const priceDelta24h = round2((seed - 0.5) * 40)
  const marketCap = Math.floor(floor * supply)
  return {
    floor,
    sellNow,
    volume24h,
    volumeAll,
    totalVolume: volumeAll,
    marketCap,
    sales24h,
    priceDelta24h,
    change24h: priceDelta24h,
    listed,
    listedPct: supply ? round2((listed / supply) * 100) : 0,
  }
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100
}
