'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { CollectionDetail } from '@/lib/types'

export interface FilterState {
  onlyListed: boolean
  minPrice: string
  maxPrice: string
  traits: Record<string, Set<string>>
}

interface Props {
  detail: CollectionDetail
  filters: FilterState
  onChange: (next: FilterState) => void
}

function Section({
  title,
  children,
  defaultOpen = false,
}: {
  title: string
  children: React.ReactNode
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="border-b border-border">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between py-3 text-xs font-semibold uppercase tracking-wide text-foreground"
      >
        {title}
        <ChevronDown
          className={cn('h-4 w-4 text-muted-foreground transition-transform', open && 'rotate-180')}
        />
      </button>
      {open && <div className="pb-3">{children}</div>}
    </div>
  )
}

export function FiltersPanel({ detail, filters, onChange }: Props) {
  function toggleTrait(tt: string, value: string) {
    const next = { ...filters, traits: { ...filters.traits } }
    const set = new Set(next.traits[tt] ?? [])
    if (set.has(value)) set.delete(value)
    else set.add(value)
    if (set.size === 0) delete next.traits[tt]
    else next.traits[tt] = set
    onChange(next)
  }

  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between py-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-foreground">
          {'Listed only'}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={filters.onlyListed}
          aria-label="Show listed NFTs only"
          onClick={() => onChange({ ...filters, onlyListed: !filters.onlyListed })}
          className={cn(
            'relative h-6 w-11 shrink-0 rounded-full border border-border transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
            filters.onlyListed ? 'bg-accent' : 'bg-secondary',
          )}
        >
          <span
            className={cn(
              'absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-background shadow-sm transition-transform',
              filters.onlyListed && 'translate-x-5',
            )}
          />
        </button>
      </div>

      <Section title="Price" defaultOpen>
        <div className="flex items-center gap-2">
          <input
            inputMode="decimal"
            aria-label="Minimum price in SOL"
            placeholder="Min"
            value={filters.minPrice}
            onChange={(e) => onChange({ ...filters, minPrice: e.target.value })}
            className="w-full rounded border border-border bg-input px-2 py-1.5 font-mono text-base text-foreground outline-none focus:border-accent lg:text-xs"
          />
          <span className="text-muted-foreground">{'-'}</span>
          <input
            inputMode="decimal"
            aria-label="Maximum price in SOL"
            placeholder="Max"
            value={filters.maxPrice}
            onChange={(e) => onChange({ ...filters, maxPrice: e.target.value })}
            className="w-full rounded border border-border bg-input px-2 py-1.5 font-mono text-base text-foreground outline-none focus:border-accent lg:text-xs"
          />
        </div>
      </Section>

      {detail.topTraits.map((trait) => (
        <Section key={trait.trait_type} title={trait.trait_type}>
          <div className="flex max-h-56 flex-col gap-1 overflow-y-auto pr-1">
            {trait.values.map((v) => {
              const active = filters.traits[trait.trait_type]?.has(v.value)
              return (
                <button
                  key={v.value}
                  type="button"
                  onClick={() => toggleTrait(trait.trait_type, v.value)}
                  className={cn(
                    'flex items-center justify-between rounded px-2 py-1.5 text-left text-xs transition-colors',
                    active
                      ? 'bg-accent/15 text-foreground'
                      : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className={cn(
                        'h-3 w-3 rounded-sm border',
                        active ? 'border-accent bg-accent' : 'border-muted-foreground',
                      )}
                    />
                    {v.value}
                  </span>
                  <span className="font-mono text-muted-foreground">{v.count}</span>
                </button>
              )
            })}
          </div>
        </Section>
      ))}
    </div>
  )
}
