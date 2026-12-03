import { Keypair } from '@solana/web3.js'
import { describe, expect, it } from 'vitest'

import {
  chunkFreeSpinAwards,
  freeSpinAwardsToCsv,
  parseFreeSpinsCsv,
} from '@/lib/free-spins-batch'
import { MAX_FREE_SPIN_AWARDS_PER_TX } from '@/lib/nft-gacha/program'

const wallet = () => Keypair.generate().publicKey

describe('free spins CSV parsing', () => {
  it('parses rows with mixed separators, header, quotes and blanks', () => {
    const [a, b, c] = [wallet(), wallet(), wallet()]
    const text = [
      'pubkey,spins',
      `${a.toBase58()},3`,
      '',
      `  "${b.toBase58()}" ;\t2  `,
      `${c.toBase58()}\t5`,
    ].join('\n')

    const parsed = parseFreeSpinsCsv(text)
    expect(parsed.errors).toEqual([])
    expect(parsed.awards.map((award) => [award.user.toBase58(), award.spins])).toEqual([
      [a.toBase58(), 3],
      [b.toBase58(), 2],
      [c.toBase58(), 5],
    ])
    expect(parsed.totalSpins).toBe(10)
  })

  it('skips a header preceded by blank lines', () => {
    const a = wallet()
    const parsed = parseFreeSpinsCsv(`\n\nwallet,spins\n${a.toBase58()},2`)
    expect(parsed.errors).toEqual([])
    expect(parsed.awards).toEqual([{ user: a, spins: 2 }])
  })

  it('keeps the last row for duplicate wallets, matching set semantics', () => {
    const a = wallet()
    const parsed = parseFreeSpinsCsv(`${a.toBase58()},2\n${a.toBase58()},3`)
    expect(parsed.awards).toHaveLength(1)
    expect(parsed.awards[0].spins).toBe(3)
  })

  it('reports line-numbered errors without dropping valid rows', () => {
    const a = wallet()
    const parsed = parseFreeSpinsCsv(
      [
        `${a.toBase58()},1`,
        'not-a-pubkey,2',
        `${wallet().toBase58()},zero`,
        `${wallet().toBase58()},1,extra`,
      ].join('\n'),
    )
    expect(parsed.awards.map((award) => award.user.toBase58())).toEqual([
      a.toBase58(),
    ])
    expect(parsed.errors).toEqual([
      'line 2: invalid pubkey "not-a-pubkey"',
      'line 3: spins must be a whole number (0 revokes), got "zero"',
      'line 4: expected "pubkey, spins", got 3 columns',
    ])
  })

  it('accepts zero rows as bulk revocations', () => {
    const a = wallet()
    const parsed = parseFreeSpinsCsv(`${a.toBase58()},0`)
    expect(parsed.errors).toEqual([])
    expect(parsed.awards).toEqual([{ user: a, spins: 0 }])
    expect(parsed.totalSpins).toBe(0)
  })

  it('chunks awards to the transaction limit and round-trips to CSV', () => {
    const parsed = parseFreeSpinsCsv(
      Array.from({ length: 23 }, () => `${wallet().toBase58()},1`).join('\n'),
    )
    const chunks = chunkFreeSpinAwards(parsed.awards)
    expect(chunks.map((chunk) => chunk.length)).toEqual([
      MAX_FREE_SPIN_AWARDS_PER_TX,
      MAX_FREE_SPIN_AWARDS_PER_TX,
      3,
    ])

    const rest = chunks.slice(1).flat()
    const reparsed = parseFreeSpinsCsv(freeSpinAwardsToCsv(rest))
    expect(reparsed.errors).toEqual([])
    expect(reparsed.awards.map((award) => award.user.toBase58())).toEqual(
      rest.map((award) => award.user.toBase58()),
    )
  })
})
