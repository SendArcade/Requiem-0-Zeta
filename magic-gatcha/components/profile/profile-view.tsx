'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PublicKey } from '@solana/web3.js'
import useSWR from 'swr'
import {
  AlertCircle,
  Check,
  Clock3,
  Copy,
  Gift,
  HandCoins,
  ImageIcon,
  Link2,
  Loader2,
  RefreshCw,
  Share2,
  UserRound,
  Users,
  WalletCards,
} from 'lucide-react'
import { useToast } from '@/components/toast'
import { useAppWallet } from '@/components/providers/wallet-provider'
import { fetcher } from '@/lib/client'
import {
  shortAddr,
  formatNumber,
  formatSol,
  fmtSolPrecise,
} from '@/lib/format'
import {
  createNftGachaProgram,
  fetchReferralProfiles,
  REFERRAL_REFERRED_SPIN_POINTS,
  REFERRAL_SPIN_POINTS,
  resolveConfigRefs,
  sendInitReferralProfilesTransaction,
  type ReferralProfileAccount,
} from '@/lib/nft-gacha/program'
import { copyTextToClipboard } from '@/lib/clipboard'
import { WinShareDialog } from '@/components/gacha/win-share-dialog'
import {
  profilePrizeSharePayload,
  type PrizeCollection,
  type ProfilePrizeSharePayload,
} from '@/lib/profile-prize-share'
import { readStoredReferrer, referralUrl } from '@/lib/referrals'
import { tensorItemUrl } from '@/lib/tensor'
import { connection, sendBuybackTransaction } from '@/lib/transactions'
import { cn } from '@/lib/utils'
import { nftImageSrcSet, nftImageVariantUrl } from '@/lib/nft-image'
import type { OwnedNftItem, OwnedNftsResponse } from '@/lib/types'
import {
  currentProfileBuybackStatus,
  unavailableBuybackLabel,
} from '@/lib/profile-buyback'

const CONFIG_REFS = resolveConfigRefs()
// The points stats sum across every tenant. Referral links use the first
// tenant where this wallet already has a profile; profile init covers every
// tenant.
const ACTIVE_CONFIG_REF = CONFIG_REFS[0]
const REFERRAL_CONFIG = ACTIVE_CONFIG_REF.config
const MAX_BROWSER_TIMEOUT_MS = 2_147_000_000
// How long a sold mint stays filtered out of refreshed snapshots. Covers both
// the CDN's stale window and DAS indexer lag behind a confirmed buyback.
const RECENTLY_SOLD_TTL_MS = 10 * 60 * 1000

export type PackPrizeItem = OwnedNftItem & {
  shareCollection: PrizeCollection | null
}

export function ProfileView() {
  const wallet = useAppWallet()
  const { publicKey, connecting } = wallet
  const { openConnectModal } = wallet
  const toast = useToast()
  const owner = publicKey?.toBase58()
  const [buybackMint, setBuybackMint] = useState<string | null>(null)
  const [buybackErrors, setBuybackErrors] = useState<Record<string, string>>({})
  const [referralTenants, setReferralTenants] = useState<
    { config: PublicKey; profile: ReferralProfileAccount | null }[]
  >([])
  const [referralLoading, setReferralLoading] = useState(false)
  const [referralBusy, setReferralBusy] = useState(false)
  const [referralError, setReferralError] = useState<string | null>(null)
  const [referralCopied, setReferralCopied] = useState(false)
  const [storedReferrer, setStoredReferrer] = useState<PublicKey | null>(null)
  const [sharePrize, setSharePrize] = useState<ProfilePrizeSharePayload | null>(null)
  const profileNftsKey = owner
    ? `/api/profile/nfts?owner=${encodeURIComponent(owner)}&config=${encodeURIComponent(
        CONFIG_REFS.map((ref) => ref.config.toBase58()).join(','),
      )}`
    : null
  // Deliveries this session sold back: every snapshot that lands in the SWR
  // cache must keep filtering them, because both the CDN cache and the DAS
  // indexer can lag behind a confirmed buyback and resurrect the sold cards.
  // Entries are keyed by mint but matched on the sold delivery's on-chain
  // `lastDelivered` timestamp, so a prize legitimately re-won from the pool
  // (strictly newer delivery) passes straight through.
  const recentlySoldRef = useRef<
    Map<string, { soldDelivered: number; at: number }>
  >(new Map())
  const withoutRecentlySold = useCallback(
    (snapshot: OwnedNftsResponse): OwnedNftsResponse => {
      const sold = recentlySoldRef.current
      const now = Date.now()
      for (const [mint, entry] of sold) {
        if (now - entry.at > RECENTLY_SOLD_TTL_MS) sold.delete(mint)
      }
      if (sold.size === 0) return snapshot
      const items = snapshot.items.filter((nft) => {
        const entry = sold.get(nft.id)
        if (!entry) return true
        // No offer on a just-sold mint is a stale ownership row, not a new
        // delivery — a re-win always carries a fresh buyback record.
        const delivered = nft.gachaBuyback?.lastDelivered
        return delivered != null && delivered !== entry.soldDelivered
      })
      return items.length === snapshot.items.length
        ? snapshot
        : { ...snapshot, items, total: items.length }
    },
    [],
  )
  // The sold set belongs to the wallet that sold; don't carry it across
  // wallet switches.
  useEffect(() => {
    recentlySoldRef.current.clear()
  }, [owner])
  const [refreshing, setRefreshing] = useState(false)
  const { data, error, isLoading, isValidating, mutate } =
    useSWR<OwnedNftsResponse>(
      profileNftsKey,
      async (key: string) =>
        withoutRecentlySold((await fetcher(key)) as OwnedNftsResponse),
      {
        dedupingInterval: 60_000,
        revalidateOnFocus: false,
        shouldRetryOnError: false,
      },
    )

  // The plain profile URL is CDN-cached for minutes, so the Refresh button
  // must read the no-store `fresh=1` variant — revalidating the cached URL
  // inside its TTL would serve a pre-sale snapshot.
  const refreshOwnedNfts = useCallback(async () => {
    if (!profileNftsKey || refreshing) return
    setRefreshing(true)
    try {
      const response = await fetch(`${profileNftsKey}&fresh=1`)
      if (!response.ok) throw new Error(`Refresh failed (${response.status})`)
      const freshData = (await response.json()) as OwnedNftsResponse
      await mutate(withoutRecentlySold(freshData), { revalidate: false })
    } catch {
      // Fall back to a plain revalidation: stale is possible, but the wrapped
      // fetcher still keeps sold cards out.
      await mutate()
    } finally {
      setRefreshing(false)
    }
  }, [mutate, profileNftsKey, refreshing, withoutRecentlySold])

  const refreshReferralProfile = useCallback(async () => {
    if (!publicKey) {
      setReferralTenants([])
      setStoredReferrer(null)
      return
    }
    setReferralLoading(true)
    setReferralError(null)
    try {
      const program = createNftGachaProgram(connection)
      const [profiles, configs] = await Promise.all([
        fetchReferralProfiles(publicKey, program, CONFIG_REFS),
        program.account.config.fetchMultiple(
          CONFIG_REFS.map((ref) => ref.config),
        ),
      ])
      // Ignore tenants whose config is not on-chain yet; profile init skips
      // them too. Pairs keep each profile tied to its config.
      setReferralTenants(
        CONFIG_REFS.flatMap((ref, index) =>
          configs[index]
            ? [{ config: ref.config, profile: profiles[index] }]
            : [],
        ),
      )
      setStoredReferrer(readStoredReferrer(publicKey, REFERRAL_CONFIG))
    } catch (error) {
      setReferralError(error instanceof Error ? error.message : String(error))
    } finally {
      setReferralLoading(false)
    }
  }, [publicKey])

  useEffect(() => {
    void refreshReferralProfile()
  }, [refreshReferralProfile])

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (new URLSearchParams(window.location.search).get('section') !== 'referral') {
      return
    }
    const timer = setTimeout(() => {
      const reducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches
      document.getElementById('referral')?.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'start',
      })
    }, 50)
    return () => clearTimeout(timer)
  }, [])

  const packPrizes = useMemo(
    () =>
      data?.items
        .filter((item) => !!item.gachaBuyback)
        .map((item) => ({
          ...item,
          shareCollection:
            item.collectionSlug === 'gacha-prizes'
              ? null
              : { slug: item.collectionSlug, name: item.collectionName },
          collectionSlug: 'gacha-prizes',
          collectionName: 'Pack Prizes',
        })) ?? [],
    [data],
  )

  // One profile per tenant; the stats section shows their sums. Fields that
  // are not additive (referrer, bump, …) come from the first present profile.
  const referralProfile = useMemo(() => {
    const present = referralTenants.flatMap((tenant) =>
      tenant.profile ? [tenant.profile] : [],
    )
    if (!present.length) return null
    return present.slice(1).reduce(
      (acc, profile) => ({
        ...acc,
        ownSpins: acc.ownSpins.add(profile.ownSpins),
        referredSpins: acc.referredSpins.add(profile.referredSpins),
        ownPoints: acc.ownPoints.add(profile.ownPoints),
        referralPoints: acc.referralPoints.add(profile.referralPoints),
        freeSpins: acc.freeSpins.add(profile.freeSpins),
      }),
      present[0],
    )
  }, [referralTenants])
  const referralLinkConfig =
    referralTenants.find((tenant) => tenant.profile)?.config ?? REFERRAL_CONFIG

  const acceptBuyback = useCallback(async (item: OwnedNftItem) => {
    if (!publicKey) {
      openConnectModal()
      return
    }
    if (
      !item.gachaBuyback ||
      currentProfileBuybackStatus(item.gachaBuyback) !== 'available'
    ) {
      return
    }

    setBuybackMint(item.id)
    setBuybackErrors((current) => ({ ...current, [item.id]: '' }))
    try {
      const tx = await sendBuybackTransaction(
        wallet,
        new PublicKey(item.id),
        connection,
        undefined,
        // The prize record lives under the tenant that offered the buyback.
        item.gachaBuyback
          ? { config: new PublicKey(item.gachaBuyback.config) }
          : ACTIVE_CONFIG_REF,
      )
      toast({
        kind: 'success',
        message: 'Discounted buyback accepted.',
        href: tx.explorerUrl,
      })
      // The confirmed transaction outranks every cache: keep the sold mint
      // filtered out of every future snapshot (CDN and indexer both lag), and
      // remove the card optimistically right away. The POST purges the shared
      // server/CDN cache so even a full page reload inside the cache TTL
      // cannot serve the pre-sale snapshot back.
      recentlySoldRef.current.set(item.id, {
        soldDelivered: item.gachaBuyback?.lastDelivered ?? 0,
        at: Date.now(),
      })
      void fetch('/api/profile/nfts', { method: 'POST' }).catch(() => {})
      void mutate((current) => {
        if (!current) return current
        const items = current.items.filter((nft) => nft.id !== item.id)
        return {
          ...current,
          items,
          total: items.length,
          counts: current.counts.map((collection) =>
            collection.slug === item.collectionSlug
              ? { ...collection, count: Math.max(0, collection.count - 1) }
              : collection,
          ),
        }
      }, { revalidate: false })
      // Reconcile with the chain once the indexer has had a moment; `fresh=1`
      // bypasses the CDN cache, and recently sold mints stay filtered in case
      // the indexer still lags behind the transfer.
      if (profileNftsKey) {
        const freshKey = `${profileNftsKey}&fresh=1`
        setTimeout(() => {
          void fetch(freshKey)
            .then((res) => (res.ok ? (res.json() as Promise<OwnedNftsResponse>) : null))
            .then((freshData) => {
              if (!freshData) return
              return mutate(withoutRecentlySold(freshData), { revalidate: false })
            })
            .catch(() => {})
        }, 5_000)
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setBuybackErrors((current) => ({
        ...current,
        [item.id]: /reject|declin|cancel/i.test(message)
          ? 'Transaction was not signed.'
          : message,
      }))
    } finally {
      setBuybackMint(null)
    }
  }, [mutate, openConnectModal, profileNftsKey, publicKey, toast, wallet, withoutRecentlySold])

  const initializeReferralProfile = useCallback(async () => {
    if (!publicKey) {
      openConnectModal()
      return
    }

    setReferralBusy(true)
    setReferralError(null)
    try {
      const tx = await sendInitReferralProfilesTransaction(
        wallet,
        connection,
        (config) => readStoredReferrer(publicKey, config),
      )
      if (tx) {
        toast({
          kind: 'success',
          message: 'Referral profile initialized.',
          href: tx.explorerUrl,
        })
      } else {
        toast({ kind: 'info', message: 'Referral profile already initialized.' })
      }
      await refreshReferralProfile()
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setReferralError(
        /reject|declin|cancel/i.test(message)
          ? 'Transaction was not signed.'
          : message,
      )
    } finally {
      setReferralBusy(false)
    }
  }, [openConnectModal, publicKey, refreshReferralProfile, toast, wallet])

  const copyReferralLink = useCallback(async () => {
    if (!owner || typeof window === 'undefined') return
    try {
      await copyTextToClipboard(
        referralUrl(window.location.origin, owner, referralLinkConfig),
      )
      setReferralCopied(true)
      setTimeout(() => setReferralCopied(false), 1200)
    } catch {
      toast({
        kind: 'error',
        message: 'Could not copy the referral link automatically.',
      })
    }
  }, [owner, referralLinkConfig, toast])

  const sharePackPrize = useCallback((item: PackPrizeItem) => {
    const config = item.gachaBuyback?.config
    const tenantIndex = CONFIG_REFS.findIndex(
      (ref) => ref.config.toBase58() === config,
    )
    const payload = tenantIndex >= 0
      ? profilePrizeSharePayload(item, tenantIndex, item.shareCollection)
      : null

    if (!payload) {
      toast({
        kind: 'error',
        message: 'This prize does not have enough pack data to create a share card.',
      })
      return
    }
    setSharePrize(payload)
  }, [toast])

  if (!owner) {
    return (
      <main className="mx-auto flex w-full max-w-7xl flex-1 px-4 py-10 md:py-16">
        <section className="mx-auto flex max-w-lg flex-col items-center rounded-lg border border-border bg-card p-8 text-center">
          <div className="mb-5 flex size-14 items-center justify-center rounded-full bg-secondary text-primary">
            <WalletCards className="size-7" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold tracking-normal text-foreground">
            Connect your wallet
          </h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            Your profile shows pack prizes held by the connected wallet and
            the current buyback status of each one.
          </p>
          <button
            type="button"
            onClick={openConnectModal}
            disabled={connecting}
            className="mt-6 inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-bold uppercase tracking-wider text-primary-foreground transition hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-60"
          >
            <WalletCards className="size-4" aria-hidden="true" />
            {connecting ? 'Connecting…' : 'Connect Wallet'}
          </button>
        </section>
      </main>
    )
  }

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8">
      <section className="mb-6 flex flex-col gap-4 rounded-lg border border-border bg-card p-5 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
            <UserRound className="size-6" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Profile
            </p>
            <h1 className="truncate text-2xl font-bold tracking-normal text-foreground">
              {shortAddr(owner)}
            </h1>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void refreshOwnedNfts()}
          disabled={isValidating || refreshing}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border bg-secondary px-4 text-xs font-bold uppercase tracking-wider text-foreground transition hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-60"
        >
          <RefreshCw
            className={cn(
              'size-4',
              (isValidating || refreshing) && 'motion-safe:animate-spin',
            )}
            aria-hidden="true"
          />
          Refresh
        </button>
      </section>

      <ReferralPanel
        profile={referralProfile}
        incomplete={referralTenants.some((tenant) => !tenant.profile)}
        linkReady={referralTenants.some((tenant) => tenant.profile)}
        loading={referralLoading}
        busy={referralBusy}
        error={referralError}
        copied={referralCopied}
        storedReferrer={storedReferrer}
        onInit={initializeReferralProfile}
        onCopy={copyReferralLink}
        onRetry={refreshReferralProfile}
      />

      {error ? (
        <ErrorState onRetry={() => void refreshOwnedNfts()} />
      ) : isLoading || !data ? (
        <ProfileSkeleton />
      ) : packPrizes.length === 0 ? (
        <EmptyState />
      ) : (
        <PackPrizesContent
          items={packPrizes}
          buybackMint={buybackMint}
          buybackErrors={buybackErrors}
          onBuyback={acceptBuyback}
          onShare={sharePackPrize}
        />
      )}
      {sharePrize && (
        <WinShareDialog
          result={sharePrize.result}
          packImage={sharePrize.packImage}
          onClose={() => setSharePrize(null)}
        />
      )}
    </main>
  )
}

export function PackPrizesContent({
  items,
  buybackMint,
  buybackErrors,
  onBuyback,
  onShare,
}: {
  items: PackPrizeItem[]
  buybackMint: string | null
  buybackErrors: Record<string, string>
  onBuyback: (item: OwnedNftItem) => void
  onShare: (item: PackPrizeItem) => void
}) {
  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:max-w-xs">
        <StatCard label="Pack Prizes" value={formatNumber(items.length)} />
      </div>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-bold tracking-normal text-foreground">
            Pack Prizes
          </h2>
          <p className="text-xs text-muted-foreground">
            {formatNumber(items.length)} held by this wallet
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {items.map((item) => (
            <OwnedNftCard
              key={`${item.id}:${item.gachaBuyback?.lastDelivered ?? 0}`}
              item={item}
              buybackBusy={buybackMint === item.id}
              buybackError={buybackErrors[item.id] || null}
              onBuyback={onBuyback}
              onShare={onShare}
            />
          ))}
        </div>
      </section>
    </div>
  )
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground">
        {value}
      </p>
    </div>
  )
}

function ReferralPanel({
  profile,
  incomplete,
  linkReady,
  loading,
  busy,
  error,
  copied,
  storedReferrer,
  onInit,
  onCopy,
  onRetry,
}: {
  profile: ReferralProfileAccount | null
  incomplete: boolean
  linkReady: boolean
  loading: boolean
  busy: boolean
  error: string | null
  copied: boolean
  storedReferrer: PublicKey | null
  onInit: () => void
  onCopy: () => void
  onRetry: () => void
}) {
  const stats = profile
    ? [
        {
          label: 'Total Points',
          value: formatNumber(
            Number(profile.ownPoints.add(profile.referralPoints).toString()),
          ),
        },
        { label: 'Spin Points', value: formatNumber(Number(profile.ownPoints.toString())) },
        {
          label: 'Referral Points',
          value: formatNumber(Number(profile.referralPoints.toString())),
        },
        { label: 'Your Spins', value: formatNumber(Number(profile.ownSpins.toString())) },
        {
          label: 'Referred Spins',
          value: formatNumber(Number(profile.referredSpins.toString())),
        },
      ]
    : []

  return (
    <section
      id="referral"
      className="mb-8 scroll-mt-24 rounded-lg border border-border bg-card p-5"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-primary">
            <Gift className="size-4" aria-hidden="true" />
            <p className="text-xs font-bold uppercase tracking-wider">
              Referral Profile
            </p>
          </div>
          <h2 className="mt-2 text-xl font-bold tracking-normal text-foreground">
            Earn points on spins
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Each spin earns {REFERRAL_SPIN_POINTS} points. Referrers earn{' '}
            {REFERRAL_REFERRED_SPIN_POINTS} points for every referred wallet spin.
          </p>
          {profile?.referrer ? (
            <p className="mt-2 inline-flex items-center gap-2 rounded bg-secondary px-2 py-1 text-xs text-muted-foreground">
              <Users className="size-3.5" aria-hidden="true" />
              Referred by {shortAddr(profile.referrer.toBase58())}
            </p>
          ) : !profile && storedReferrer ? (
            <p className="mt-2 inline-flex items-center gap-2 rounded bg-secondary px-2 py-1 text-xs text-muted-foreground">
              <Users className="size-3.5" aria-hidden="true" />
              Saved referrer {shortAddr(storedReferrer.toBase58())} will be linked
              when you set up your profile.
            </p>
          ) : !profile ? (
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              Set up your profile now, or let your next rip create it
              automatically. Only rips made after setup earn points.
            </p>
          ) : null}
        </div>

        {linkReady ? (
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
            {incomplete && (
              <button
                type="button"
                onClick={onInit}
                disabled={busy || loading}
                aria-busy={busy}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border bg-secondary px-4 text-xs font-bold uppercase tracking-wider text-foreground transition hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? (
                  <Loader2
                    className="size-4 motion-safe:animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Link2 className="size-4" aria-hidden="true" />
                )}
                {busy ? 'Setting up…' : 'Complete profile setup'}
              </button>
            )}
            <button
              type="button"
              onClick={onCopy}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-xs font-bold uppercase tracking-wider text-primary-foreground transition hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              {copied ? (
                <Check className="size-4" aria-hidden="true" />
              ) : (
                <Copy className="size-4" aria-hidden="true" />
              )}
              {copied ? 'Copied' : 'Copy referral link'}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onInit}
            disabled={busy || loading}
            aria-busy={busy}
            className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-xs font-bold uppercase tracking-wider text-primary-foreground transition hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />
            ) : (
              <Link2 className="size-4" aria-hidden="true" />
            )}
            {busy ? 'Setting up…' : 'Set up referral profile'}
          </button>
        )}
      </div>

      {loading ? (
        <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      ) : profile ? (
        <div className="mt-5 grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 lg:grid-cols-5">
          {stats.map((stat) => (
            <div key={stat.label} className="bg-background/60 px-3 py-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                {stat.label}
              </p>
              <p className="mt-1 font-mono text-lg font-bold tabular-nums text-foreground">
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      ) : null}

      {error && (
        <div className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 p-3">
          <p className="text-sm leading-6 text-destructive">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 inline-flex min-h-10 items-center rounded-lg bg-secondary px-4 text-xs font-bold uppercase tracking-wider text-foreground transition hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Retry
          </button>
        </div>
      )}
    </section>
  )
}

export function OwnedNftCard({
  item,
  buybackBusy,
  buybackError,
  onBuyback,
  onShare,
}: {
  item: PackPrizeItem
  buybackBusy: boolean
  buybackError: string | null
  onBuyback: (item: OwnedNftItem) => void
  onShare: (item: PackPrizeItem) => void
}) {
  const [imgError, setImgError] = useState(false)
  const src = !imgError && item.image ? item.image : null
  const number = item.name.split('#')[1] ?? item.name
  const buyback = item.gachaBuyback
  const [expiredOnPage, setExpiredOnPage] = useState(false)
  const configuredStatus = buyback?.status ?? 'available'
  const buybackStatus = expiredOnPage ? 'expired' : configuredStatus
  const unavailableLabel = unavailableBuybackLabel(buybackStatus)

  useEffect(() => {
    const expiresAt = buyback?.expiresAt
    if (!expiresAt || configuredStatus !== 'available') return
    let timeout: number
    const expireWhenDue = () => {
      const remaining = (expiresAt + 1) * 1000 - Date.now()
      if (remaining <= 0) {
        setExpiredOnPage(true)
        return
      }
      timeout = window.setTimeout(
        expireWhenDue,
        Math.min(remaining, MAX_BROWSER_TIMEOUT_MS),
      )
    }
    timeout = window.setTimeout(
      expireWhenDue,
      Math.max(
        0,
        Math.min(
          (expiresAt + 1) * 1000 - Date.now(),
          MAX_BROWSER_TIMEOUT_MS,
        ),
      ),
    )
    return () => window.clearTimeout(timeout)
  }, [buyback, configuredStatus])

  return (
    <article className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="group relative aspect-square overflow-hidden bg-muted">
        <a
          href={tensorItemUrl(item.id)}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open ${item.name}`}
          className="block h-full w-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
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
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-muted-foreground">
              <ImageIcon className="size-8" aria-hidden="true" />
              <span className="font-mono text-xs">{`#${number}`}</span>
            </div>
          )}
        </a>
      </div>
      <div className="space-y-2 p-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold tracking-normal text-foreground">
            {item.name}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {item.collectionName}
          </p>
        </div>
        <div className="flex items-center justify-between gap-2 text-xs">
          {item.rank > 0 ? (
            <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-rank">
              #{formatNumber(item.rank)}
            </span>
          ) : (
            <span />
          )}
          <span className="font-mono text-muted-foreground">
            {formatSol(item.price)} SOL
          </span>
        </div>
        {buyback && buybackStatus === 'available' && (
          <button
            type="button"
            onClick={() => onBuyback(item)}
            disabled={buybackBusy}
            aria-busy={buybackBusy}
            aria-label={`Accept ${fmtSolPrecise(buyback.value)} SOL buyback for ${item.name}`}
            className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-md bg-primary px-2 text-[0.68rem] font-bold text-primary-foreground transition hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-70"
          >
            {buybackBusy ? (
              <Loader2
                className="size-3.5 shrink-0 motion-safe:animate-spin"
                aria-hidden="true"
              />
            ) : (
              <HandCoins className="size-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {buybackBusy
                ? 'Accepting…'
                : `Buyback · ${fmtSolPrecise(buyback.value)} SOL`}
            </span>
          </button>
        )}
        {buyback && unavailableLabel && (
          <p className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-md border border-border bg-secondary px-2 text-center text-[0.68rem] font-bold uppercase tracking-wider text-muted-foreground">
            <Clock3 className="size-3.5 shrink-0" aria-hidden="true" />
            {unavailableLabel}
          </p>
        )}
        <button
          type="button"
          onClick={() => onShare(item)}
          className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-md border border-primary/40 bg-primary/10 px-2 text-xs font-bold text-primary transition hover:bg-primary/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <Share2 className="size-3.5" aria-hidden="true" />
          Share Win
        </button>
        {buyback && buybackStatus === 'available' && (
          <p className="text-[0.68rem] font-bold uppercase tracking-wider text-primary">
            Discounted buyback {formatSol(buyback.buybackPct, 0)}%
          </p>
        )}
        {buybackError && (
          <p className="rounded border border-destructive/30 bg-destructive/10 px-2 py-1 text-xs leading-5 text-destructive">
            {buybackError}
          </p>
        )}
      </div>
    </article>
  )
}

function ProfileSkeleton() {
  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="aspect-[3/4] animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
    </div>
  )
}

function EmptyState() {
  return (
    <section className="flex flex-col items-center rounded-lg border border-border bg-card p-8 text-center">
      <ImageIcon className="size-10 text-muted-foreground" aria-hidden="true" />
      <h2 className="mt-4 text-lg font-bold tracking-normal text-foreground">
        No Pack Prizes found
      </h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">
        This wallet does not currently hold a pack prize.
      </p>
      <Link
        href="/packs"
        className="mt-6 inline-flex min-h-10 items-center rounded-lg bg-primary px-5 text-sm font-bold uppercase tracking-wider text-primary-foreground transition hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        Open a Pack
      </Link>
    </section>
  )
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <section className="rounded-lg border border-destructive/30 bg-destructive/10 p-5">
      <div className="flex items-center gap-2 text-destructive">
        <AlertCircle className="size-4" aria-hidden="true" />
        <h2 className="text-sm font-bold">Couldn&apos;t load profile NFTs</h2>
      </div>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        The collection RPC did not return wallet assets. Try again in a moment.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex min-h-10 items-center rounded-lg bg-secondary px-4 text-xs font-bold uppercase tracking-wider text-foreground transition hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        Retry
      </button>
    </section>
  )
}
