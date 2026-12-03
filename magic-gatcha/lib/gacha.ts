// Gacha pack definitions + rarity logic.
// Packs draw from the real, verified collections in the registry, so
// every pull resolves to an actual on-chain NFT (image, traits, owner).

import { COLLECTIONS } from '@/lib/collections'
import type { NftItem } from '@/lib/types'

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary'

export interface GachaPack {
  id: string
  name: string
  /** Collection slugs this pack can pull from. */
  pool: string[]
  accent: string // tailwind text/border accent token
  tagline: string
  image: string
}

export const PACKS: GachaPack[] = [
  {
    id: 'vault',
    name: 'CX-13 Bahamut Blitz Pack',
    pool: COLLECTIONS.map((collection) => collection.slug),
    accent: 'primary',
    tagline: 'Official Beyblade X Starter Pack with BK1-50I ratchet and bit.',
    image: '/brand/packs/cx-13-bahamut-blitz.webp',
  },
]

export function getPack(id: string): GachaPack | undefined {
  return PACKS.find((p) => p.id === id)
}

/** Accent tokens cycled across tenant packs; index 0 keeps today's look. */
const PACK_ACCENTS = ['primary', 'buy', 'legendary'] as const

export function packAccent(index: number): string {
  return PACK_ACCENTS[index % PACK_ACCENTS.length]
}

/** Placeholder title until the tenant's on-chain name loads (or it is empty). */
export function defaultPackName(nonce: string, index: number): string {
  return index === 0 ? 'CX-13 Bahamut Blitz Pack' : `Pack #${nonce}`
}

// Contract odds in basis points: [5500, 2500, 1800, 200].
export const RARITY_ODDS: Record<Rarity, number> = {
  common: 0.55,
  rare: 0.25,
  epic: 0.18,
  legendary: 0.02,
}

const TIER_TO_RARITY = ['common', 'rare', 'epic', 'legendary'] as const

export function rarityFromTier(tier: number): Rarity {
  return TIER_TO_RARITY[tier] ?? 'common'
}

export const RARITY_META: Record<
  Rarity,
  { label: string; token: string; glow: string }
> = {
  common: { label: 'Common', token: 'var(--muted-foreground)', glow: 'oklch(0.7 0.01 264)' },
  rare: { label: 'Rare', token: 'var(--primary)', glow: 'oklch(0.82 0.13 216)' },
  epic: { label: 'Epic', token: 'oklch(0.62 0.22 305)', glow: 'oklch(0.62 0.22 305)' },
  legendary: { label: 'Legendary', token: 'oklch(0.82 0.16 80)', glow: 'oklch(0.82 0.16 80)' },
}

export interface GachaResult {
  pack: string
  tier: Rarity
  value: number // SOL value of the pull
  collection?: {
    slug: string
    name: string
    address?: string
    tensorSlug?: string
  }
  nft: NftItem
  mint: string
  ticket?: string
  signature?: string
  explorerUrl?: string
  deliveryStatus?: 'scheduled' | 'delivered'
}

// Validate that every pack references a real collection at module load.
export const VALID_PACKS = PACKS.filter((p) =>
  p.pool.every((slug) => COLLECTIONS.some((c) => c.slug === slug)),
)

/** One attempt of a turbo open, as shown in the batched resolution view. */
export interface TurboAttemptOutcome {
  index: number
  /** 'deliver' ships the NFT; 'buyback' pays its value out instantly. */
  kind: 'deliver' | 'buyback'
  tier: Rarity
  /** The sampled prize — delivered, or the one that priced the buyback. */
  result: GachaResult | null
  /** SOL paid out instantly; 0 for delivered attempts. */
  payoutSol: number
}

/** A settled turbo open: every attempt's outcome, known atomically at settle. */
export interface TurboOpenOutcome {
  attempts: TurboAttemptOutcome[]
  /** Tier threshold chosen at open; 0 keeps every pull. */
  keepTier: number
  keptCount: number
  totalPayoutSol: number
  totalPaidSol: number
  ticket: string
  signature?: string
  explorerUrl?: string
}

const TURBO_SHARE_RARITY_SCORE: Record<Rarity, number> = {
  common: 0,
  rare: 1,
  epic: 2,
  legendary: 3,
}

/** Pick the most share-worthy NFT the user kept from a settled Turbo batch. */
export function bestTurboShareResult(
  outcome: TurboOpenOutcome,
): GachaResult | null {
  let best: GachaResult | null = null
  let bestRarityScore = -1
  let bestValue = -1

  for (const attempt of outcome.attempts) {
    if (attempt.kind !== 'deliver' || !attempt.result) continue
    const rarityScore = TURBO_SHARE_RARITY_SCORE[attempt.tier]
    const value = Number.isFinite(attempt.result.value)
      ? attempt.result.value
      : 0
    if (
      rarityScore > bestRarityScore ||
      (rarityScore === bestRarityScore && value > bestValue)
    ) {
      best = attempt.result
      bestRarityScore = rarityScore
      bestValue = value
    }
  }

  return best
}
