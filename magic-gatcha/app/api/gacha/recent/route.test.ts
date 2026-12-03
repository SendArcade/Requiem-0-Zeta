import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { resolveTenants } from '@/lib/nft-gacha/program'
import { GET } from './route'

const originalCacheUrl = process.env.NFT_CACHE_API_URL
const originalCacheCluster = process.env.NFT_CACHE_CLUSTER

afterEach(() => {
  vi.restoreAllMocks()
  if (originalCacheUrl === undefined) delete process.env.NFT_CACHE_API_URL
  else process.env.NFT_CACHE_API_URL = originalCacheUrl
  if (originalCacheCluster === undefined) delete process.env.NFT_CACHE_CLUSTER
  else process.env.NFT_CACHE_CLUSTER = originalCacheCluster
})

describe('recent NFT feed proxy', () => {
  it('returns the Worker D1 feed without issuing Solana RPC requests', async () => {
    const config = resolveTenants()[0].ref.config.toBase58()
    process.env.NFT_CACHE_API_URL = 'https://cache.example'
    process.env.NFT_CACHE_CLUSTER = 'devnet'
    const entry = {
      id: 'signature:0',
      mint: 'mint',
      who: 'winner',
      ago: 'just now',
      name: 'Winner NFT',
      image: null,
      tier: 'rare',
      value: 1.25,
      signature: 'signature',
      explorerUrl: 'https://solscan.io/tx/signature?cluster=devnet',
    }
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      Response.json({ entries: [entry] }),
    )

    const response = await GET(new Request(
      `http://localhost/api/gacha/recent?config=${config}`,
    ))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ entries: [entry] })
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(fetchMock.mock.calls[0]?.[0].toString()).toBe(
      `https://cache.example/v1/gacha/${config}/recent-nfts?cluster=devnet`,
    )
    expect(fetchMock.mock.calls[0]?.[1]).toEqual({ cache: 'no-store' })
  })

  it('rejects configs outside the frontend tenant list before calling the Worker', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')

    const response = await GET(new Request(
      'http://localhost/api/gacha/recent?config=11111111111111111111111111111111',
    ))

    expect(response.status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
