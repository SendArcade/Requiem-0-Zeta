import { NextResponse } from 'next/server'

export const revalidate = 60

export async function GET() {
  try {
    const res = await fetch(
      'https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd',
      { next: { revalidate: 60 } },
    )
    if (res.ok) {
      const json = await res.json()
      const usd = json?.solana?.usd
      if (typeof usd === 'number') {
        return NextResponse.json({ usd })
      }
    }
  } catch {
    // fall through to fallback
  }
  return NextResponse.json({ usd: 73.2 })
}
