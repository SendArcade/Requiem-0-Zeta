import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { getAsset, getAssetBatch, pickImage } = vi.hoisted(() => ({
  getAsset: vi.fn(),
  getAssetBatch: vi.fn(),
  pickImage: vi.fn((asset: { id: string }): string | null => `/images/${asset.id}`),
}))

vi.mock('@/lib/nft-data-rpc', () => ({ getAsset, getAssetBatch, pickImage }))

import {
  fetchInventoryMetadata as fetchInventoryMetadataForConfig,
  INVENTORY_METADATA_CACHE_SECONDS,
} from './metadata'

const CONFIG = '11111111111111111111111111111111'

function fetchInventoryMetadata(mints: string[]) {
  return fetchInventoryMetadataForConfig(mints, CONFIG)
}

function backendResponse(nfts: unknown[]) {
  return Response.json({ cluster: 'mainnet', nfts, errors: [] })
}

describe('fetchInventoryMetadata', () => {
  beforeEach(() => {
    getAsset.mockReset()
    getAssetBatch.mockReset()
    pickImage.mockClear()
    delete process.env.NFT_CACHE_API_URL
    delete process.env.NFT_CACHE_CLUSTER
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('hydrates the inventory through one stable, shared batch lookup', async () => {
    getAssetBatch.mockResolvedValue([
      {
        id: 'mint-b',
        grouping: [{ group_key: 'collection', group_value: 'collection-key' }],
        content: {
          json_uri: 'https://metadata.example/b.json',
          metadata: { name: ' NFT B ' },
        },
      },
      { id: 'mint-a', content: { metadata: { name: 'NFT A' } } },
      null,
    ])

    await expect(fetchInventoryMetadata(['mint-b', 'mint-a'])).resolves.toEqual({
      'mint-a': {
        name: 'NFT A',
        symbol: null,
        image: '/images/mint-a',
        uri: null,
        collectionAddress: null,
        collectionVerified: false,
        collectionName: null,
      },
      'mint-b': {
        name: 'NFT B',
        symbol: null,
        image: '/images/mint-b',
        uri: 'https://metadata.example/b.json',
        collectionAddress: 'collection-key',
        collectionVerified: true,
        collectionName: null,
      },
    })
    expect(getAssetBatch).toHaveBeenCalledWith(
      ['mint-a', 'mint-b'],
      INVENTORY_METADATA_CACHE_SECONDS,
    )
  })

  it('keeps the chain snapshot available when metadata lookup fails', async () => {
    getAssetBatch.mockRejectedValue(new Error('metadata provider unavailable'))
    getAsset.mockRejectedValue(new Error('metadata provider unavailable'))

    await expect(fetchInventoryMetadata(['mint-a'])).resolves.toEqual({})
  })

  it('falls back to individually cached assets when batching is unavailable', async () => {
    getAssetBatch.mockRejectedValue(new Error('batch unsupported'))
    getAsset.mockImplementation(async (mint: string) => ({
      id: mint,
      content: { metadata: { name: mint.toUpperCase() } },
    }))

    await expect(fetchInventoryMetadata(['mint-b', 'mint-a'])).resolves.toEqual({
      'mint-a': expect.objectContaining({ name: 'MINT-A' }),
      'mint-b': expect.objectContaining({ name: 'MINT-B' }),
    })
    expect(getAsset).toHaveBeenCalledTimes(2)
    expect(getAsset).toHaveBeenCalledWith(
      'mint-a',
      INVENTORY_METADATA_CACHE_SECONDS,
    )
  })

  it('resolves the complete inventory from R2 before consulting DAS', async () => {
    process.env.NFT_CACHE_API_URL = 'http://127.0.0.1:8787'
    process.env.NFT_CACHE_CLUSTER = 'mainnet'
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      backendResponse([
        {
          mint: 'mint-a',
          name: 'Backend NFT A',
          symbol: 'BACK',
          metadataUri: 'https://metadata.example/a.json',
          image: 'http://127.0.0.1:8787/v1/nfts/mint-a/image?cluster=mainnet',
        },
        {
          mint: 'mint-b',
          name: 'Backend NFT B',
          symbol: 'BACK',
          metadataUri: 'https://metadata.example/b.json',
          image: 'http://127.0.0.1:8787/v1/nfts/mint-b/image?cluster=mainnet',
        },
      ]),
    )

    await expect(fetchInventoryMetadata(['mint-b', 'mint-a', 'mint-a'])).resolves.toEqual({
      'mint-a': {
        name: 'Backend NFT A',
        symbol: 'BACK',
        image: 'http://127.0.0.1:8787/v1/nfts/mint-a/image?cluster=mainnet',
        uri: 'https://metadata.example/a.json',
        collectionAddress: null,
        collectionVerified: false,
        collectionName: null,
      },
      'mint-b': expect.objectContaining({ name: 'Backend NFT B' }),
    })
    expect(getAssetBatch).not.toHaveBeenCalled()
    expect(getAsset).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledWith(
      new URL(`http://127.0.0.1:8787/v1/gacha/${CONFIG}/nfts?cluster=mainnet`),
      { cache: 'no-store' },
    )
  })

  it('uses DAS only to recover an image-null R2 record', async () => {
    process.env.NFT_CACHE_API_URL = 'http://127.0.0.1:8787'
    process.env.NFT_CACHE_CLUSTER = 'mainnet'
    getAssetBatch.mockResolvedValue([{
      id: 'mint-a',
      grouping: [{ group_key: 'collection', group_value: 'collection-key' }],
      content: {
        json_uri: 'https://das.example/a.json',
        metadata: { name: 'DAS NFT A' },
      },
    }])
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      backendResponse([{
        mint: 'mint-a',
        name: 'On-chain NFT A',
        symbol: 'CHAIN',
        metadataUri: 'https://offline.example/a.json',
        image: null,
      }]),
    )

    await expect(fetchInventoryMetadata(['mint-a'])).resolves.toEqual({
      'mint-a': {
        name: 'On-chain NFT A',
        symbol: 'CHAIN',
        image: '/images/mint-a',
        uri: 'https://offline.example/a.json',
        collectionAddress: 'collection-key',
        collectionVerified: true,
        collectionName: null,
      },
    })
    expect(getAssetBatch).toHaveBeenCalledWith(
      ['mint-a'],
      INVENTORY_METADATA_CACHE_SECONDS,
    )
  })

  it('puts a stale R2 record behind DAS and preserves its freshness', async () => {
    process.env.NFT_CACHE_API_URL = 'http://127.0.0.1:8787'
    process.env.NFT_CACHE_CLUSTER = 'mainnet'
    getAssetBatch.mockResolvedValue([{
      id: 'mint-a',
      content: {
        json_uri: 'https://das.example/a.json',
        metadata: { name: 'DAS NFT A', symbol: 'DAS' },
      },
    }])
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      backendResponse([{
        mint: 'mint-a',
        name: 'Stale NFT A',
        symbol: 'STALE',
        metadataUri: 'https://stale.example/a.json',
        image: 'https://cache.example/stale.png',
        cacheStatus: 'STALE',
        cachedAt: '2000-01-01T00:00:00.000Z',
      }]),
    )

    await expect(fetchInventoryMetadata(['mint-a'])).resolves.toEqual({
      'mint-a': expect.objectContaining({
        name: 'DAS NFT A',
        symbol: 'DAS',
        image: '/images/mint-a',
        uri: 'https://das.example/a.json',
        cacheStatus: 'STALE',
        cachedAt: '2000-01-01T00:00:00.000Z',
      }),
    })
    expect(getAssetBatch).toHaveBeenCalledWith(
      ['mint-a'],
      INVENTORY_METADATA_CACHE_SECONDS,
    )
  })

  it('retains R2 metadata when both its image and DAS recovery are unavailable', async () => {
    process.env.NFT_CACHE_API_URL = 'http://127.0.0.1:8787'
    process.env.NFT_CACHE_CLUSTER = 'mainnet'
    getAssetBatch.mockRejectedValue(new Error('DAS unavailable'))
    getAsset.mockRejectedValue(new Error('DAS unavailable'))
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      backendResponse([{
        mint: 'mint-a',
        name: 'On-chain NFT A',
        symbol: 'CHAIN',
        metadataUri: 'https://offline.example/a.json',
        image: null,
      }]),
    )

    await expect(fetchInventoryMetadata(['mint-a'])).resolves.toEqual({
      'mint-a': {
        name: 'On-chain NFT A',
        symbol: 'CHAIN',
        image: null,
        uri: 'https://offline.example/a.json',
        collectionAddress: null,
        collectionVerified: false,
        collectionName: null,
      },
    })
  })

  it('falls back to DAS only for mints missing from the backend response', async () => {
    process.env.NFT_CACHE_API_URL = 'http://127.0.0.1:8787'
    process.env.NFT_CACHE_CLUSTER = 'mainnet'
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      backendResponse([{
        mint: 'mint-a',
        name: 'Cached NFT A',
        symbol: 'CACHE',
        metadataUri: 'https://metadata.example/a.json',
        image: 'http://127.0.0.1:8787/v1/nfts/mint-a/image?cluster=mainnet',
      }]),
    )
    getAssetBatch.mockResolvedValue([{
      id: 'mint-b',
      content: { metadata: { name: 'DAS NFT B' } },
    }])

    await expect(fetchInventoryMetadata(['mint-b', 'mint-a'])).resolves.toEqual({
      'mint-a': expect.objectContaining({ name: 'Cached NFT A' }),
      'mint-b': expect.objectContaining({
        name: 'DAS NFT B',
        image: '/images/mint-b',
      }),
    })
    expect(getAssetBatch).toHaveBeenCalledWith(
      ['mint-b'],
      INVENTORY_METADATA_CACHE_SECONDS,
    )
  })

  it('falls back to DAS when the backend itself is unavailable', async () => {
    process.env.NFT_CACHE_API_URL = 'http://127.0.0.1:8787'
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 503 }),
    )
    getAssetBatch.mockResolvedValue([{
      id: 'mint-a',
      content: { metadata: { name: 'DAS NFT A' } },
    }])

    await expect(fetchInventoryMetadata(['mint-a'])).resolves.toEqual({
      'mint-a': expect.objectContaining({ name: 'DAS NFT A' }),
    })
  })

  it('calls the config-scoped cache backend without a bearer token', async () => {
    process.env.NFT_CACHE_API_URL = 'http://127.0.0.1:8787'
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      backendResponse([]),
    )

    await fetchInventoryMetadata(['mint-a'])

    expect(fetchMock).toHaveBeenCalledWith(
      new URL(`http://127.0.0.1:8787/v1/gacha/${CONFIG}/nfts?cluster=devnet`),
      { cache: 'no-store' },
    )
  })

  it('uses the canonical default devnet RPC for cache cluster inference', async () => {
    process.env.NFT_CACHE_API_URL = 'http://127.0.0.1:8787'
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      backendResponse([]),
    )

    await fetchInventoryMetadata(['mint-a'])

    expect(fetchMock.mock.calls[0]?.[0]).toEqual(
      new URL(`http://127.0.0.1:8787/v1/gacha/${CONFIG}/nfts?cluster=devnet`),
    )
  })

  it('bounds backend display fields before reflecting them in inventory metadata', async () => {
    process.env.NFT_CACHE_API_URL = 'http://127.0.0.1:8787'
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      backendResponse([{
        mint: 'mint-a',
        name: `  ${'n'.repeat(300)}  `,
        symbol: `  ${'s'.repeat(80)}  `,
        metadataUri: 'https://metadata.example/a.json',
        image: 'https://cache.example/a.png',
      }]),
    )

    const metadata = await fetchInventoryMetadata(['mint-a'])

    expect(metadata['mint-a']?.name).toHaveLength(256)
    expect(metadata['mint-a']?.symbol).toHaveLength(64)
  })

  it('uses one config-scoped GET for inventories larger than 100 mints', async () => {
    process.env.NFT_CACHE_API_URL = 'http://127.0.0.1:8787'
    const mints = Array.from(
      { length: 101 },
      (_, index) => `mint-${String(index).padStart(3, '0')}`,
    )
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () => backendResponse(mints.map((mint) => ({
        mint,
        name: mint,
        symbol: 'CACHE',
        metadataUri: `https://metadata.example/${mint}.json`,
        image: `https://cache.example/${mint}.png`,
      }))),
    )

    const metadata = await fetchInventoryMetadata(mints)

    expect(Object.keys(metadata)).toHaveLength(101)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(getAssetBatch).not.toHaveBeenCalled()
  })
})
