import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import {
  mergeDirectPrizeCandidates,
  ownedNftMintsFromParsedTokenAccounts,
} from './route'

const MINT_A = 'AkSJLdFKveKpSvnF1Vc3EMJfFbSVdQmUKqediTKVqXnA'
const MINT_B = 'GLAkmKFDLim5v7ADgtshNHZnB4yAmaHQxi4GvmazpoPw'
const OWNER = '11111111111111111111111111111111'

function tokenAccount(
  mint: string,
  amount: string,
  decimals: number,
) {
  return {
    account: {
      data: {
        parsed: {
          type: 'account',
          info: { mint, tokenAmount: { amount, decimals } },
        },
      },
    },
  }
}

describe('profile direct ownership fallback', () => {
  it('keeps only one-of-one token holdings as NFT candidates', () => {
    expect(ownedNftMintsFromParsedTokenAccounts([
      tokenAccount(MINT_A, '1', 0),
      tokenAccount(MINT_B, '2', 0),
      tokenAccount(OWNER, '1', 9),
    ])).toEqual([MINT_A])
  })

  it('adds a missing DAS mint for prize-record buyback checks without duplicating indexed assets', () => {
    const candidates = mergeDirectPrizeCandidates(
      [{ id: MINT_A }],
      [],
      [MINT_A, MINT_B],
      OWNER,
    )

    expect(candidates).toHaveLength(1)
    expect(candidates[0]).toMatchObject({
      id: MINT_B,
      owner: OWNER,
      collectionSlug: 'gacha-prizes',
      collectionName: 'Pack Prizes',
      image: null,
    })
  })
})
