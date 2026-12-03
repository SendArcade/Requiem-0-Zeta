import dns, {
  type LookupAddress,
  type LookupAllOptions,
} from 'node:dns'
import net, { type LookupFunction } from 'node:net'
import { Agent } from 'undici'

type ResolveAll = (
  hostname: string,
  options: LookupAllOptions,
  callback: (
    error: NodeJS.ErrnoException | null,
    addresses: LookupAddress[],
  ) => void,
) => void

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true
  }
  const [a, b] = parts
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224
  )
}

function isBlockedIpv6(address: string): boolean {
  let host = address.toLowerCase()
  const zone = host.indexOf('%')
  if (zone >= 0) host = host.slice(0, zone)

  const dotted = host.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/)
  if ((host.startsWith('::ffff:') || host.startsWith('::')) && dotted) {
    return isBlockedIpv4(dotted[1])
  }
  if (host.startsWith('::ffff:')) {
    const [hi, lo] = host.slice(7).split(':')
    const h = parseInt(hi, 16)
    const l = parseInt(lo, 16)
    if (Number.isFinite(h) && Number.isFinite(l)) {
      return isBlockedIpv4(`${(h >> 8) & 255}.${h & 255}.${(l >> 8) & 255}.${l & 255}`)
    }
  }

  if (host === '::1' || host === '::') return true
  const first = parseInt(host.split(':')[0] || '0', 16) || 0
  return (
    (first & 0xfe00) === 0xfc00 ||
    (first & 0xffc0) === 0xfe80 ||
    (first & 0xff00) === 0xff00
  )
}

function isBlockedAddress(address: string): boolean {
  const version = net.isIP(address)
  if (version === 4) return isBlockedIpv4(address)
  if (version === 6) return isBlockedIpv6(address)
  return true
}

function blockedAddressError(hostname: string): NodeJS.ErrnoException {
  const error = new Error(`Blocked address returned for ${hostname}`) as NodeJS.ErrnoException
  error.code = 'EACCES'
  return error
}

/**
 * Resolves and validates addresses inside the lookup used by the socket. The
 * connection therefore cannot perform a second, attacker-controlled lookup
 * after validation.
 */
export function createSafeLookup(resolveAll: ResolveAll = dns.lookup): LookupFunction {
  return (hostname, options, callback) => {
    resolveAll(hostname, { ...options, all: true }, (error, addresses) => {
      if (error) {
        callback(error, [])
        return
      }
      if (
        addresses.length === 0
        || addresses.some(({ address }) => isBlockedAddress(address))
      ) {
        callback(blockedAddressError(hostname), [])
        return
      }

      if (options.all) {
        callback(null, addresses)
        return
      }

      const selected = addresses[0]
      callback(null, selected.address, selected.family)
    })
  }
}

export function isAllowedImageUrl(url: URL): boolean {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false

  let host = url.hostname.toLowerCase().replace(/\.+$/, '')
  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1)
  if (!host) return false
  if (host === 'localhost' || host.endsWith('.localhost')) return false

  // Literal addresses bypass DNS, so validate them before dispatch.
  if (net.isIP(host)) return !isBlockedAddress(host)
  return true
}

export const imageProxyDispatcher = new Agent({
  connect: {
    lookup: createSafeLookup(),
  },
})
