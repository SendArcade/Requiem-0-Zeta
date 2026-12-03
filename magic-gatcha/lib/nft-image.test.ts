import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  nftImageSrcSet,
  nftImageVariantUrl,
  preloadNftImage,
} from '@/lib/nft-image'

const HASH = 'a'.repeat(64)
const IMAGE = `https://das.magicblock.app/v1/images/${HASH}/card`

afterEach(() => vi.unstubAllGlobals())

describe('managed NFT images', () => {
  it('switches only content-addressed image variants', () => {
    expect(nftImageVariantUrl(IMAGE, 'reveal')).toBe(
      `https://das.magicblock.app/v1/images/${HASH}/reveal`,
    )
    expect(nftImageVariantUrl(`/v1/images/${HASH}/card`, 'thumb')).toBe(
      `/v1/images/${HASH}/thumb`,
    )
    expect(nftImageVariantUrl('https://images.example/nft.png', 'thumb')).toBe(
      'https://images.example/nft.png',
    )
  })

  it('builds a bounded responsive source set for managed images', () => {
    expect(nftImageSrcSet(IMAGE)).toBe([
      `https://das.magicblock.app/v1/images/${HASH}/thumb 128w`,
      `https://das.magicblock.app/v1/images/${HASH}/card 512w`,
      `https://das.magicblock.app/v1/images/${HASH}/large 1024w`,
    ].join(', '))
    expect(nftImageSrcSet('https://images.example/nft.png')).toBeUndefined()
  })

  it('starts and decodes the requested reveal variant', async () => {
    const decode = vi.fn().mockResolvedValue(undefined)
    const images: { decoding: string; src: string }[] = []
    class FakeImage {
      decoding = ''
      src = ''
      decode = decode

      constructor() {
        images.push(this)
      }
    }
    vi.stubGlobal('Image', FakeImage)

    await preloadNftImage(IMAGE, 'reveal')

    expect(images).toHaveLength(1)
    expect(images[0]).toMatchObject({
      decoding: 'async',
      src: `https://das.magicblock.app/v1/images/${HASH}/reveal`,
    })
    expect(decode).toHaveBeenCalledOnce()
  })
})
