import type { Metadata } from 'next'
import { LeaderboardView } from '@/components/leaderboard/leaderboard-view'

export const metadata: Metadata = {
  title: 'Leaderboard',
  description: 'Top Beyoracle referral points ranked by wallet.',
}

export default function LeaderboardPage() {
  return <LeaderboardView />
}
