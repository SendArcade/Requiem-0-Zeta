'use client'

import { useState } from 'react'
import { Heart, Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatSol } from '@/lib/format'
import type { NftItem } from '@/lib/types'
import { nftImageSrcSet, nftImageVariantUrl } from '@/lib/nft-image'

interface Props {
  item: NftItem
  fallbackImage?: string | null
  onOpen: (item: NftItem) => void
  tensorUrl: string
}

export function NftCard({ item, fallbackImage, onOpen, tensorUrl }: Props) {
  const [fav, setFav] = useState(false)
  const [imgError, setImgError] = useState(false)
  const num = item.name.split('#')[1] ?? item.name
  const src = (!imgError && item.image) || fallbackImage || null

  return (
    <div
      className={cn(
        'group flex flex-col overflow-hidden rounded-lg border bg-card transition-colors',
        'border-border hover:border-muted-foreground/40',
      )}
    >
      <button
        type="button"
        onClick={() => onOpen(item)}
        aria-label={`View details for ${item.name}`}
        className="relative aspect-square w-full overflow-hidden bg-muted"
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={nftImageVariantUrl(src, 'card')}
            srcSet={nftImageSrcSet(src)}
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            alt={item.name}
            decoding="async"
            loading="lazy"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center font-mono text-xs text-muted-foreground">
            {`#${num}`}
          </div>
        )}
      </button>

      <div className="flex items-center justify-between px-2 pt-2 text-xs">
        <span className="flex items-center gap-1 rounded bg-secondary px-1.5 py-0.5 font-mono text-rank">
          <Heart className="h-3 w-3 fill-current" aria-hidden />
          {item.rank}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Favorite"
            onClick={() => setFav((f) => !f)}
            className="text-muted-foreground hover:text-foreground"
          >
            <Star className={cn('h-3.5 w-3.5', fav && 'fill-accent text-accent')} />
          </button>
          <span className="font-mono text-muted-foreground">#{num}</span>
        </div>
      </div>

      <div className="flex items-center justify-between px-2 pb-2 pt-1">
        <span className="font-mono text-sm font-semibold text-foreground">
          {item.listed ? formatSol(item.price) : '—'}
        </span>
        <a
          href={tensorUrl}
          target="_blank"
          rel="noreferrer"
          className={cn(
            'rounded px-2 py-1 font-mono text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            'bg-secondary text-foreground hover:bg-accent hover:text-accent-foreground',
          )}
        >
          BUY
        </a>
      </div>
    </div>
  )
}
