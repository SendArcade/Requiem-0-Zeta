import { describe, expect, it } from 'vitest'
import { getCollectionByName } from '@/lib/collections'

describe('collection metadata aliases', () => {
  it('resolves the SMB metadata family to the registered Tensor collection', () => {
    expect(getCollectionByName('Solana Monkey Business')).toMatchObject({
      slug: 'solana-monkey-business',
      tensorSlug: 'solana_monkey_business',
    })
  })
})
