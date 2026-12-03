import { afterEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/api/image-proxy/route'

function imageRequest(): Request {
  return new Request(
    `http://localhost/api/image-proxy?url=${encodeURIComponent(
      'https://images.example/nft',
    )}`,
  )
}

function requestFor(url: string): Request {
  return new Request(
    `http://localhost/api/image-proxy?url=${encodeURIComponent(url)}`,
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('image proxy', () => {
  it.each([
    'image/avif',
    'image/gif',
    'image/jpeg',
    'image/png',
    'image/webp',
  ])('serves allowlisted raster content type %s', async (contentType) => {
    const body = Uint8Array.from([1, 2, 3])
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(body, {
          headers: { 'Content-Type': `${contentType}; charset=binary` },
        }),
      ),
    )

    const response = await GET(imageRequest())

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe(contentType)
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    expect(response.headers.get('content-security-policy')).toBe(
      "sandbox; default-src 'none'",
    )
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(body)
  })

  it.each([
    'image/svg+xml',
    'application/octet-stream',
    'text/html',
  ])('rejects active or ambiguous content type %s', async (contentType) => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('<svg><script>document.cookie</script></svg>', {
          headers: { 'Content-Type': contentType },
        }),
      ),
    )

    const response = await GET(imageRequest())

    expect(response.status).toBe(415)
    await expect(response.json()).resolves.toEqual({
      error: 'Unsupported image response',
    })
  })

  it('rejects responses without a declared content type', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(Uint8Array.from([1, 2, 3]), {
          headers: { 'Content-Type': '' },
        }),
      ),
    )

    const response = await GET(imageRequest())

    expect(response.status).toBe(415)
  })

  it('serves a bounded Helius variant for an oversized origin image', async () => {
    const original = new Response(Uint8Array.from([1, 2, 3]), {
      headers: {
        'Content-Length': String(20 * 1024 * 1024),
        'Content-Type': 'image/png',
      },
    })
    const resizedBody = Uint8Array.from([4, 5, 6])
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(original)
      .mockResolvedValueOnce(new Response(resizedBody, {
        headers: { 'Content-Type': 'image/jpeg' },
      }))
    vi.stubGlobal('fetch', fetchMock)

    const response = await GET(imageRequest())

    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      'https://images.example/nft',
      'https://cdn.helius-rpc.com/cdn-cgi/image/width=1200,quality=80,format=webp/https://images.example/nft',
    ])
    expect(response.headers.get('content-type')).toBe('image/jpeg')
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(resizedBody)
  })

  it('bounds Arweave PNGs when their response omits content length', async () => {
    const source = 'https://www.arweave.net/large-image?ext=png'
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(Uint8Array.from([4, 5, 6]), {
        headers: { 'Content-Type': 'image/jpeg' },
      }))
    vi.stubGlobal('fetch', fetchMock)

    const response = await GET(requestFor(source))

    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      `https://cdn.helius-rpc.com/cdn-cgi/image/width=1200,quality=80,format=webp/${source}`,
    ])
    expect(response.headers.get('content-type')).toBe('image/jpeg')
  })
})
