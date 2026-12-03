'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  CircleHelp,
  Dices,
  HandCoins,
  PackageOpen,
  Wallet,
  X,
} from 'lucide-react'

const STEPS = [
  {
    title: 'Connect your wallet',
    description:
      'Use a Solana wallet and make sure it has enough SOL for the pack and network fees.',
    Icon: Wallet,
  },
  {
    title: 'Choose and open a pack',
    description:
      'Review the price and drop rates, then approve the opening transaction in your wallet.',
    Icon: PackageOpen,
  },
  {
    title: 'Reveal your NFT',
    description:
      'Verifiable on-chain randomness selects one NFT from the available inventory.',
    Icon: Dices,
  },
  {
    title: 'Keep it or take the buyback',
    description:
      'Keep the delivered NFT in your wallet, or accept the displayed instant buyback offer.',
    Icon: HandCoins,
  },
] as const

const DEFAULT_TRIGGER_CLASS_NAME =
  'inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-bold uppercase tracking-wider text-foreground transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md hover:shadow-primary/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:px-4'

export function HowItWorksDialog({
  compactTrigger = true,
  showTriggerIcon = true,
  triggerClassName,
}: {
  compactTrigger?: boolean
  showTriggerIcon?: boolean
  triggerClassName?: string
} = {}) {
  const [open, setOpen] = useState(false)
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={triggerClassName ?? DEFAULT_TRIGGER_CLASS_NAME}
      >
        {showTriggerIcon && (
          <CircleHelp className="size-4 text-primary" aria-hidden="true" />
        )}
        <span className={compactTrigger ? 'hidden sm:inline' : undefined}>
          How it works
        </span>
        {compactTrigger && <span className="sr-only sm:hidden">How it works</span>}
      </button>

      {open && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="how-it-works-title"
          aria-describedby="how-it-works-description"
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6"
        >
          <button
            type="button"
            aria-label="Close how it works"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-background/90 backdrop-blur-md"
          />

          <div className="relative z-10 max-h-[calc(100svh-2rem)] w-full max-w-2xl overflow-y-auto rounded-2xl border border-primary/30 bg-card shadow-2xl shadow-black/50">
            <div className="relative overflow-hidden border-b border-border px-5 py-5 sm:px-6">
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-cover bg-center opacity-45"
                style={{ backgroundImage: "url('/brand/stadium/stadium-composite.webp')" }}
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-background via-background/90 to-background/55"
              />

              <div className="relative flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/brand/logo-gold.svg"
                    alt=""
                    className="mt-0.5 size-11 shrink-0"
                  />
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
                      Your first pack
                    </p>
                    <h2
                      id="how-it-works-title"
                      className="mt-1 text-xl font-bold text-foreground"
                    >
                      How it works
                    </h2>
                    <p
                      id="how-it-works-description"
                      className="mt-1 max-w-md text-sm leading-relaxed text-muted-foreground"
                    >
                      Open one pack and receive one real Solana NFT, selected with
                      verifiable randomness.
                    </p>
                  </div>
                </div>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close"
                  className="rounded-full border border-border bg-background/60 p-2 text-muted-foreground transition hover:border-primary/50 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            <ol className="grid gap-px bg-border sm:grid-cols-2">
              {STEPS.map(({ title, description, Icon }, index) => (
                <li key={title} className="flex gap-3 bg-card p-5 sm:p-6">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
                      Step {index + 1}
                    </p>
                    <h3 className="mt-1 font-bold text-foreground">{title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="flex items-center gap-2 border-t border-border bg-secondary/35 px-5 py-3 text-[11px] text-muted-foreground sm:px-6">
              <CircleHelp className="size-3.5 shrink-0 text-buy" aria-hidden="true" />
              Pack price, drop rates, and buyback terms are shown before you act.
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
