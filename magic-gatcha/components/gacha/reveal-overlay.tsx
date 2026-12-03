'use client'

import { useEffect, useState } from 'react'
import {
  HandCoins,
  Loader2,
  X,
  Sparkles,
  RefreshCw,
  Share2,
  Wallet,
  ExternalLink,
} from 'lucide-react'
import { RARITY_META, type GachaResult } from '@/lib/gacha'
import { fmtSolPrecise, shortAddr } from '@/lib/format'
import { Confetti } from '@/components/gacha/confetti'
import { SparkField } from '@/components/gacha/spark-field'
import { useGachaSfx } from '@/components/gacha/use-gacha-sfx'
import { WinShareDialog } from '@/components/gacha/win-share-dialog'
import { tensorUrlForResult } from '@/lib/tensor'
import { nftImageVariantUrl } from '@/lib/nft-image'

interface Props {
  result: GachaResult
  buybackPct: number
  packImage: string
  onClose: () => void
  onAgain: () => void
  onBuyback: (result: GachaResult) => Promise<void>
}

export function RevealOverlay({
  result,
  buybackPct,
  packImage,
  onClose,
  onAgain,
  onBuyback,
}: Props) {
  const [flipped, setFlipped] = useState(false)
  const [acceptingBuyback, setAcceptingBuyback] = useState(false)
  const [buybackError, setBuybackError] = useState<string | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const playSfx = useGachaSfx()
  const meta = RARITY_META[result.tier]
  const big = result.tier === 'epic' || result.tier === 'legendary'
  const tensorUrl = tensorUrlForResult(result)
  const buybackValue = result.value * (buybackPct / 100)
  const attributes = result.nft.attributes
    .filter((attribute) => {
      const value = String(attribute.value).trim()
      return (
        value &&
        value.toLowerCase() !== 'none' &&
        !/attributes|count/i.test(attribute.trait_type)
      )
    })
    .slice(0, 6)
  const hasRank = result.nft.rank > 0
  const rankLabel = hasRank
    ? `#${result.nft.rank.toLocaleString()}`
    : null

  // Flip the card from its back to the NFT shortly after mount.
  useEffect(() => {
    const t = setTimeout(() => setFlipped(true), 450)
    return () => clearTimeout(t)
  }, [])

  const acceptBuyback = async () => {
    if (acceptingBuyback) return
    playSfx('buyback')
    setAcceptingBuyback(true)
    setBuybackError(null)
    try {
      await onBuyback(result)
      setAcceptingBuyback(false)
      onClose()
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setBuybackError(
        /reject|declin|cancel/i.test(message)
          ? 'Transaction was not signed.'
          : message,
      )
      setAcceptingBuyback(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      {/* backdrop */}
      <button
        type="button"
        aria-label="Close reveal"
        onClick={onClose}
        className="absolute inset-0 bg-background/90 backdrop-blur-md"
      />

      {/* radial rarity glow */}
      <div
        className="gacha-reveal-ambient pointer-events-none absolute"
        style={{ background: meta.glow }}
        aria-hidden
      />
      <div
        className="gacha-reveal-flash pointer-events-none absolute"
        style={{ background: meta.glow }}
        aria-hidden
      />
      <SparkField
        color={meta.token}
        count={big ? 42 : 26}
        className="opacity-90"
      />

      {big && (
        <Confetti
          count={result.tier === 'legendary' ? 90 : 60}
          colors={[meta.glow, 'var(--primary)', 'oklch(0.82 0.16 80)', 'white']}
        />
      )}

      <div className="relative z-10 flex max-h-[calc(100svh-2rem)] w-full max-w-sm flex-col items-center overflow-y-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-0 top-0 z-20 rounded-full border border-border bg-card p-1.5 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <X className="size-4" />
        </button>

        {/* rarity banner */}
        <div
          className="mb-4 flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-bold uppercase tracking-[0.2em] anim-card-rise"
          style={{ borderColor: meta.token, color: meta.token }}
        >
          <Sparkles className="size-3.5" />
          {meta.label}
        </div>

        {/* flip card */}
        <div className="gacha-reveal-card-stage anim-card-rise">
          <div
            className={[
              'gacha-reveal-card relative aspect-[3/4] w-64',
              flipped ? 'is-flipped' : '',
            ].join(' ')}
            style={{
              borderColor: meta.token,
            }}
          >
            {/* back */}
            <div
              className="gacha-reveal-card-face absolute inset-0 overflow-hidden rounded-2xl border"
              style={{
                borderColor: meta.token,
                boxShadow: `0 0 40px ${meta.glow}`,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/gacha/card-back.png"
                alt=""
                className="h-full w-full object-cover"
              />
            </div>

            {/* front (NFT) */}
            <div
              className="gacha-reveal-card-face gacha-reveal-card-front card-shimmer absolute inset-0 overflow-hidden rounded-2xl border"
              style={{
                borderColor: meta.token,
                boxShadow: `0 0 50px ${meta.glow}`,
              }}
            >
              <span className="gacha-reveal-card-gloss" aria-hidden />
              {acceptingBuyback && (
                <span className="sold-tape" aria-hidden>
                  <span className="sold-tape-track">
                    BUYBACK ACCEPTED BUYBACK ACCEPTED BUYBACK ACCEPTED&nbsp;
                  </span>
                </span>
              )}
              {result.nft.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={nftImageVariantUrl(result.nft.image, 'reveal')}
                  alt={result.nft.name}
                  decoding="async"
                  fetchPriority="high"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-card text-muted-foreground">
                  {result.nft.name}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* details */}
        <div className="mt-3 w-full rounded-xl border border-border bg-card/85 px-3 py-2.5 backdrop-blur anim-card-rise">
          <div className="flex items-start justify-between gap-3">
            <p className="min-w-0 truncate text-sm font-bold text-foreground">
              {result.nft.name}
            </p>
            <div className="flex shrink-0 items-baseline gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Value
              </span>
              <span
                className="font-mono text-base font-bold tabular-nums"
                style={{ color: meta.token }}
              >
                {fmtSolPrecise(result.value)}
              </span>
              <span className="text-[10px] font-semibold uppercase text-muted-foreground">
                SOL
              </span>
            </div>
          </div>
          {result.collection && (
            <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="shrink-0">Collection</span>
              {tensorUrl ? (
                <a
                  href={tensorUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`View ${result.collection.name} on Tensor`}
                  className="inline-flex min-w-0 items-center gap-1 font-semibold text-primary underline-offset-2 transition hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="truncate">{result.collection.name}</span>
                  <ExternalLink className="size-3 shrink-0" aria-hidden />
                </a>
              ) : (
                <span className="truncate font-semibold text-foreground">
                  {result.collection.name}
                </span>
              )}
            </div>
          )}
          {(rankLabel || attributes.length > 0) && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {rankLabel && (
                <span className="rounded border border-border/80 bg-secondary/60 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-foreground">
                  Rank {rankLabel}
                </span>
              )}
              {attributes.map((attribute) => (
                <span
                  key={`${attribute.trait_type}-${attribute.value}`}
                  title={`${attribute.trait_type}: ${attribute.value}`}
                  className="max-w-full truncate rounded border border-border/80 bg-secondary/60 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-foreground"
                >
                  {String(attribute.value)}
                </span>
              ))}
            </div>
          )}
          {result.nft.owner && (
            <p className="mt-1.5 truncate text-[11px] text-muted-foreground">
              Holder {shortAddr(result.nft.owner)}
            </p>
          )}
        </div>

        {/* actions */}
        <div className="mt-4 grid w-full gap-2">
          <button
            type="button"
            onClick={acceptBuyback}
            disabled={acceptingBuyback}
            aria-busy={acceptingBuyback}
            className="flex min-h-14 items-center justify-center gap-3 rounded-xl border border-buy/50 bg-buy px-4 py-3 text-sm font-bold text-buy-foreground shadow-lg shadow-buy/10 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            {acceptingBuyback ? (
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-buy-foreground/15">
                <Loader2 className="size-4 animate-spin" />
              </span>
            ) : (
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-buy-foreground/15">
                <HandCoins className="size-5" />
              </span>
            )}
            <span className="flex flex-col items-start leading-tight">
              <span>{acceptingBuyback ? 'Opening Wallet' : 'Instant Buyback'}</span>
              <span className="font-mono text-xs font-semibold tabular-nums opacity-80">
                Receive {fmtSolPrecise(buybackValue)} SOL now
              </span>
            </span>
          </button>
          {buybackError && (
            <p
              role="alert"
              className="rounded-md border border-sell/30 bg-sell/10 px-3 py-2 text-xs text-sell"
            >
              {buybackError}
            </p>
          )}
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            disabled={acceptingBuyback}
            className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-primary/50 bg-primary/10 px-4 py-3 text-sm font-bold text-primary transition hover:bg-primary/20 disabled:cursor-not-allowed disabled:opacity-70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <Share2 className="size-4" />
            Share Win
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={acceptingBuyback}
              className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-buy/40 bg-buy/10 px-4 py-3 text-sm font-bold text-buy transition hover:bg-buy/20 disabled:cursor-not-allowed disabled:opacity-70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <Wallet className="size-4" />
              Keep
            </button>
            <button
              type="button"
              onClick={onAgain}
              disabled={acceptingBuyback}
              className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-bold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <RefreshCw className="size-4" />
              Open Again
            </button>
          </div>
        </div>
      </div>
      {shareOpen && (
        <WinShareDialog
          result={result}
          packImage={packImage}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  )
}
