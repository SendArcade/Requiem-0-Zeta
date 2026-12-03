import { LAMPORTS_PER_SOL } from '@solana/web3.js'

import type { Rarity } from '@/lib/gacha'
import type { ConfigAccount } from '@/lib/nft-gacha/program'

export interface GachaConfigView {
  name: string
  priceSol: number
  odds: Record<Rarity, number>
  buybackPct: number
  buybackPaused: boolean
  /** Admin halted the machine (`config.paused`). */
  paused: boolean
  /**
   * A rip would fail on-chain for lack of stock: nothing left to reserve, or
   * the common bucket is empty (the down-only cascade requires it).
   */
  soldOut: boolean
}

export type GachaConfigViews = Record<string, GachaConfigView>

export function gachaConfigView(
  config: ConfigAccount,
  commonBucketLen: number,
): GachaConfigView {
  return {
    name: config.name,
    priceSol: Number(config.priceLamports.toString()) / LAMPORTS_PER_SOL,
    odds: {
      common: (config.tierOdds[0] ?? 0) / 10_000,
      rare: (config.tierOdds[1] ?? 0) / 10_000,
      epic: (config.tierOdds[2] ?? 0) / 10_000,
      legendary: (config.tierOdds[3] ?? 0) / 10_000,
    },
    buybackPct: config.buybackBps / 100,
    buybackPaused: config.buybackPaused,
    paused: config.paused,
    soldOut:
      config.totalInventory.lte(config.inFlight) || commonBucketLen === 0,
  }
}
