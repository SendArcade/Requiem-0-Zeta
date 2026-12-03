import { NextResponse } from 'next/server'
import { PublicKey } from '@solana/web3.js'

import { enrichNftDeposit } from '@/lib/nft-enrichment'

export const dynamic = 'force-dynamic'

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const mint = searchParams.get('mint')?.trim()
  if (!mint) {
    return NextResponse.json({ error: 'Missing mint query parameter.' }, { status: 400 })
  }

  try {
    new PublicKey(mint)
  } catch {
    return NextResponse.json({ error: 'Mint is not a valid public key.' }, { status: 400 })
  }

  try {
    const enrichment = await enrichNftDeposit(mint)
    const hasAnyValue =
      !!enrichment.name ||
      !!enrichment.referencePriceSol ||
      !!enrichment.rarityRank ||
      enrichment.tier !== null

    if (!hasAnyValue) {
      const status = enrichment.dataRpcConfigured ? 404 : 503
      return NextResponse.json(
        {
          error: enrichment.dataRpcConfigured
            ? 'No enrichment data found for this mint.'
            : 'No rarity data found and collection RPC is not configured. Set SOL_COLLECTIONS_RPC_ENDPOINT.',
        },
        { status },
      )
    }

    return NextResponse.json(enrichment)
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 502 })
  }
}
