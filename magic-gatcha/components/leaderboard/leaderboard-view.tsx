'use client'

import useSWR from 'swr'
import { AlertCircle, RefreshCw, Trophy, Users } from 'lucide-react'
import { fetcher } from '@/lib/client'
import { formatNumber, shortAddr } from '@/lib/format'
import { cn } from '@/lib/utils'
import { resolveConfigRefs } from '@/lib/nft-gacha/program'
import { useAppWallet } from '@/components/providers/wallet-provider'

const CONFIG_REFS = resolveConfigRefs()
const LEADERBOARD_URL = `/api/referrals/leaderboard?config=${encodeURIComponent(
  CONFIG_REFS[0].config.toBase58(),
)}`

interface LeaderboardEntry {
  rank: number
  profile: string
  user: string
  totalPoints: string
  spinPoints: string
  referralPoints: string
}

type LeaderboardPosition = Omit<LeaderboardEntry, 'profile'>

interface LeaderboardResponse {
  entries: LeaderboardEntry[]
  positions?: LeaderboardPosition[]
  updatedAt: string
}

function formatPointString(value: string) {
  return formatNumber(Number(value))
}

export function LeaderboardView() {
  const { publicKey } = useAppWallet()
  const { data, error, isLoading, isValidating, mutate } =
    useSWR<LeaderboardResponse>(LEADERBOARD_URL, fetcher, {
      refreshInterval: 60_000,
      revalidateOnFocus: false,
      shouldRetryOnError: false,
    })
  const address = publicKey?.toBase58() ?? null
  const yourPosition = address
    ? data?.positions?.find((entry) => entry.user === address) ?? null
    : null
  const shownInTop =
    !!yourPosition && yourPosition.rank <= (data?.entries.length ?? 0)

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8">
      <section className="mb-6 flex flex-col gap-4 rounded-lg border border-border bg-card p-5 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
            <Trophy className="size-6" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Leaderboard
            </p>
            <h1 className="truncate text-2xl font-bold tracking-normal text-foreground">
              Top Referral Points
            </h1>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Top 20 wallets ranked by spin points plus referral points
              {CONFIG_REFS.length > 1
                ? `, summed across ${CONFIG_REFS.length} packs.`
                : '.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => mutate()}
          disabled={isValidating}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border bg-secondary px-4 text-xs font-bold uppercase tracking-wider text-foreground transition hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-60"
        >
          <RefreshCw
            className={cn('size-4', isValidating && 'motion-safe:animate-spin')}
            aria-hidden="true"
          />
          Refresh
        </button>
      </section>

      {error ? (
        <ErrorState onRetry={() => mutate()} />
      ) : isLoading || !data ? (
        <LeaderboardSkeleton />
      ) : data.entries.length === 0 ? (
        <EmptyState />
      ) : (
        <section className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="grid grid-cols-[4rem_minmax(0,1fr)_8rem] border-b border-border bg-secondary/60 px-3 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground md:grid-cols-[4rem_minmax(0,1fr)_9rem_9rem_9rem]">
            <span>Rank</span>
            <span>Wallet</span>
            <span className="text-right">Total</span>
            <span className="hidden text-right md:block">Spin</span>
            <span className="hidden text-right md:block">Referral</span>
          </div>
          <div className="divide-y divide-border">
            {data.entries.map((entry) => (
              <LeaderboardRow
                key={entry.user}
                entry={entry}
                isCurrent={entry.user === address}
              />
            ))}
          </div>
          {yourPosition && !shownInTop && (
            <div className="border-t border-border bg-secondary/35 p-3">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Your position
              </p>
              <LeaderboardRow entry={yourPosition} isCurrent />
            </div>
          )}
        </section>
      )}
    </main>
  )
}

function LeaderboardRow({
  entry,
  isCurrent = false,
}: {
  entry: LeaderboardEntry | LeaderboardPosition
  isCurrent?: boolean
}) {
  return (
    <div
      className={cn(
        'grid min-h-14 grid-cols-[4rem_minmax(0,1fr)_8rem] items-center gap-0 px-3 py-3 md:grid-cols-[4rem_minmax(0,1fr)_9rem_9rem_9rem]',
        isCurrent && 'bg-primary/10 ring-1 ring-inset ring-primary/40',
      )}
    >
      <div className="font-mono text-sm font-bold tabular-nums text-muted-foreground">
        #{entry.rank}
      </div>
      <div className="min-w-0">
        <p className="flex min-w-0 items-center gap-2 font-mono text-sm font-bold text-foreground">
          <span className="truncate">{shortAddr(entry.user, 5)}</span>
          {isCurrent && (
            <span className="shrink-0 rounded bg-primary px-1.5 py-0.5 font-sans text-[10px] font-bold uppercase tracking-wider text-primary-foreground">
              You
            </span>
          )}
        </p>
      </div>
      <div className="text-right font-mono text-base font-bold tabular-nums text-primary">
        {formatPointString(entry.totalPoints)}
      </div>
      <div className="hidden text-right font-mono text-sm tabular-nums text-foreground md:block">
        {formatPointString(entry.spinPoints)}
      </div>
      <div className="hidden text-right font-mono text-sm tabular-nums text-buy md:block">
        {formatPointString(entry.referralPoints)}
      </div>
    </div>
  )
}

function LeaderboardSkeleton() {
  return (
    <section className="space-y-2 rounded-lg border border-border bg-card p-3">
      {Array.from({ length: 8 }).map((_, index) => (
        <div key={index} className="h-14 animate-pulse rounded-lg bg-muted" />
      ))}
    </section>
  )
}

function EmptyState() {
  return (
    <section className="flex flex-col items-center rounded-lg border border-border bg-card p-8 text-center">
      <Users className="size-10 text-muted-foreground" aria-hidden="true" />
      <h2 className="mt-4 text-lg font-bold tracking-normal text-foreground">
        No points yet
      </h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">
        Referral profiles will appear here after wallets initialize and spin packs.
      </p>
    </section>
  )
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <section className="rounded-lg border border-destructive/30 bg-destructive/10 p-5">
      <div className="flex items-center gap-2 text-destructive">
        <AlertCircle className="size-4" aria-hidden="true" />
        <h2 className="text-sm font-bold">Couldn&apos;t load leaderboard</h2>
      </div>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        The referral account scan did not complete. Try again in a moment.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex min-h-10 items-center rounded-lg bg-secondary px-4 text-xs font-bold uppercase tracking-wider text-foreground transition hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        Retry
      </button>
    </section>
  )
}
