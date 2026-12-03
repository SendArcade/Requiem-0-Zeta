import { describe, expect, it } from 'vitest'

import { resolveNftDisplayMetadata } from './nft-display-metadata'

describe('resolveNftDisplayMetadata', () => {
  it('uses a fresh R2 record for hydrated display fields', () => {
    expect(resolveNftDisplayMetadata({
      onChain: {
        name: 'Live name',
        symbol: 'LIVE',
        image: '/live.png',
        uri: 'https://metadata.example/live.json',
        collectionAddress: 'collection',
        collectionVerified: true,
        attributes: [{ trait_type: 'Color', value: 'Blue' }],
      },
      cached: {
        name: 'Cached name',
        symbol: 'CACHE',
        image: '/cached.png',
        metadataUri: 'https://metadata.example/cached.json',
        cacheStatus: 'HIT',
        cachedAt: '2026-08-13T00:00:00.000Z',
      },
    })).toMatchObject({
      name: 'Cached name',
      symbol: 'CACHE',
      image: '/cached.png',
      uri: 'https://metadata.example/live.json',
      collectionAddress: 'collection',
      collectionVerified: true,
      attributes: [{ trait_type: 'Color', value: 'Blue' }],
      cacheStatus: 'HIT',
      cachedAt: '2026-08-13T00:00:00.000Z',
    })
  })

  it('puts stale R2 fields behind live metadata and DAS recovery', () => {
    expect(resolveNftDisplayMetadata({
      onChain: { name: 'Live name', symbol: 'LIVE', image: null },
      cached: {
        name: 'Stale name',
        symbol: 'STALE',
        image: '/stale.png',
        metadataUri: 'https://metadata.example/stale.json',
        cacheStatus: 'STALE',
      },
      das: {
        name: 'DAS name',
        symbol: 'DAS',
        image: '/das.png',
        uri: 'https://metadata.example/das.json',
      },
    })).toMatchObject({
      name: 'Live name',
      symbol: 'LIVE',
      image: '/das.png',
      uri: 'https://metadata.example/das.json',
      cacheStatus: 'STALE',
    })
  })

  it('prefers proxy-normalized DAS media over a raw on-chain image fallback', () => {
    expect(resolveNftDisplayMetadata({
      onChain: { image: 'https://dead-origin.example/image.png' },
      cached: {
        name: 'Image-null cached NFT',
        image: null,
        cacheStatus: 'HIT',
      },
      das: { image: '/api/image-proxy?url=healthy' },
    })).toMatchObject({
      image: '/api/image-proxy?url=healthy',
    })
  })

  it('uses stale R2 as a last resort when no live source has a field', () => {
    expect(resolveNftDisplayMetadata({
      cached: {
        name: 'Stale name',
        image: '/stale.png',
        cacheStatus: 'STALE',
      },
    })).toMatchObject({ name: 'Stale name', image: '/stale.png' })
  })

  it('prefers live on-chain/JSON identity when there is no R2 record', () => {
    expect(resolveNftDisplayMetadata({
      onChain: { name: 'Live name', symbol: 'LIVE' },
      das: { name: 'DAS name', symbol: 'DAS' },
    })).toMatchObject({ name: 'Live name', symbol: 'LIVE' })
  })
})
