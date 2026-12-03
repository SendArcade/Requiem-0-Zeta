import { NextResponse } from 'next/server'
import {
  imageProxyDispatcher,
  isAllowedImageUrl,
} from '@/app/api/image-proxy/safe-transport'

// The custom DNS transport requires the Node.js runtime (not Edge).
export const runtime = 'nodejs'
export const revalidate = 86_400

const MAX_REDIRECTS = 5

const CACHE_SECONDS = 86_400
const STALE_SECONDS = 604_800
const CACHE_CONTROL =
  `public, max-age=${CACHE_SECONDS}, ` +
  `stale-while-revalidate=${STALE_SECONDS}, ` +
  `stale-if-error=${STALE_SECONDS}`
const SAFE_IMAGE_TYPES = new Set([
  'image/avif',
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/webp',
])
const RESIZE_THRESHOLD_BYTES = 8 * 1024 * 1024

function imageContentType(response: Response): string | null {
  const contentType = response.headers
    .get('content-type')
    ?.split(';', 1)[0]
    .trim()
    .toLowerCase()
  return contentType && SAFE_IMAGE_TYPES.has(contentType) ? contentType : null
}

function oversizedResponse(response: Response): boolean {
  const contentLength = Number(response.headers.get('content-length'))
  return Number.isFinite(contentLength) && contentLength > RESIZE_THRESHOLD_BYTES
}

function isArweaveHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  return host === 'arweave.net' || host.endsWith('.arweave.net')
}

function isDeclaredArweavePng(url: URL): boolean {
  return isArweaveHost(url.hostname)
    && (
      url.searchParams.get('ext')?.toLowerCase() === 'png'
      || url.pathname.toLowerCase().endsWith('.png')
    )
}

function heliusResizeUrl(source: URL): URL {
  return new URL(
    `https://cdn.helius-rpc.com/cdn-cgi/image/width=1200,quality=80,format=webp/${source.toString()}`,
  )
}

// A 502 with no body — the callers already treat any non-ok/bodyless response
// as a fetch failure, so a blocked redirect degrades to "image fetch failed".
function blockedResponse(): Response {
  return new Response(null, { status: 502 })
}

// Follows redirects manually so every target's URL is checked before the
// transport validates the address used by its socket. Automatic redirects
// would not give the route a chance to reject unsafe literal targets.
async function fetchImage(url: URL): Promise<Response> {
  let current = url
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const requestInit: RequestInit & {
      dispatcher: typeof imageProxyDispatcher
    } = {
      dispatcher: imageProxyDispatcher,
      headers: {
        Accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif,image/*,*/*;q=0.8',
      },
      redirect: 'manual',
      next: { revalidate },
    }
    let response: Response
    try {
      response = await fetch(current, requestInit)
    } catch {
      return blockedResponse()
    }

    const location = response.headers.get('location')
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel()
      let next: URL
      try {
        next = new URL(location, current)
      } catch {
        return blockedResponse()
      }
      if (!isAllowedImageUrl(next)) return blockedResponse()
      current = next
      continue
    }

    return response
  }
  return blockedResponse() // too many redirects
}

async function fetchInitialImage(url: URL): Promise<Response> {
  if (!isDeclaredArweavePng(url)) return fetchImage(url)
  try {
    const resized = await fetchImage(heliusResizeUrl(url))
    if (resized.ok && resized.body && imageContentType(resized)) return resized
    await resized.body?.cancel()
  } catch {
    // Fall through to the original when the resize service is unavailable.
  }
  return fetchImage(url)
}

export async function GET(req: Request) {
  const rawUrl = new URL(req.url).searchParams.get('url')
  if (!rawUrl) {
    return NextResponse.json({ error: 'Missing image URL' }, { status: 400 })
  }

  let imageUrl: URL
  try {
    imageUrl = new URL(rawUrl)
  } catch {
    return NextResponse.json({ error: 'Invalid image URL' }, { status: 400 })
  }

  if (!isAllowedImageUrl(imageUrl)) {
    return NextResponse.json({ error: 'Unsupported image URL' }, { status: 400 })
  }

  let response = await fetchInitialImage(imageUrl)

  if (!response.ok || !response.body) {
    return NextResponse.json(
      { error: 'Image fetch failed' },
      { status: response.status || 502 },
    )
  }

  let contentType = imageContentType(response)
  if (!contentType) {
    return NextResponse.json({ error: 'Unsupported image response' }, { status: 415 })
  }

  if (
    (oversizedResponse(response)
      || (contentType === 'image/png' && isArweaveHost(imageUrl.hostname)))
    && imageUrl.hostname.toLowerCase() !== 'cdn.helius-rpc.com'
  ) {
    try {
      const resized = await fetchImage(heliusResizeUrl(imageUrl))
      const resizedContentType = imageContentType(resized)
      if (resized.ok && resized.body && resizedContentType) {
        await response.body.cancel()
        response = resized
        contentType = resizedContentType
      } else {
        await resized.body?.cancel()
      }
    } catch {
      // The validated original remains available when resizing is unavailable.
    }
  }

  return new Response(response.body, {
    headers: {
      'Cache-Control': CACHE_CONTROL,
      'Content-Security-Policy': "sandbox; default-src 'none'",
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
