import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { visibleLeaderboardEntries } from './leaderboard-policy'

const HIDDEN_USER = 'BPorKvTzMropFqSsnNwryESFJKGQmFUqQvBNEsBHXi2S'

function entry(user: string) {
  return {
    user: {
      toBase58: () => user,
    },
  }
}

describe('visibleLeaderboardEntries', () => {
  it('removes hidden users without changing the remaining order', () => {
    const first = entry('11111111111111111111111111111111')
    const hidden = entry(HIDDEN_USER)
    const third = entry('Vote111111111111111111111111111111111111111')

    expect(visibleLeaderboardEntries([first, hidden, third])).toEqual([
      first,
      third,
    ])
  })
})
