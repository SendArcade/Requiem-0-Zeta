import { describe, expect, it } from 'vitest'
import { tensorUrlForResult } from '@/lib/tensor'

const mint = 'DZqz5hA5KPPghbAHMQFotCPNyMtCC8rfZw5Y8crKZWRG'

describe('Tensor NFT links', () => {
  it('links an NFT to its exact Tensor collection', () => {
    expect(
      tensorUrlForResult({
        collection: {
          slug: 'solana-monkey-business',
          name: 'SMB Gen2',
          tensorSlug: 'solana_monkey_business',
        },
        mint,
      }),
    ).toBe('https://www.tensor.trade/trade/solana_monkey_business')
  })

  it('falls back to the NFT page when no Tensor slug is known', () => {
    expect(
      tensorUrlForResult({
        collection: { slug: 'solamas', name: 'Solamas' },
        mint,
      }),
    ).toBe(`https://www.tensor.trade/item/${mint}`)
  })

  it('links scheduled deliveries and rejects invalid marketplace data', () => {
    expect(
      tensorUrlForResult({
        collection: {
          slug: 'smb',
          name: 'SMB Gen2',
          tensorSlug: 'solana_monkey_business',
        },
        mint,
      }),
    ).toBe('https://www.tensor.trade/trade/solana_monkey_business')
    expect(
      tensorUrlForResult({
        mint: 'not-a-solana-address',
      }),
    ).toBeNull()
  })
})
