import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'

import { buildInventorySnapshot } from './build-snapshot'
import { resolveConfigRefFromRequest } from '@/lib/nft-gacha/program'

export const revalidate = 600

const INVENTORY_CACHE_SECONDS = 600
// Long stale window: viewers always get an instant edge response while the
// CDN refreshes in the background. Admin writes purge explicitly via POST.
const INVENTORY_STALE_SECONDS = 86_400
const sharedCacheDirective =
  `public, max-age=${INVENTORY_CACHE_SECONDS}, ` +
  `stale-while-revalidate=${INVENTORY_STALE_SECONDS}, ` +
  `stale-if-error=${INVENTORY_STALE_SECONDS}`

const CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=0, must-revalidate',
  'CDN-Cache-Control': sharedCacheDirective,
  'Vercel-CDN-Cache-Control': sharedCacheDirective,
} as const

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'CDN-Cache-Control': 'no-store',
  'Vercel-CDN-Cache-Control': 'no-store',
} as const

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

/**
 * Invalidate the cached snapshot for every viewer (Next data cache + CDN),
 * so the next plain GET re-reads the chain instead of serving a stale entry.
 * Browsers that already hold a `max-age` copy still age it out locally.
 */
export async function POST() {
  revalidatePath('/api/inventory/snapshot')
  revalidatePath('/inventory')
  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS })
}

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams
  const force = searchParams.has('refresh')
  const headers = force ? NO_STORE_HEADERS : CACHE_HEADERS

  try {
    const requestedConfig = searchParams.get('config')
    const configRef = resolveConfigRefFromRequest(requestedConfig)
    if (!configRef) {
      return NextResponse.json(
        { error: 'Config does not match this gacha' },
        { status: 400, headers: NO_STORE_HEADERS },
      )
    }

    return NextResponse.json(await buildInventorySnapshot(configRef), {
      headers,
    })
  } catch (error) {
    return NextResponse.json(
      { error: errorMessage(error) },
      { status: 502, headers },
    )
  }
}
