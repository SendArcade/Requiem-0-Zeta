'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  FastForward,
  HandCoins,
  Loader2,
  RefreshCw,
  Share2,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react'
import {
  bestTurboShareResult,
  RARITY_META,
  type GachaResult,
  type TurboAttemptOutcome,
  type TurboOpenOutcome,
} from '@/lib/gacha'
import { fmtSolPrecise } from '@/lib/format'
import { Confetti } from '@/components/gacha/confetti'
import { SparkField } from '@/components/gacha/spark-field'
import { useGachaSfx } from '@/components/gacha/use-gacha-sfx'
import { nftImageVariantUrl } from '@/lib/nft-image'

interface Props {
  outcome: TurboOpenOutcome
  buybackPct: number
  onClose: () => void
  onAgain: () => void
  onShareResult: (result: GachaResult) => void
  /** Accepts the buyback for every kept prize; resolves when it lands. */
  onBuybackKept: (outcome: TurboOpenOutcome) => Promise<void>
}

/** How long each attempt "spins" on its card back before flipping. */
const SPIN_MS = 850
/** Pause on a revealed outcome before the next attempt starts. */
const DWELL_MS = 1100

type Stage =
  | { step: 'spinning'; index: number }
  | { step: 'revealed'; index: number }
  | { step: 'summary' }

function attemptSfx(attempt: TurboAttemptOutcome): 'rare' | 'reveal' | 'buyback' {
  if (attempt.kind === 'buyback') return 'buyback'
  return attempt.tier === 'epic' || attempt.tier === 'legendary'
    ? 'rare'
    : 'reveal'
}

/**
 * Batched resolution view for a turbo open. Settlement is atomic on-chain —
 * every attempt's outcome is already known — but the view replays them as a
 * sequence of automated spins: each slot spins up, flips to its outcome, and
 * the tape ends on a summary of what was kept vs paid out.
 */
export function TurboRevealOverlay({
  outcome,
  buybackPct,
  onClose,
  onAgain,
  onShareResult,
  onBuybackKept,
}: Props) {
  const playSfx = useGachaSfx()
  const total = outcome.attempts.length
  const [stage, setStage] = useState<Stage>(
    total > 0 ? { step: 'spinning', index: 0 } : { step: 'summary' },
  )
  const [buybackState, setBuybackState] = useState<'idle' | 'working' | 'done'>(
    'idle',
  )
  const [buybackError, setBuybackError] = useState<string | null>(null)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])

  const keptValueSol = useMemo(
    () =>
      outcome.attempts.reduce(
        (sum, attempt) =>
          attempt.kind === 'deliver' ? sum + (attempt.result?.value ?? 0) : sum,
        0,
      ),
    [outcome.attempts],
  )
  const keptBuybackSol = keptValueSol * (buybackPct / 100)
  const bestShareResult = useMemo(
    () => bestTurboShareResult(outcome),
    [outcome],
  )

  const acceptKeptBuyback = async () => {
    if (buybackState !== 'idle') return
    playSfx('buyback')
    setBuybackState('working')
    setBuybackError(null)
    try {
      await onBuybackKept(outcome)
      setBuybackState('done')
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setBuybackError(
        /reject|declin|cancel/i.test(message)
          ? 'Transaction was not signed.'
          : message,
      )
      setBuybackState('idle')
    }
  }

  const revealedCount =
    stage.step === 'summary'
      ? total
      : stage.step === 'revealed'
        ? stage.index + 1
        : stage.index

  const current =
    stage.step === 'summary' ? null : outcome.attempts[stage.index] ?? null

  // Drive the tape: spin → reveal (+sfx) → dwell → next attempt → summary.
  useEffect(() => {
    const schedule = (fn: () => void, ms: number) => {
      const t = setTimeout(fn, ms)
      timers.current.push(t)
    }
    if (stage.step === 'spinning') {
      playSfx('drop')
      schedule(() => setStage({ step: 'revealed', index: stage.index }), SPIN_MS)
    } else if (stage.step === 'revealed') {
      const attempt = outcome.attempts[stage.index]
      if (attempt) playSfx(attemptSfx(attempt))
      schedule(
        () =>
          setStage(
            stage.index + 1 < total
              ? { step: 'spinning', index: stage.index + 1 }
              : { step: 'summary' },
          ),
        DWELL_MS,
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage])

  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach(clearTimeout)
  }, [])

  const skipToSummary = () => {
    timers.current.forEach(clearTimeout)
    timers.current = []
    setStage({ step: 'summary' })
  }

  const bigWin = useMemo(
    () =>
      outcome.attempts.some(
        (attempt) =>
          attempt.kind === 'deliver' &&
          (attempt.tier === 'epic' || attempt.tier === 'legendary'),
      ),
    [outcome.attempts],
  )
  const showBigGlow =
    stage.step !== 'summary'
      ? current?.kind === 'deliver' &&
        (current.tier === 'epic' || current.tier === 'legendary') &&
        stage.step === 'revealed'
      : bigWin

  const accent =
    stage.step === 'summary'
      ? RARITY_META[bigWin ? 'legendary' : 'rare']
      : RARITY_META[current?.tier ?? 'common']

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close turbo results"
        onClick={onClose}
        className="absolute inset-0 bg-background/90 backdrop-blur-md"
      />

      <div
        className="gacha-reveal-ambient pointer-events-none absolute"
        style={{ background: accent.glow }}
        aria-hidden
      />
      <SparkField color={accent.token} count={showBigGlow ? 42 : 22} className="opacity-80" />
      {showBigGlow && (
        <Confetti
          count={70}
          colors={[accent.glow, 'var(--primary)', 'oklch(0.82 0.16 80)', 'white']}
        />
      )}

      {/* Outside the scroll container: a negative offset inside it gets
          clipped by overflow-y-auto. */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute right-4 top-4 z-20 rounded-full border border-border bg-card p-1.5 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <X className="size-4" />
      </button>

      <div className="relative z-10 flex max-h-[calc(100svh-2rem)] w-full max-w-md flex-col items-center overflow-y-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">

        {/* progress rail: one slot per attempt */}
        <div className="mb-3 flex flex-wrap items-center justify-center gap-2 p-1" role="status" aria-label={`Spin ${Math.min(revealedCount + 1, total)} of ${total}`}>
          {outcome.attempts.map((attempt, index) => {
            const revealed = index < revealedCount
            const active = stage.step !== 'summary' && index === stage.index
            const meta = RARITY_META[attempt.tier]
            return (
              <div
                key={attempt.index}
                className={[
                  'relative aspect-[3/4] w-11 overflow-hidden rounded-md border transition-all',
                  // In-place highlight only: the slot must never translate,
                  // or it escapes the rail and gets clipped by the scroll
                  // container.
                  active
                    ? 'scale-110 border-primary shadow-[0_0_10px_color-mix(in_oklch,var(--primary)_60%,transparent)] motion-safe:animate-pulse'
                    : '',
                  revealed ? '' : 'border-border',
                ].join(' ')}
                style={revealed ? { borderColor: meta.token } : undefined}
              >
                {revealed && attempt.result?.nft.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={nftImageVariantUrl(attempt.result.nft.image, 'thumb')}
                    alt=""
                    decoding="async"
                    className={[
                      'h-full w-full object-cover',
                      attempt.kind === 'buyback' ? 'opacity-50 saturate-50' : '',
                    ].join(' ')}
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src="/gacha/card-back.png"
                    alt=""
                    className={['h-full w-full object-cover', revealed ? '' : 'opacity-60'].join(' ')}
                  />
                )}
                {revealed && attempt.kind === 'buyback' && (
                  <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-0.5 bg-background/80 py-0.5 text-[8px] font-bold text-buy">
                    <HandCoins className="size-2.5" />
                    SOL
                  </span>
                )}
              </div>
            )
          })}
        </div>

        {stage.step !== 'summary' && current ? (
          <>
            {/* current attempt: big flip card */}
            <div
              className="mb-3 flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-bold uppercase tracking-[0.2em] anim-card-rise"
              style={{ borderColor: accent.token, color: accent.token }}
            >
              <Sparkles className="size-3.5" />
              {stage.step === 'spinning'
                ? `Spin ${stage.index + 1} of ${total}`
                : current.kind === 'buyback'
                  ? `${accent.label} · Instant Buyback`
                  : accent.label}
            </div>

            <div className="gacha-reveal-card-stage">
              <div
                className={[
                  'gacha-reveal-card relative aspect-[3/4] w-56',
                  stage.step === 'revealed' ? 'is-flipped' : '',
                ].join(' ')}
                style={{ borderColor: accent.token }}
              >
                <div
                  className="gacha-reveal-card-face absolute inset-0 overflow-hidden rounded-2xl border"
                  style={{
                    borderColor: stage.step === 'revealed' ? accent.token : 'var(--border)',
                    boxShadow: stage.step === 'revealed' ? `0 0 40px ${accent.glow}` : undefined,
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/gacha/card-back.png" alt="" className="h-full w-full object-cover" />
                </div>
                <div
                  className="gacha-reveal-card-face gacha-reveal-card-front card-shimmer absolute inset-0 overflow-hidden rounded-2xl border"
                  style={{ borderColor: accent.token, boxShadow: `0 0 50px ${accent.glow}` }}
                >
                  <span className="gacha-reveal-card-gloss" aria-hidden />
                  {current.result?.nft.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={nftImageVariantUrl(current.result.nft.image, 'reveal')}
                      alt={current.result.nft.name}
                      decoding="async"
                      fetchPriority="high"
                      className={[
                        'h-full w-full object-cover',
                        current.kind === 'buyback' ? 'opacity-70 saturate-75' : '',
                      ].join(' ')}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-card px-3 text-center text-sm text-muted-foreground">
                      {current.result?.nft.name ?? 'Prize'}
                    </div>
                  )}
                  {current.kind === 'buyback' && stage.step === 'revealed' && (
                    <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-background/85 py-2 text-xs font-bold text-buy">
                      <HandCoins className="size-3.5" />
                      +{fmtSolPrecise(current.payoutSol)} SOL to your wallet
                    </span>
                  )}
                </div>
              </div>
            </div>

            <p className="mt-3 min-h-5 text-sm text-muted-foreground" role="status">
              {stage.step === 'revealed' && current.result
                ? current.kind === 'deliver'
                  ? `${current.result.nft.name} — kept, on its way to your wallet`
                  : `${current.result.nft.name} — below your keep threshold, bought back instantly`
                : ' '}
            </p>

            <button
              type="button"
              onClick={skipToSummary}
              className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-card/80 px-4 py-2 text-xs font-bold uppercase tracking-wider text-muted-foreground transition hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <FastForward className="size-3.5" />
              Reveal All
            </button>
          </>
        ) : (
          <>
            {/* summary */}
            <div className="w-full rounded-xl border border-border bg-card/85 p-4 backdrop-blur anim-card-rise">
              <h2 className="text-center text-sm font-bold uppercase tracking-wider text-foreground">
                Turbo Results
              </h2>
              <div className="mt-3 grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-border bg-border text-center">
                {[
                  { label: 'Spins', value: String(total) },
                  { label: 'NFTs Kept', value: String(outcome.keptCount) },
                  {
                    label: 'Instant Payout',
                    value: `${fmtSolPrecise(outcome.totalPayoutSol)} SOL`,
                  },
                ].map((s) => (
                  <div key={s.label} className="bg-card px-2 py-2.5">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      {s.label}
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-foreground">{s.value}</p>
                  </div>
                ))}
              </div>

              <ul className="mt-3 flex max-h-52 flex-col gap-1.5 overflow-y-auto">
                {outcome.attempts.map((attempt) => {
                  const meta = RARITY_META[attempt.tier]
                  const shareResult =
                    attempt.kind === 'deliver' ? attempt.result : null
                  return (
                    <li
                      key={attempt.index}
                      className="flex items-center gap-2.5 rounded-lg border border-border/70 bg-secondary/40 px-2.5 py-1.5"
                    >
                      <span
                        className="relative aspect-square w-8 shrink-0 overflow-hidden rounded border"
                        style={{ borderColor: meta.token }}
                      >
                        {attempt.result?.nft.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={nftImageVariantUrl(attempt.result.nft.image, 'thumb')}
                            alt=""
                            decoding="async"
                            className={[
                              'h-full w-full object-cover',
                              attempt.kind === 'buyback' ? 'opacity-50 saturate-50' : '',
                            ].join(' ')}
                          />
                        ) : (
                          <span className="block h-full w-full bg-card" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-foreground">
                          {attempt.result?.nft.name ?? `Spin ${attempt.index + 1}`}
                        </span>
                        <span
                          className="block text-[10px] font-bold uppercase tracking-wider"
                          style={{ color: meta.token }}
                        >
                          {meta.label}
                        </span>
                      </span>
                      {attempt.kind === 'deliver' ? (
                        <span className="flex shrink-0 items-center gap-1.5">
                          <span className="flex items-center gap-1 text-[11px] font-bold text-foreground">
                            <Wallet className="size-3 text-muted-foreground" />
                            Kept
                          </span>
                          {shareResult && (
                            <button
                              type="button"
                              aria-label={`Share ${shareResult.nft.name}`}
                              title={`Share ${shareResult.nft.name}`}
                              onClick={() => onShareResult(shareResult)}
                              disabled={buybackState === 'working'}
                              className="flex size-8 items-center justify-center rounded-full border border-border bg-background text-muted-foreground transition hover:border-primary/50 hover:bg-primary/10 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                            >
                              <Share2 className="size-3.5" />
                            </button>
                          )}
                        </span>
                      ) : (
                        <span className="flex shrink-0 items-center gap-1 font-mono text-[11px] font-bold tabular-nums text-buy">
                          <HandCoins className="size-3" />
                          +{fmtSolPrecise(attempt.payoutSol)}
                        </span>
                      )}
                    </li>
                  )
                })}
              </ul>

              <p className="mt-3 text-center text-[11px] leading-snug text-muted-foreground">
                Kept NFTs deliver to your wallet automatically; instant buybacks
                are paid out as they resolve. Paid{' '}
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {fmtSolPrecise(outcome.totalPaidSol)} SOL
                </span>{' '}
                for {total} {total === 1 ? 'spin' : 'spins'}.
              </p>
            </div>

            {bestShareResult && (
              <button
                type="button"
                onClick={() => onShareResult(bestShareResult)}
                disabled={buybackState === 'working'}
                className="mt-4 flex min-h-14 w-full items-center justify-center gap-3 rounded-xl border border-primary/50 bg-primary/10 px-4 py-3 text-sm font-bold text-primary transition hover:bg-primary/20 disabled:cursor-not-allowed disabled:opacity-70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15">
                  <Share2 className="size-5" />
                </span>
                <span className="flex min-w-0 flex-col items-start leading-tight">
                  <span>Share Best Pull</span>
                  <span className="max-w-full truncate text-xs font-semibold text-muted-foreground">
                    {RARITY_META[bestShareResult.tier].label} · {bestShareResult.nft.name}
                  </span>
                </span>
              </button>
            )}

            {outcome.keptCount > 0 && (
              <div className="mt-4 grid w-full gap-2">
                <button
                  type="button"
                  onClick={acceptKeptBuyback}
                  disabled={buybackState !== 'idle'}
                  aria-busy={buybackState === 'working'}
                  className="flex min-h-14 items-center justify-center gap-3 rounded-xl border border-buy/50 bg-buy px-4 py-3 text-sm font-bold text-buy-foreground shadow-lg shadow-buy/10 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-buy-foreground/15">
                    {buybackState === 'working' ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <HandCoins className="size-5" />
                    )}
                  </span>
                  <span className="flex flex-col items-start leading-tight">
                    <span>
                      {buybackState === 'done'
                        ? 'Buyback Accepted'
                        : buybackState === 'working'
                          ? 'Opening Wallet'
                          : `Instant Buyback All Kept (${outcome.keptCount})`}
                    </span>
                    <span className="font-mono text-xs font-semibold tabular-nums opacity-80">
                      {buybackState === 'done'
                        ? `${fmtSolPrecise(keptBuybackSol)} SOL on the way`
                        : `Receive ${fmtSolPrecise(keptBuybackSol)} SOL now`}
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
              </div>
            )}

            <div className="mt-2 grid w-full grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={buybackState === 'working'}
                className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-buy/40 bg-buy/10 px-4 py-3 text-sm font-bold text-buy transition hover:bg-buy/20 disabled:cursor-not-allowed disabled:opacity-70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <Wallet className="size-4" />
                Done
              </button>
              <button
                type="button"
                onClick={onAgain}
                disabled={buybackState === 'working'}
                className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-bold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <RefreshCw className="size-4" />
                Open Again
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
