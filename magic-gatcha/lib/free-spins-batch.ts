// Parsing and chunking for batch free-spin awards pasted as CSV.
// Forgiving by design: the text usually comes straight out of a spreadsheet.

import { PublicKey } from '@solana/web3.js'

import { MAX_FREE_SPIN_AWARDS_PER_TX } from '@/lib/nft-gacha/program'

export interface FreeSpinAward {
  user: PublicKey
  spins: number
}

export interface ParsedFreeSpinsCsv {
  /**
   * One entry per wallet. `award_free_spins` SETS the balance, so a duplicate
   * pubkey keeps its last row — the same outcome as sending each row in order.
   */
  awards: FreeSpinAward[]
  /** Human-readable problems, each prefixed with its 1-based line number. */
  errors: string[]
  totalSpins: number
}

/**
 * Parses `pubkey,spins` lines. Accepts comma, semicolon, or tab separators,
 * skips blank lines and an optional header row, trims whitespace and quotes,
 * and collapses duplicate pubkeys so each wallet needs exactly one instruction.
 */
export function parseFreeSpinsCsv(text: string): ParsedFreeSpinsCsv {
  const awards = new Map<string, FreeSpinAward>()
  const errors: string[] = []

  let seenRow = false
  text.split(/\r?\n/).forEach((line, index) => {
    const cells = line
      .split(/[,;\t]/)
      .map((cell) => cell.trim().replace(/^["']|["']$/g, ''))
      .filter((cell) => cell.length > 0)
    if (cells.length === 0) return

    const [first, second] = cells
    const isFirstRow = !seenRow
    seenRow = true
    if (isFirstRow && /^(pubkey|wallet|address|user)$/i.test(first)) return

    const lineNo = index + 1
    if (cells.length !== 2) {
      errors.push(`line ${lineNo}: expected "pubkey, spins", got ${cells.length} column${cells.length === 1 ? '' : 's'}`)
      return
    }

    let user: PublicKey
    try {
      user = new PublicKey(first)
    } catch {
      errors.push(`line ${lineNo}: invalid pubkey "${first}"`)
      return
    }

    if (!/^\d+$/.test(second) || !Number.isSafeInteger(Number(second))) {
      errors.push(`line ${lineNo}: spins must be a whole number (0 revokes), got "${second}"`)
      return
    }

    // Last row wins for duplicates: awards SET the balance, so this matches
    // what sending every row one by one would leave behind.
    awards.set(user.toBase58(), { user, spins: Number(second) })
  })

  const merged = [...awards.values()]
  return {
    awards: merged,
    errors,
    totalSpins: merged.reduce((sum, award) => sum + award.spins, 0),
  }
}

/** Splits awards into transaction-sized groups (10 fit the 1232-byte packet). */
export function chunkFreeSpinAwards(
  awards: readonly FreeSpinAward[],
  size = MAX_FREE_SPIN_AWARDS_PER_TX,
): FreeSpinAward[][] {
  const chunks: FreeSpinAward[][] = []
  for (let start = 0; start < awards.length; start += size) {
    chunks.push(awards.slice(start, start + size))
  }
  return chunks
}

/** Rebuilds CSV text for awards that have not been sent yet, for retry. */
export function freeSpinAwardsToCsv(awards: readonly FreeSpinAward[]): string {
  return awards
    .map((award) => `${award.user.toBase58()},${award.spins}`)
    .join('\n')
}
