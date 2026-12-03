export function normalizeDisplayImageUrl(value: string | null | undefined): string | null {
  const uri = value?.trim()
  if (!uri) return null
  if (uri.startsWith('ipfs://ipfs/')) {
    return proxiedImageUrl(`https://ipfs.io/ipfs/${uri.slice('ipfs://ipfs/'.length)}`)
  }
  if (uri.startsWith('ipfs://')) {
    return proxiedImageUrl(`https://ipfs.io/ipfs/${uri.slice('ipfs://'.length)}`)
  }
  if (uri.startsWith('ar://')) {
    return proxiedImageUrl(`https://arweave.net/${uri.slice('ar://'.length)}`)
  }
  return proxiedImageUrl(resizedHeliusImageUrl(uri) ?? uri)
}

function resizedHeliusImageUrl(value: string): string | null {
  try {
    const url = new URL(value)
    if (url.hostname.toLowerCase() !== 'cdn.helius-rpc.com') return null
    const prefix = `${url.origin}/cdn-cgi/image//`
    const source = url.toString()
    if (!source.startsWith(prefix)) return null
    return `${url.origin}/cdn-cgi/image/width=1200,quality=80,format=webp/${source.slice(prefix.length)}`
  } catch {
    return null
  }
}

export function proxiedImageUrl(value: string): string {
  if (
    value.startsWith('/') ||
    value.startsWith('data:') ||
    value.startsWith('blob:')
  ) {
    return value
  }

  try {
    const url = new URL(value)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return value
    return `/api/image-proxy?url=${encodeURIComponent(url.toString())}`
  } catch {
    return value
  }
}
