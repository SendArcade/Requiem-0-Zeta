import type { LookupAddress } from 'node:dns'
import type { LookupFunction } from 'node:net'
import { describe, expect, it } from 'vitest'
import {
  createSafeLookup,
  isAllowedImageUrl,
} from '@/app/api/image-proxy/safe-transport'

type ResolveAll = NonNullable<Parameters<typeof createSafeLookup>[0]>

function resolverFor(addresses: LookupAddress[]): ResolveAll {
  return (_hostname, _options, callback) => callback(null, addresses)
}

function runLookup(
  lookup: LookupFunction,
  all: boolean,
): Promise<string | LookupAddress[]> {
  return new Promise((resolve, reject) => {
    lookup('images.example', { all }, (error, address) => {
      if (error) reject(error)
      else resolve(address)
    })
  })
}

describe('image proxy safe transport', () => {
  it('returns validated public addresses to the connection', async () => {
    const addresses = [
      { address: '93.184.216.34', family: 4 },
      { address: '2606:2800:220:1:248:1893:25c8:1946', family: 6 },
    ] satisfies LookupAddress[]

    await expect(
      runLookup(createSafeLookup(resolverFor(addresses)), true),
    ).resolves.toEqual(addresses)
    await expect(
      runLookup(createSafeLookup(resolverFor(addresses)), false),
    ).resolves.toBe(addresses[0].address)
  })

  it('fails closed when DNS returns any blocked address', async () => {
    const addresses = [
      { address: '93.184.216.34', family: 4 },
      { address: '127.0.0.1', family: 4 },
    ] satisfies LookupAddress[]

    await expect(
      runLookup(createSafeLookup(resolverFor(addresses)), true),
    ).rejects.toMatchObject({ code: 'EACCES' })
  })

  it('fails closed when DNS returns no addresses', async () => {
    await expect(
      runLookup(createSafeLookup(resolverFor([])), true),
    ).rejects.toMatchObject({ code: 'EACCES' })
  })

  it('propagates DNS resolution failures', async () => {
    const dnsError = Object.assign(new Error('lookup failed'), {
      code: 'ENOTFOUND',
    })
    const resolver: ResolveAll = (_hostname, _options, callback) => {
      callback(dnsError, [])
    }

    await expect(
      runLookup(createSafeLookup(resolver), true),
    ).rejects.toBe(dnsError)
  })

  it('allows public hostnames while rejecting unsafe URL forms', () => {
    expect(isAllowedImageUrl(new URL('https://images.example/nft.png'))).toBe(true)
    expect(isAllowedImageUrl(new URL('file:///etc/passwd'))).toBe(false)
    expect(isAllowedImageUrl(new URL('http://localhost/image.png'))).toBe(false)
    expect(isAllowedImageUrl(new URL('http://127.0.0.1/image.png'))).toBe(false)
    expect(isAllowedImageUrl(new URL('http://[::1]/image.png'))).toBe(false)
  })
})
