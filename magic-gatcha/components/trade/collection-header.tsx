'use client'

import { Crown, Globe, Send as TwitterIcon, BadgeCheck } from 'lucide-react'
import { formatSol, formatCompact, formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { CollectionDetail } from '@/lib/types'

function Stat({
  label,
  children,
  className,
}: {
  label: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className="flex flex-col">
      <span className={cn('font-mono text-sm font-semibold leading-tight', className)}>
        {children}
      </span>
      <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
    </div>
  )
}

export function CollectionHeader({ detail }: { detail: CollectionDetail }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-border px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="h-12 w-12 overflow-hidden rounded-lg bg-muted">
          {detail.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={detail.image || '/placeholder.svg'}
              alt={detail.name}
              className="h-full w-full object-cover"
            />
          )}
        </div>
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-foreground">{detail.name}</span>
            {detail.verified && <BadgeCheck className="h-4 w-4 text-accent" />}
            <Crown className="h-3.5 w-3.5 text-rank" />
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            {detail.website && (
              <a href={detail.website} target="_blank" rel="noreferrer" aria-label="Website">
                <Globe className="h-3.5 w-3.5 hover:text-foreground" />
              </a>
            )}
            {detail.twitter && (
              <a
                href={`https://twitter.com/${detail.twitter}`}
                target="_blank"
                rel="noreferrer"
                aria-label="Twitter"
              >
                <TwitterIcon className="h-3.5 w-3.5 hover:text-foreground" />
              </a>
            )}
          </div>
        </div>
      </div>

      <Stat label="Buy Now" className="text-buy">
        {formatSol(detail.floor)}
      </Stat>
      <Stat label="Sell Now" className="text-sell">
        {formatSol(detail.sellNow)}
      </Stat>
      <Stat label="Listed / Supply">
        {detail.listed}/{formatCompact(detail.supply)} ({detail.listedPct}%)
      </Stat>
      <Stat label="Volume 24h">{formatCompact(detail.volume24h)}</Stat>
      <Stat label="Volume All">{formatCompact(detail.volumeAll)}</Stat>
      <Stat label="Sales 24h">{detail.sales24h}</Stat>
      <Stat
        label="Price Δ 24h"
        className={detail.change24h >= 0 ? 'text-up' : 'text-down'}
      >
        {formatPct(detail.change24h)}
      </Stat>
    </div>
  )
}
