'use client'

import { X } from 'lucide-react'
import { formatSol, shortAddr } from '@/lib/format'
import type { NftItem } from '@/lib/types'
import { nftImageVariantUrl } from '@/lib/nft-image'

interface Props {
  item: NftItem | null
  onClose: () => void
  tensorUrl: string
}

export function ItemModal({ item, onClose, tensorUrl }: Props) {
  if (!item) return null
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4"
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border bg-card md:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="aspect-square w-full bg-muted md:w-1/2">
          {item.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={nftImageVariantUrl(item.image, 'large')}
              alt={item.name}
              decoding="async"
              className="h-full w-full object-cover"
            />
          )}
        </div>
        <div className="flex w-full flex-col p-4 md:w-1/2">
          <div className="flex items-start justify-between">
            <h2 className="text-lg font-semibold text-foreground">{item.name}</h2>
            <button type="button" onClick={onClose} aria-label="Close">
              <X className="h-5 w-5 text-muted-foreground hover:text-foreground" />
            </button>
          </div>
          <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
            <span>Rank #{item.rank}</span>
            {item.owner && <span>Owner {shortAddr(item.owner)}</span>}
            {item.compressed && <span className="text-accent">cNFT</span>}
          </div>

          <div className="mt-3 grid max-h-48 grid-cols-2 gap-1.5 overflow-y-auto">
            {item.attributes.map((a) => (
              <div
                key={`${a.trait_type}-${a.value}`}
                className="rounded border border-border bg-secondary px-2 py-1"
              >
                <div className="text-[10px] leading-3 uppercase text-muted-foreground">
                  {a.trait_type}
                </div>
                <div className="truncate text-[11px] leading-4 text-foreground">
                  {String(a.value)}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-auto pt-4">
            <div className="mb-2 flex items-baseline justify-between">
              <span className="text-xs uppercase text-muted-foreground">Price</span>
              <span className="font-mono text-lg font-semibold text-foreground">
                {item.listed ? formatSol(item.price) : 'Unlisted'}
              </span>
            </div>
            <a
              href={tensorUrl}
              target="_blank"
              rel="noreferrer"
              className="flex w-full items-center justify-center rounded-md bg-buy py-3 text-sm font-semibold text-buy-foreground transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              BUY ON TENSOR
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
