import 'server-only'

const HIDDEN_LEADERBOARD_USERS = new Set([
  'BPorKvTzMropFqSsnNwryESFJKGQmFUqQvBNEsBHXi2S',
])

interface LeaderboardEntry {
  user: {
    toBase58(): string
  }
}

export function visibleLeaderboardEntries<T extends LeaderboardEntry>(
  entries: T[],
): T[] {
  return entries.filter(
    (entry) => !HIDDEN_LEADERBOARD_USERS.has(entry.user.toBase58()),
  )
}
