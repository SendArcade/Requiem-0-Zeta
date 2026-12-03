'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useConnection } from '@solana/wallet-adapter-react'
import {
  Wallet,
  LogOut,
  Copy,
  Check,
  ChevronDown,
  UserRound,
  Link2,
  Trophy,
  CircleDollarSign,
} from 'lucide-react'
import {
  formatNumber,
  formatWalletSolBalance,
  shortAddr,
} from '@/lib/format'
import { copyTextToClipboard } from '@/lib/clipboard'
import { useToast } from '@/components/toast'
import { useAppWallet } from '@/components/providers/wallet-provider'
import {
  createNftGachaProgram,
  fetchReferralProfiles,
  resolveConfigRefs,
  type ReferralProfileAccount,
} from '@/lib/nft-gacha/program'
import { referralUrl } from '@/lib/referrals'

const CONFIG_REFS = resolveConfigRefs()
// Points sum across all tenants; referral links use the first existing profile.
const REFERRAL_CONFIG = CONFIG_REFS[0].config

export function ConnectWalletButton() {
  const {
    publicKey,
    disconnect,
    connecting,
    openConnectModal,
    openDepositModal,
    walletLabel,
    walletSource,
  } = useAppWallet()
  const { connection } = useConnection()
  const router = useRouter()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [referralCopied, setReferralCopied] = useState(false)
  const [referralLoading, setReferralLoading] = useState(false)
  const [referralProfiles, setReferralProfiles] = useState<
    (ReferralProfileAccount | null)[]
  >([])
  const [walletBalance, setWalletBalance] = useState<{
    address: string
    lamports: number | null
  } | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  useEffect(() => {
    let cancelled = false
    if (!publicKey) {
      setReferralProfiles([])
      setReferralLoading(false)
      return
    }
    setReferralProfiles([])
    setReferralLoading(true)
    const program = createNftGachaProgram(connection)
    fetchReferralProfiles(publicKey, program, CONFIG_REFS)
      .then((profiles) => {
        if (!cancelled) setReferralProfiles(profiles)
      })
      .catch((error) => {
        if (!cancelled) {
          setReferralProfiles([])
          toast({
            kind: 'error',
            message:
              error instanceof Error
                ? error.message
                : 'Could not load the referral profile.',
          })
        }
      })
      .finally(() => {
        if (!cancelled) setReferralLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [connection, open, publicKey, toast])

  useEffect(() => {
    if (!open || !publicKey) return
    let cancelled = false
    const address = publicKey.toBase58()
    connection
      .getBalance(publicKey, 'confirmed')
      .then((lamports) => {
        if (!cancelled) setWalletBalance({ address, lamports })
      })
      .catch(() => {
        if (!cancelled) setWalletBalance({ address, lamports: null })
      })
    return () => {
      cancelled = true
    }
  }, [connection, open, publicKey])

  if (!publicKey) {
    return (
      <button
        onClick={openConnectModal}
        disabled={connecting}
        className="group relative inline-flex items-center gap-2 overflow-hidden rounded-lg bg-primary px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-primary-foreground shadow-lg shadow-primary/20 transition-all hover:-translate-y-0.5 hover:shadow-xl hover:shadow-primary/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:translate-y-0 disabled:opacity-60"
      >
        <span
          aria-hidden
          className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full"
        />
        <Wallet className="size-4" />
        {connecting ? 'Connecting…' : 'Connect Wallet'}
      </button>
    )
  }

  const address = publicKey.toBase58()
  const balanceText = formatWalletSolBalance(
    walletBalance?.address === address ? walletBalance.lamports : undefined,
  )
  const referralProfileIndex = referralProfiles.findIndex((profile) => !!profile)
  const hasReferralProfile = referralProfileIndex >= 0
  const referralConfig =
    CONFIG_REFS[referralProfileIndex]?.config ?? REFERRAL_CONFIG
  const referralPoints = referralProfiles.reduce(
    (sum, profile) =>
      profile
        ? sum + Number(profile.ownPoints.add(profile.referralPoints).toString())
        : sum,
    0,
  )

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-foreground transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md hover:shadow-primary/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-buy opacity-60" />
          <span className="relative inline-flex size-2 rounded-full bg-buy" />
        </span>
        {shortAddr(address)}
        <ChevronDown
          className={`size-3.5 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-56 rounded-md border border-border bg-popover p-1 shadow-xl">
          <div className="border-b border-border px-3 py-2">
            <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-wider text-muted-foreground">
              <span>{walletSource === 'privy' ? 'Email wallet' : 'Solana wallet'}</span>
              <span className="max-w-24 truncate text-primary">{walletLabel}</span>
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-3">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Balance
              </span>
              <span
                aria-live="polite"
                className="font-mono text-sm font-bold tabular-nums text-foreground"
              >
                {balanceText}
              </span>
            </div>
          </div>
          <Link
            href="/profile"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2 rounded px-3 py-2 text-xs text-popover-foreground transition hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover"
          >
            <UserRound className="size-4" aria-hidden="true" />
            Profile
          </Link>
          <button
            onClick={() => {
              setOpen(false)
              router.push('/leaderboard')
            }}
            className="flex w-full items-center justify-between gap-2 rounded px-3 py-2 text-xs text-popover-foreground transition hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover"
          >
            <span className="inline-flex items-center gap-2">
              <Trophy className="size-4 text-primary" aria-hidden="true" />
              Points
            </span>
            <span className="font-mono font-bold tabular-nums">
              {formatNumber(referralPoints)}
            </span>
          </button>
          <button
            type="button"
            disabled={referralLoading}
            onClick={async () => {
              if (!hasReferralProfile) {
                setOpen(false)
                router.push('/profile?section=referral')
                return
              }
              try {
                await copyTextToClipboard(
                  referralUrl(window.location.origin, address, referralConfig),
                )
                setReferralCopied(true)
                setTimeout(() => setReferralCopied(false), 1200)
              } catch {
                toast({
                  kind: 'error',
                  message: 'Could not copy the referral link automatically.',
                })
              }
            }}
            className="flex w-full items-center gap-2 rounded px-3 py-2 text-xs text-popover-foreground transition hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover disabled:cursor-wait disabled:opacity-60"
          >
            {referralCopied ? (
              <Check className="size-4 text-buy" aria-hidden="true" />
            ) : (
              <Link2 className="size-4" aria-hidden="true" />
            )}
            {referralLoading
              ? 'Checking referral…'
              : referralCopied
                ? 'Referral copied'
                : hasReferralProfile
                  ? 'Copy referral link'
                  : 'Set up referral profile'}
          </button>
          <button
            onClick={async () => {
              try {
                await copyTextToClipboard(address)
                setCopied(true)
                setTimeout(() => setCopied(false), 1200)
              } catch {
                toast({
                  kind: 'error',
                  message: 'Could not copy the wallet address automatically.',
                })
              }
            }}
            className="flex w-full items-center gap-2 rounded px-3 py-2 text-xs text-popover-foreground transition hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover"
          >
            {copied ? (
              <Check className="size-4 text-buy" />
            ) : (
              <Copy className="size-4" />
            )}
            {copied ? 'Copied' : 'Copy address'}
          </button>
          {openDepositModal && (
            <button
              onClick={() => {
                setOpen(false)
                openDepositModal()
              }}
              className="flex w-full items-center gap-2 rounded px-3 py-2 text-xs text-popover-foreground transition hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover"
            >
              <CircleDollarSign className="size-4 text-primary" aria-hidden="true" />
              Deposit SOL
            </button>
          )}
          <button
            onClick={() => {
              void disconnect()
              setOpen(false)
            }}
            className="flex w-full items-center gap-2 rounded px-3 py-2 text-xs text-sell transition hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover"
          >
            <LogOut className="size-4" />
            Disconnect
          </button>
        </div>
      )}
    </div>
  )
}
