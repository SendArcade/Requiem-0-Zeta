import { afterEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/api/image-proxy/route'
import { imageProxyDispatcher } from '@/app/api/image-proxy/safe-transport'

/**
 * SSRF regression tests for /api/image-proxy.
 *
 * These began as a proof-of-concept for two bypasses of the private-host
 * blocklist; they now pin the fix:
 *
 *  1. Redirects are followed manually and every hop is checked, so a 30x into
 *     a link-local/loopback address is refused (the internal target is never
 *     fetched).
 *  2. Validation is address-based, so equivalent hostname forms — IPv4-mapped
 *     IPv6 ([::ffff:7f00:1] = 127.0.0.1, [::ffff:a9fe:a9fe] = 169.254.169.254)
 *     and trailing-dot FQDNs (localhost.) — are all blocked, alongside plain
 *     literals (control).
 */

function requestFor(url: string): Request {
  return new Request(
    `http://localhost/api/image-proxy?url=${encodeURIComponent(url)}`,
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('image proxy SSRF', () => {
  it('does not follow a redirect into a link-local address', async () => {
    const attackerUrl = 'https://attacker.example/r'
    const linkLocalUrl =
      'http://169.254.169.254/latest/meta-data/iam/security-credentials/'
    const internalBytes = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])

    // The mocked public origin redirects to the internal metadata endpoint.
    // The guard must refuse the target and never issue the follow-up request.
    const fetchMock = vi.fn(async (
      ...args: [input: unknown, init?: RequestInit]
    ): Promise<Response> => {
      const [input] = args
      if (String(input) === attackerUrl) {
        return new Response(null, {
          status: 302,
          headers: { location: linkLocalUrl },
        })
      }
      return new Response(internalBytes, {
        status: 200,
        headers: { 'Content-Type': 'image/png' },
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const response = await GET(requestFor(attackerUrl))

    // Only the entry URL was fetched; the internal target never was.
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(attackerUrl)
    expect(fetchMock.mock.calls[0]?.[1]).toEqual(expect.objectContaining({
      dispatcher: imageProxyDispatcher,
      redirect: 'manual',
    }))
    expect(response.status).not.toBe(200)
    const body = new Uint8Array(await response.arrayBuffer())
    expect(body).not.toEqual(internalBytes)
  })

  it('blocks IPv4-mapped IPv6 loopback', async () => {
    // [::ffff:7f00:1] is IPv4-mapped 127.0.0.1.
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const response = await GET(requestFor('http://[::ffff:7f00:1]/secret.png'))

    expect(response.status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('blocks IPv4-mapped IPv6 link-local (cloud metadata)', async () => {
    // [::ffff:a9fe:a9fe] is IPv4-mapped 169.254.169.254.
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const response = await GET(
      requestFor('http://[::ffff:a9fe:a9fe]/latest/meta-data/x.png'),
    )

    expect(response.status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('blocks trailing-dot localhost', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const response = await GET(requestFor('http://localhost.:3000/x.png'))

    expect(response.status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('blocks plain loopback (control)', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const response = await GET(requestFor('http://127.0.0.1/x.png'))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      error: 'Unsupported image URL',
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('blocks numeric (decimal) loopback encodings', async () => {
    // URL normalizes 2130706433 → 127.0.0.1, which the address check rejects.
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const response = await GET(requestFor('http://2130706433/x.png'))

    expect(response.status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
