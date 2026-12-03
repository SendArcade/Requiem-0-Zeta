'use client'

import { RARITY_META, type GachaResult, type Rarity } from '@/lib/gacha'
import { fmtSolPrecise, shortAddr } from '@/lib/format'
import { nftImageVariantUrl } from '@/lib/nft-image'

export interface OpeningEntry {
  id: string
  mint?: string
  who: string
  ago: string
  name: string
  image: string | null
  tier: Rarity
  value: number
  signature?: string
  explorerUrl?: string
}

export function resultToEntry(r: GachaResult, who: string): OpeningEntry {
  return {
    id: r.signature ?? `${r.nft.id}-${Date.now()}`,
    mint: r.mint,
    who,
    ago: 'just now',
    name: r.nft.name,
    image: r.nft.image,
    tier: r.tier,
    value: r.value,
    signature: r.signature,
    explorerUrl: r.explorerUrl,
  }
}

export function RecentOpenings({
  entries,
  loading = false,
  error = null,
  onRetry,
}: {
  entries: OpeningEntry[]
  loading?: boolean
  error?: string | null
  onRetry?: () => void
}) {
  return (
    <div className="rounded-xl border border-border bg-card/60">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
          Recent Openings
        </h2>
        <span className="size-2 animate-pulse rounded-full bg-buy" aria-hidden />
      </div>
      <ul className="divide-y divide-border">
        {loading && entries.length === 0 && (
          Array.from({ length: 4 }).map((_, index) => (
            <li key={index} className="flex items-center gap-3 px-4 py-2.5">
              <div className="size-9 shrink-0 animate-pulse rounded-md bg-muted" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-3 w-3/4 animate-pulse rounded bg-muted" />
                <div className="h-2.5 w-1/2 animate-pulse rounded bg-muted" />
              </div>
              <div className="h-8 w-12 animate-pulse rounded bg-muted" />
            </li>
          ))
        )}
        {error && (
          <li className="px-4 py-5 text-center">
            <p className="text-xs text-sell">{error}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-3 min-h-10 rounded-lg border border-border px-3 text-xs font-semibold text-foreground transition hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                Retry
              </button>
            )}
          </li>
        )}
        {!loading && !error && entries.length === 0 && (
          <li className="px-4 py-6 text-center text-xs text-muted-foreground">
            No delivered prizes yet. Confirmed rewards will appear here.
          </li>
        )}
        {entries.map((e) => {
          const meta = RARITY_META[e.tier]
          return (
            <li key={e.id}>
              <a
                href={e.explorerUrl}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <div
                  className="size-9 shrink-0 overflow-hidden rounded-md border"
                  style={{ borderColor: meta.token }}
                >
                  {e.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={nftImageVariantUrl(e.image, 'thumb')}
                      alt=""
                      decoding="async"
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="h-full w-full bg-muted" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-foreground">
                    {e.name}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {e.ago} by {shortAddr(e.who)}
                  </p>
                </div>
                <div className="text-right">
                  <p
                    className="text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: meta.token }}
                  >
                    {meta.label}
                  </p>
                  <p className="text-xs text-primary">{fmtSolPrecise(e.value)} ◎</p>
                </div>
              </a>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
