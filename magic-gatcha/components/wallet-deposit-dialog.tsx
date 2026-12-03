'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, Copy, QrCode, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import {
  solanaNetworkName,
  type PrivySolanaChain,
} from '@/lib/wallet-selection'

export function WalletDepositDialog({
  address,
  chain,
  onClose,
  open,
}: {
  address: string
  chain: PrivySolanaChain
  onClose: () => void
  open: boolean
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle')

  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, open])

  if (!open) return null

  const network = solanaNetworkName(chain)

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(address)
      setCopyState('copied')
      window.setTimeout(() => setCopyState('idle'), 1400)
    } catch {
      setCopyState('error')
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="deposit-wallet-title"
      aria-describedby="deposit-wallet-description"
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 sm:p-6"
    >
      <button
        type="button"
        aria-label="Close deposit wallet"
        onClick={onClose}
        className="absolute inset-0 bg-background/90 backdrop-blur-md"
      />

      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-primary/35 bg-card shadow-2xl shadow-black/60">
        <div className="relative overflow-hidden border-b border-border px-5 py-5 sm:px-6">
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-cover bg-center opacity-45"
            style={{ backgroundImage: "url('/brand/stadium/stadium-composite.webp')" }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-background via-background/90 to-background/60"
          />

          <div className="relative flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/40 bg-primary/15 text-primary shadow-lg shadow-primary/10">
                <QrCode className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
                  Fund your wallet
                </p>
                <h2 id="deposit-wallet-title" className="mt-1 text-xl font-bold text-foreground">
                  Deposit SOL
                </h2>
                <p
                  id="deposit-wallet-description"
                  className="mt-1 text-sm leading-relaxed text-muted-foreground"
                >
                  Scan the QR code or copy your wallet address.
                </p>
              </div>
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-full border border-border bg-background/60 p-2 text-muted-foreground transition hover:border-primary/50 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          <div className="mx-auto w-fit rounded-2xl border-4 border-white bg-white p-3 shadow-xl shadow-black/30">
            <QRCodeSVG
              value={address}
              size={184}
              level="M"
              marginSize={1}
              title={`${network} SOL deposit address`}
            />
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                Wallet address
              </span>
              <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">
                {network}
              </span>
            </div>
            <button
              type="button"
              onClick={copyAddress}
              className="group flex w-full items-center gap-3 rounded-xl border border-border bg-secondary/55 px-3 py-3 text-left transition hover:border-primary/60 hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <code className="min-w-0 flex-1 break-all text-xs leading-relaxed text-foreground">
                {address}
              </code>
              {copyState === 'copied' ? (
                <Check className="size-4 shrink-0 text-buy" aria-hidden="true" />
              ) : (
                <Copy className="size-4 shrink-0 text-primary" aria-hidden="true" />
              )}
            </button>
            <p aria-live="polite" className="mt-2 min-h-4 text-center text-xs text-muted-foreground">
              {copyState === 'copied'
                ? 'Address copied'
                : copyState === 'error'
                  ? 'Could not copy automatically. Select the address above.'
                  : 'Tap the address to copy it.'}
            </p>
          </div>

          <div className="rounded-xl border border-primary/25 bg-primary/10 px-4 py-3 text-xs leading-relaxed text-foreground">
            Send only native SOL on <strong>{network}</strong>. SOL sent on another network will not
            be available to this app.
          </div>
        </div>
      </div>
    </div>
  )
}
