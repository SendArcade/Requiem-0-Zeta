'use client'

import { useEffect, useRef } from 'react'
import { Mail, ShieldCheck, WalletCards, X } from 'lucide-react'

interface WalletChoiceDialogProps {
  open: boolean
  privyEnabled: boolean
  onClose: () => void
  onExternalWallet: () => void
  onPrivyWallet: () => void
}

export function WalletChoiceDialog({
  open,
  privyEnabled,
  onClose,
  onExternalWallet,
  onPrivyWallet,
}: WalletChoiceDialogProps) {
  const firstActionRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    firstActionRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, open])

  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wallet-choice-title"
      aria-describedby="wallet-choice-description"
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6"
    >
      <button
        type="button"
        aria-label="Close wallet options"
        onClick={onClose}
        className="absolute inset-0 bg-background/85 backdrop-blur-md"
      />

      <div className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-primary/30 bg-card shadow-2xl shadow-black/50">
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
                  Enter the stadium
                </p>
                <h2 id="wallet-choice-title" className="mt-1 text-xl font-bold text-foreground">
                  Choose how to play
                </h2>
                <p
                  id="wallet-choice-description"
                  className="mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground"
                >
                  Bring your Solana wallet, or create one securely with an email login.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-full border border-border bg-background/60 p-2 text-muted-foreground transition hover:border-primary/50 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        <div className="grid gap-3 p-5 sm:grid-cols-2 sm:p-6">
          <button
            ref={firstActionRef}
            type="button"
            onClick={onExternalWallet}
            className="group rounded-xl border border-border bg-secondary/55 p-4 text-left transition hover:-translate-y-0.5 hover:border-primary/60 hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex size-10 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-primary transition group-hover:bg-primary/20">
              <WalletCards className="size-5" />
            </span>
            <span className="mt-4 block font-bold text-foreground">Use a Solana wallet</span>
            <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
              Connect Phantom, Solflare, Backpack, or another installed wallet.
            </span>
          </button>

          <button
            type="button"
            onClick={onPrivyWallet}
            disabled={!privyEnabled}
            className="group rounded-xl border border-primary/35 bg-primary/10 p-4 text-left transition hover:-translate-y-0.5 hover:border-primary/70 hover:bg-primary/15 disabled:cursor-not-allowed disabled:border-border disabled:bg-secondary/30 disabled:opacity-55 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-lg shadow-primary/20">
              <Mail className="size-5" />
            </span>
            <span className="mt-4 block font-bold text-foreground">Continue with email</span>
            <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
              {privyEnabled
                ? 'Privy creates a self-custodial Solana wallet for you.'
                : 'Embedded wallet login is not configured in this environment.'}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2 border-t border-border bg-secondary/35 px-5 py-3 text-[11px] text-muted-foreground sm:px-6">
          <ShieldCheck className="size-3.5 shrink-0 text-buy" aria-hidden="true" />
          You approve every transaction. Network fees are paid by the wallet you choose.
        </div>
      </div>
    </div>
  )
}
