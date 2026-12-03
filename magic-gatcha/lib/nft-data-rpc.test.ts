import { beforeEach, describe, expect, it, vi } from 'vitest'

const { unstableCache } = vi.hoisted(() => ({
  unstableCache: vi.fn((fn: () => unknown) => fn),
}))

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ unstable_cache: unstableCache }))

import {
  getAssetBatch,
  nftDataRpc,
  pickImage,
  type DasAsset,
} from './nft-data-rpc'

describe('nftDataRpc', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    unstableCache.mockClear()
    vi.stubEnv('SOL_COLLECTIONS_RPC_ENDPOINT', 'https://rpc.example.test')
  })

  it('retries transient JSON-RPC errors and caches only the validated result', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { message: 'canceling statement due to statement timeout' } }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ result: { items: ['ok'] } }), { status: 200 }),
      )

    await expect(
      nftDataRpc('getAssetsByGroup', { page: 1 }, 120),
    ).resolves.toEqual({ items: ['ok'] })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ cache: 'no-store' })
    expect(unstableCache).toHaveBeenCalledWith(
      expect.any(Function),
      expect.arrayContaining(['nft-data-rpc', 'getAssetsByGroup']),
      { revalidate: 120, tags: ['nft-data', 'getAssetsByGroup'] },
    )
  })

  it('does not retry permanent JSON-RPC errors', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: { message: 'Invalid params' } }), {
        status: 200,
      }),
    )

    await expect(nftDataRpc('getAsset', { id: 'bad' })).rejects.toThrow(
      'Invalid params',
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('shares one cached batch lookup for inventory metadata', async () => {
    const assets = [
      { id: 'mint-a', content: { metadata: { name: 'NFT A' } } },
      { id: 'mint-b', content: { metadata: { name: 'NFT B' } } },
    ]
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ result: assets }), { status: 200 }),
    )

    await expect(getAssetBatch(['mint-a', 'mint-b'], 86_400)).resolves.toEqual(
      assets,
    )

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({
      method: 'getAssetBatch',
      params: { ids: ['mint-a', 'mint-b'] },
    })
    expect(unstableCache).toHaveBeenCalledWith(
      expect.any(Function),
      expect.arrayContaining(['nft-data-rpc', 'getAssetBatch']),
      { revalidate: 86_400, tags: ['nft-data', 'getAssetBatch'] },
    )
  })
})

describe('pickImage', () => {
  it('prefers cached DAS media over an unavailable original image', () => {
    const asset: DasAsset = {
      id: 'mint',
      content: {
        links: { image: 'https://arweave.net/dead-original' },
        files: [{
          uri: 'https://arweave.net/dead-original',
          cdn_uri: 'https://cdn.example/cached-image.png',
        }],
      },
    }

    expect(pickImage(asset)).toBe(
      '/api/image-proxy?url=https%3A%2F%2Fcdn.example%2Fcached-image.png',
    )
  })

  it('bounds Helius DAS media before sending it through the image proxy', () => {
    const raw = 'https://www.arweave.net/oversized?ext=png'
    const asset: DasAsset = {
      id: 'mint',
      content: {
        files: [{
          uri: raw,
          cdn_uri: `https://cdn.helius-rpc.com/cdn-cgi/image//${raw}`,
        }],
      },
    }
    const resized =
      `https://cdn.helius-rpc.com/cdn-cgi/image/width=1200,quality=80,format=webp/${raw}`

    expect(pickImage(asset)).toBe(
      `/api/image-proxy?url=${encodeURIComponent(resized)}`,
    )
  })

  it('uses Tensor cached artwork for verified SolSocks with lost Arweave media', () => {
    const image = 'https://www.arweave.net/lost-solsock?ext=png'
    const asset: DasAsset = {
      id: 'mint',
      creators: [{
        address: '3okMT8RC3JUJu5ipUPPCRDmDfBQoTiXbxHdzCeuiBnPF',
        verified: true,
      }],
      content: {
        links: { image },
        files: [{
          uri: image,
          cdn_uri: 'https://cdn.helius-rpc.com/unavailable-copy',
        }],
      },
    }

    const tensorImage =
      `https://prod-image-cdn.tensor.trade/images/slug=solsocks/400x400/freeze=false/${encodeURIComponent(image)}`
    expect(pickImage(asset)).toBe(
      `/api/image-proxy?url=${encodeURIComponent(tensorImage)}`,
    )
  })

  it('does not use a collection fallback for an unverified creator', () => {
    const asset: DasAsset = {
      id: 'mint',
      creators: [{
        address: '3okMT8RC3JUJu5ipUPPCRDmDfBQoTiXbxHdzCeuiBnPF',
        verified: false,
      }],
      content: {
        links: { image: 'https://arweave.net/original' },
        files: [{ cdn_uri: 'https://cdn.example/cached-image.png' }],
      },
    }

    expect(pickImage(asset)).toBe(
      '/api/image-proxy?url=https%3A%2F%2Fcdn.example%2Fcached-image.png',
    )
  })

  it('recognizes SolSocks from exact legacy metadata when DAS omits creators', () => {
    const image = 'https://www.arweave.net/lost-solsock?ext=png'
    const asset: DasAsset = {
      id: 'mint',
      content: {
        metadata: { name: 'SolSock #5', symbol: 'SOCK' },
        links: { image },
      },
    }

    const tensorImage =
      `https://prod-image-cdn.tensor.trade/images/slug=solsocks/400x400/freeze=false/${encodeURIComponent(image)}`
    expect(pickImage(asset)).toBe(
      `/api/image-proxy?url=${encodeURIComponent(tensorImage)}`,
    )
  })
})
