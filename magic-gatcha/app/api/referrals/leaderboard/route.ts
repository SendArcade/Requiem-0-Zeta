import { NextResponse } from 'next/server'
import {
  createNftGachaProgram,
  fetchAggregatedReferralLeaderboard,
  resolveConfigRefFromRequest,
  resolveConfigRefs,
} from '@/lib/nft-gacha/program'
import { visibleLeaderboardEntries } from '@/lib/leaderboard-policy'

export const revalidate = 60

const LIMIT = 20
const CACHE_SECONDS = 60
const STALE_SECONDS = 300
const cacheDirective =
  `public, max-age=${CACHE_SECONDS}, ` +
  `stale-while-revalidate=${STALE_SECONDS}, ` +
  `stale-if-error=${STALE_SECONDS}`

const CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=0, must-revalidate',
  'CDN-Cache-Control': cacheDirective,
  'Vercel-CDN-Cache-Control': cacheDirective,
} as const

export async function GET(request: Request) {
  try {
    const program = createNftGachaProgram()
    const requestedConfig = new URL(request.url).searchParams.get('config')
    // Membership check only — points are always summed across every tenant.
    if (requestedConfig && !resolveConfigRefFromRequest(requestedConfig)) {
      return NextResponse.json(
        { error: 'Config does not match this gacha' },
        { status: 400 },
      )
    }
    const refs = resolveConfigRefs()
    // Scan each tenant once, then derive both the public top 20 and every
    // wallet's position from the same aggregated result.
    const rankedEntries = visibleLeaderboardEntries(
      await fetchAggregatedReferralLeaderboard(program, null, refs),
    )
    const serializeEntry = (
      entry: (typeof rankedEntries)[number],
      index: number,
    ) => ({
      rank: index + 1,
      profile: entry.profile.toBase58(),
      profiles: entry.profiles.map((profile) => profile.toBase58()),
      user: entry.user.toBase58(),
      totalPoints: entry.totalPoints.toString(),
      spinPoints: entry.ownPoints.toString(),
      referralPoints: entry.referralPoints.toString(),
      ownSpins: entry.ownSpins.toString(),
      referredSpins: entry.referredSpins.toString(),
    })
    return NextResponse.json(
      {
        config: refs[0].config.toBase58(),
        configs: refs.map((ref) => ref.config.toBase58()),
        entries: rankedEntries.slice(0, LIMIT).map(serializeEntry),
        positions: rankedEntries.map((entry, index) => ({
          rank: index + 1,
          user: entry.user.toBase58(),
          totalPoints: entry.totalPoints.toString(),
          spinPoints: entry.ownPoints.toString(),
          referralPoints: entry.referralPoints.toString(),
        })),
        updatedAt: new Date().toISOString(),
      },
      { headers: CACHE_HEADERS },
    )
  } catch {
    return NextResponse.json(
      { error: 'Referral leaderboard is temporarily unavailable.' },
      { status: 500, headers: CACHE_HEADERS },
    )
  }
}
