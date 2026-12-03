import { NextResponse } from 'next/server'

import { resolveConfigRefFromRequest } from '@/lib/nft-gacha/program'
import { fetchCachedRecentNfts } from '@/lib/nft-cache-client'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const requestedConfig = new URL(request.url).searchParams.get('config')
  const configRef = resolveConfigRefFromRequest(requestedConfig)
  if (!configRef) {
    return NextResponse.json(
      { error: 'Config does not match this gacha' },
      { status: 400 },
    )
  }

  const entries = await fetchCachedRecentNfts(configRef.config.toBase58())
  if (!entries) {
    return NextResponse.json(
      { error: 'Recent rewards are temporarily unavailable' },
      { status: 503 },
    )
  }
  return NextResponse.json({ entries }, {
    headers: { 'Cache-Control': 'no-store' },
  })
}
