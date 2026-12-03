import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getAssetBatch, pickImage } = vi.hoisted(() => ({
  getAssetBatch: vi.fn(),
  pickImage: vi.fn(() => '/api/image-proxy?url=cached'),
}))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/nft-data-rpc', () => ({ getAssetBatch, pickImage }))

import { POST } from './route'

const MINT = '9x1byzzLHjDNgfqaEpHSGfa28hrZZfqGv7NUVXxyunH3'

function request(body: unknown) {
  return new Request('http://localhost/api/inventory/nft-metadata', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('inventory wallet NFT metadata', () => {
  beforeEach(() => {
    getAssetBatch.mockReset()
    pickImage.mockClear()
  })

  it('returns cached DAS image metadata for the deposit browser', async () => {
    getAssetBatch.mockResolvedValue([{
      id: MINT,
      content: {
        json_uri: 'https://arweave.net/dead-metadata',
        metadata: { name: ' SolSock #5 ', symbol: ' SOCK ' },
        links: { image: 'https://arweave.net/dead-image' },
        files: [{ cdn_uri: 'https://cdn.example/solsock-5.png' }],
      },
    }])

    const response = await POST(request({ mints: [MINT, MINT] }))

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      metadata: {
        [MINT]: {
          name: 'SolSock #5',
          symbol: 'SOCK',
          image: '/api/image-proxy?url=cached',
          uri: 'https://arweave.net/dead-metadata',
          collectionAddress: null,
          collectionVerified: false,
          collectionName: null,
        },
      },
    })
    expect(getAssetBatch).toHaveBeenCalledWith([MINT], 60)
  })

  it('rejects invalid mint addresses before querying DAS', async () => {
    const response = await POST(request({ mints: ['not-a-mint'] }))

    expect(response.status).toBe(400)
    expect(getAssetBatch).not.toHaveBeenCalled()
  })

  it('ignores assets that were not requested', async () => {
    getAssetBatch.mockResolvedValue([{
      id: '11111111111111111111111111111111',
      content: { metadata: { name: 'Unexpected asset' } },
    }])

    const response = await POST(request({ mints: [MINT] }))

    await expect(response.json()).resolves.toEqual({ metadata: {} })
  })
})
