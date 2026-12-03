import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  fetchCachedNftMetadata,
  parseCachedNftMetadata,
} from './nft-cache-client'

afterEach(() => {
  delete process.env.NFT_CACHE_API_URL
  delete process.env.NFT_CACHE_CLUSTER
  vi.restoreAllMocks()
})

describe('parseCachedNftMetadata', () => {
  it('preserves cache freshness and image retry details', () => {
    expect(parseCachedNftMetadata({
      mint: 'mint',
      name: ' NFT ',
      symbol: ' NFT ',
      metadataUri: 'https://metadata.example/nft.json',
      image: '/cached.png',
      cacheStatus: 'STALE',
      cachedAt: '2026-08-13T00:00:00.000Z',
      imageError: {
        code: 'NFT_IMAGE_NOT_FOUND',
        retryable: true,
        retryAt: '2026-08-13T01:00:00.000Z',
      },
    })).toMatchObject({
      name: 'NFT',
      symbol: 'NFT',
      cacheStatus: 'STALE',
      cachedAt: '2026-08-13T00:00:00.000Z',
      imageError: { code: 'NFT_IMAGE_NOT_FOUND', retryable: true },
    })
  })

  it('uses the single-record response header as the cache status', () => {
    expect(parseCachedNftMetadata({
      mint: 'mint',
      name: 'NFT',
      metadataUri: 'https://metadata.example/nft.json',
    }, 'HIT')).toMatchObject({ cacheStatus: 'HIT' })
  })

  it('forwards the gacha config so an uncached winner can be populated safely', async () => {
    process.env.NFT_CACHE_API_URL = 'https://cache.example'
    process.env.NFT_CACHE_CLUSTER = 'mainnet'
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      Response.json({
        mint: 'winner-mint',
        name: 'Winner',
        metadataUri: 'https://metadata.example/winner.json',
      }, { headers: { 'X-Nft-Cache': 'MISS' } }),
    )

    await expect(fetchCachedNftMetadata('winner-mint', 'gacha-config')).resolves
      .toMatchObject({ mint: 'winner-mint', cacheStatus: 'MISS' })
    expect(fetchMock).toHaveBeenCalledWith(
      new URL(
        'https://cache.example/v1/nfts/winner-mint?cluster=mainnet&config=gacha-config',
      ),
      { cache: 'no-store' },
    )
  })
})
