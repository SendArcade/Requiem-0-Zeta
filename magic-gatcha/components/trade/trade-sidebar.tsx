'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { formatSol } from '@/lib/format'
import type { CollectionDetail } from '@/lib/types'

type Side = 'buy' | 'sell'

interface Props {
  detail: CollectionDetail
  tensorCollectionUrl: string
}

export function TradeSidebar({
  detail,
  tensorCollectionUrl,
}: Props) {
  const [side, setSide] = useState<Side>('buy')

  return (
    <div className="flex flex-col border-r border-border bg-card">
      <div className="grid grid-cols-2 gap-2 p-3">
        <button
          type="button"
          onClick={() => setSide('buy')}
          className={cn(
            'rounded-md border py-2 text-sm font-semibold transition-colors',
            side === 'buy'
              ? 'border-buy bg-buy/10 text-buy'
              : 'border-border text-muted-foreground hover:text-foreground',
          )}
        >
          {'BUY'}
        </button>
        <button
          type="button"
          onClick={() => setSide('sell')}
          className={cn(
            'rounded-md border py-2 text-sm font-semibold transition-colors',
            side === 'sell'
              ? 'border-sell bg-sell/10 text-sell'
              : 'border-border text-muted-foreground hover:text-foreground',
          )}
        >
          {'SELL'}
        </button>
      </div>

      <div className="flex flex-col gap-4 p-3">
        {side === 'buy' && (
          <p className="rounded-md border border-border bg-secondary p-3 text-sm leading-relaxed text-muted-foreground">
            {'Use Buy on an NFT card to open its Tensor mint page.'}
          </p>
        )}

        {side === 'sell' && (
          <div className="flex flex-col gap-3">
            <div className="rounded-md border border-border bg-secondary p-3 text-center">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">
                {'Instant sell quote'}
              </div>
              <div className="mt-1 font-mono text-lg font-semibold text-sell">
                {formatSol(detail.sellNow)}
              </div>
            </div>
            <a
              href={tensorCollectionUrl}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-11 items-center justify-center rounded-md bg-sell px-3 py-3 text-sm font-semibold text-sell-foreground transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {'SELL NOW'}
            </a>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              {'Opens this collection on Tensor so you can sell from there.'}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
