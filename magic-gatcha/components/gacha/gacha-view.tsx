'use client'

import Image from 'next/image'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useConnection } from '@solana/wallet-adapter-react'
import { LAMPORTS_PER_SOL, PublicKey, type Connection } from '@solana/web3.js'
import { Sparkles, Info, Share2, Zap } from 'lucide-react'
import {
  bestTurboShareResult,
  packAccent,
  PACKS,
  RARITY_ODDS,
  RARITY_META,
  rarityFromTier,
  type GachaResult,
  type TurboAttemptOutcome,
  type TurboOpenOutcome,
} from '@/lib/gacha'
import { fmtSol } from '@/lib/format'
import {
  resolveReferrerForRip,
  storeReferrerFromSearch,
} from '@/lib/referrals'
import { useToast } from '@/components/toast'
import { useAppWallet } from '@/components/providers/wallet-provider'
import {
  createNftGachaProgram,
  fetchBucketLen,
  fetchConfig,
  fetchReferralProfile,
  hasCompletedTurboResolution,
  hasRipDeliveryTransaction,
  REFERRAL_PROFILE_RENT_LAMPORTS,
  resolvedTurboTicketFromResolutions,
  resolveTenants,
  ripStatusName,
  sendBuybackTransaction,
  sendRipTransaction,
  sendTurboKeptBuybackTransactions,
  sendTurboRipTransaction,
  solscanTxUrl,
  TIER_COMMON,
  turboAttemptKindName,
  turboResolutionComplete,
  type RipTicketAccount,
  type RipTxResult,
  type TurboResolution,
  type TurboRipTxResult,
  waitForRipDeliveryBySignature,
  waitForRipSelection,
  waitForTurboResolutionBySignature,
  waitForTurboSettlement,
} from '@/lib/nft-gacha/program'
import { GachaMachine, type MachinePhase } from '@/components/gacha/gacha-machine'
import { GachaDeliveryAnimation } from '@/components/gacha/gacha-delivery-animation'
import { RevealOverlay } from '@/components/gacha/reveal-overlay'
import { WinShareDialog } from '@/components/gacha/win-share-dialog'
import { TurboRevealOverlay } from '@/components/gacha/turbo-reveal-overlay'
import { SparkField } from '@/components/gacha/spark-field'
import { useGachaSfx } from '@/components/gacha/use-gacha-sfx'
import {
  RecentOpenings,
  resultToEntry,
  type OpeningEntry,
} from '@/components/gacha/recent-openings'
import {
  packIndexFromId,
  packPresentationForTenant,
} from '@/lib/pack-catalog'
import {
  PACK_DELIVERY_ANIMATION_DURATION_MS,
  createIndexedSignatureResolutionWaiter,
  createSignatureResolutionWaiter,
  createDeliveryFeedRefreshGate,
  startPackOpeningLoop,
  type SignatureResolutionWaiter,
  waitForAnimationAndDelivery,
  waitForOnChainResolution,
  waitForTransactionSubmission,
} from '@/lib/gacha-opening'
import { preloadNftImage } from '@/lib/nft-image'
import {
  gachaConfigView,
  type GachaConfigViews,
} from '@/lib/gacha-config-view'

const TENANTS = resolveTenants()
const PACK_TEMPLATE = PACKS[0]
const RECENT_OPENINGS_RECONCILIATION_DELAY_MS = 8_000
const RECENT_OPENINGS_LIMIT = 10
const RESTOCK_MESSAGE = 'Due to high demand, the stadium is being restocked!'
const RESTOCK_SUBLINE = 'Fresh Beyblades are on their way — check back soon.'
// Every way a rip reports "halted or out of stock": the client pre-check
// strings plus the on-chain Paused (0x1770) and PoolEmpty (0x1778) errors.
const RESTOCK_ERROR_PATTERN =
  /gacha is paused|program is paused|inventory is empty|not enough gacha inventory|poolempty|0x1778|0x1770/i
// The paused subset: blocks every attempt count, unlike a stock shortage
// that may still leave room for fewer spins.
const PAUSED_ERROR_PATTERN = /gacha is paused|program is paused|0x1770/i

type OpeningVisual = 'idle' | 'wallet' | 'delivery'

type GachaDebugDetails = Record<
  string,
  string | number | boolean | null | undefined
>

function debugGacha(event: string, details: GachaDebugDetails = {}) {
  if (process.env.NODE_ENV !== 'development') return
  console.info(`[gacha-debug] ${event}`, details)
  void fetch('/api/gacha/debug', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, details }),
    keepalive: true,
  }).catch(() => undefined)
}

function openingTraceId(kind: 'rip' | 'turbo'): string {
  return `${kind}-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`
}

function debugRpcEndpoint(endpoint: string): string {
  try {
    const url = new URL(endpoint)
    return `${url.protocol}//${url.host}${url.pathname}`
  } catch {
    return '<invalid-rpc-endpoint>'
  }
}

export function observeTicketResolutions<T>({
  connection,
  ticket,
  instructionNames,
  waiter,
}: {
  connection: Connection
  ticket: PublicKey
  instructionNames: readonly string[]
  waiter: SignatureResolutionWaiter<T>
}): SignatureResolutionWaiter<T> {
  const subscription = connection.onLogs(
    ticket,
    (event) => {
      if (
        event.err ||
        !event.logs.some((log) =>
          instructionNames.some((name) =>
            log.includes(`Instruction: ${name}`),
          ),
        )
      ) {
        return
      }
      waiter.observe(event.signature)
    },
    'confirmed',
  )
  let closed = false

  return {
    promise: waiter.promise,
    observe: waiter.observe,
    close: () => {
      if (closed) return
      closed = true
      waiter.close()
      void connection.removeOnLogsListener(subscription)
    },
  }
}

function packImage(index: number): string {
  return packPresentationForTenant(index).image
}

function packWaitingAnimation(index: number): string {
  return packPresentationForTenant(index).animation
}

const ACCENT_GLOW: Record<string, string> = {
  primary: '#E6007E',
  buy: '#86C994',
  legendary: '#FFC919',
}

/** Spins offered in the UI — a deliberate subset of the program's MAX_TURBO_ATTEMPTS. */
const MAX_TURBO_SPINS_UI = 5

/** Keep-threshold choices for turbo: deliver at/above the tier, buy back below. */
const KEEP_TIER_OPTIONS = [
  { tier: 0, label: 'Keep All', rarity: 'common' },
  { tier: 1, label: 'Rare+', rarity: 'rare' },
  { tier: 2, label: 'Epic+', rarity: 'epic' },
  { tier: 3, label: 'Legendary', rarity: 'legendary' },
] as const

function glowMix(color: string, amount: number) {
  return `color-mix(in oklch, ${color} ${amount}%, transparent)`
}

function SolIcon({ className = 'size-4' }: { className?: string }) {
  const gradientId = useId()

  return (
    <svg
      viewBox="0 0 397 311"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="360" x2="141" y1="24" y2="267">
          <stop stopColor="#00FFA3" />
          <stop offset="1" stopColor="#DC1FFF" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${gradientId})`}
        d="M64.5 237.9c2.3-2.3 5.5-3.7 8.9-3.7h316.2c5.6 0 8.4 6.8 4.5 10.7l-62.5 62.5c-2.3 2.3-5.5 3.7-8.9 3.7H6.5c-5.6 0-8.4-6.8-4.5-10.7l62.5-62.5Zm0-234.2C66.8 1.4 70 0 73.4 0h316.2c5.6 0 8.4 6.8 4.5 10.7l-62.5 62.5c-2.3 2.3-5.5 3.7-8.9 3.7H6.5c-5.6 0-8.4-6.8-4.5-10.7L64.5 3.7Zm267.1 113.6c-2.3-2.3-5.5-3.7-8.9-3.7H6.5c-5.6 0-8.4 6.8-4.5 10.7l62.5 62.5c2.3 2.3 5.5 3.7 8.9 3.7h316.2c5.6 0 8.4-6.8 4.5-10.7l-62.5-62.5Z"
      />
    </svg>
  )
}

function SolAmount({
  value,
  decimals,
  className = '',
  iconClassName = 'size-4',
}: {
  value: number
  decimals?: number
  className?: string
  iconClassName?: string
}) {
  return (
    <span className={`inline-flex items-center gap-1 font-mono tabular-nums ${className}`}>
      <span>{fmtSol(value, decimals)}</span>
      <SolIcon className={iconClassName} />
      <span className="sr-only"> SOL</span>
    </span>
  )
}

function lamportsToSolNumber(value: { toString(): string }): number {
  return Number(value.toString()) / LAMPORTS_PER_SOL
}

export function sameOpening(a: OpeningEntry, b: OpeningEntry): boolean {
  if (a.mint && b.mint) return a.mint === b.mint
  if (a.signature && b.signature) return a.signature === b.signature
  return a.id === b.id
}

export function withOptimisticOpening(
  entries: OpeningEntry[],
  optimistic: OpeningEntry | null,
): OpeningEntry[] {
  return withOptimisticOpenings(entries, optimistic ? [optimistic] : [])
}

export function withOptimisticOpenings(
  entries: OpeningEntry[],
  optimistic: OpeningEntry[],
): OpeningEntry[] {
  const pending = optimistic.filter(
    (candidate, index) =>
      !entries.some((entry) => sameOpening(entry, candidate)) &&
      !optimistic
        .slice(0, index)
        .some((entry) => sameOpening(entry, candidate)),
  )

  return [
    ...pending,
    ...entries.filter(
      (entry) => !pending.some((candidate) => sameOpening(entry, candidate)),
    ),
  ].slice(0, RECENT_OPENINGS_LIMIT)
}

export function prizeDeliveredToOpening(
  event: {
    config: PublicKey
    user: PublicKey
    mint: PublicKey
    tier: number
    referencePrice: { toString(): string }
  },
  signature: string,
  rpcEndpoint: string,
): OpeningEntry {
  const mint = event.mint.toBase58()
  return {
    id: `${signature}:${mint}`,
    mint,
    who: event.user.toBase58(),
    ago: 'just now',
    name: `Prize ${mint.slice(0, 4)}...${mint.slice(-4)}`,
    image: null,
    tier: rarityFromTier(event.tier),
    value: lamportsToSolNumber(event.referencePrice),
    signature,
    explorerUrl: solscanTxUrl(signature, rpcEndpoint),
  }
}

export function GachaView({
  initialPackId,
  initialConfigViews,
}: {
  initialPackId?: string
  initialConfigViews: GachaConfigViews
}) {
  const wallet = useAppWallet()
  const { publicKey } = wallet
  const { connection } = useConnection()
  const { openConnectModal } = wallet
  const toast = useToast()
  const playSfx = useGachaSfx()

  const [selectedIndex, setSelectedIndex] = useState(() =>
    packIndexFromId(initialPackId, TENANTS.length),
  )
  const [phase, setPhase] = useState<MachinePhase>('idle')
  const [openingVisual, setOpeningVisual] = useState<OpeningVisual>('idle')
  const [opening, setOpening] = useState(false)
  const [txStatus, setTxStatus] = useState<string | null>(null)
  const [result, setResult] = useState<GachaResult | null>(null)
  const [lastShare, setLastShare] = useState<{
    owner: string
    result: GachaResult
    packImage: string
  } | null>(null)
  const [lastShareOpen, setLastShareOpen] = useState(false)
  const [feed, setFeed] = useState<OpeningEntry[]>([])
  const [feedLoading, setFeedLoading] = useState(true)
  const [feedError, setFeedError] = useState<string | null>(null)
  const [configViews, setConfigViews] =
    useState<GachaConfigViews>(initialConfigViews)
  const [freeSpins, setFreeSpins] = useState(0)
  const [referralProfileLookup, setReferralProfileLookup] = useState<{
    key: string
    exists: boolean | null
  } | null>(null)
  const [turboEnabled, setTurboEnabled] = useState(false)
  const [turboSpins, setTurboSpins] = useState(3)
  const [keepTier, setKeepTier] = useState(1)
  const [turboOutcome, setTurboOutcome] = useState<TurboOpenOutcome | null>(null)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const deliveryFeedRefreshGate = useRef<ReturnType<
    typeof createDeliveryFeedRefreshGate
  > | null>(null)
  const activeOpeningTrace = useRef<string | null>(null)
  const referralNoticeShown = useRef(false)
  const optimisticOpenings = useRef<OpeningEntry[]>([])
  const provisionalDeliveryIds = useRef(new Set<string>())
  const skipInitialConfigRefresh = useRef(
    TENANTS.every(({ ref }) => initialConfigViews[ref.config.toBase58()]),
  )

  const tenant = TENANTS[selectedIndex] ?? TENANTS[0]
  const activeRef = tenant.ref
  const activeKey = activeRef.config.toBase58()
  const referralLookupKey = publicKey
    ? `${publicKey.toBase58()}:${activeKey}`
    : null
  const hasReferralProfile =
    referralProfileLookup?.key === referralLookupKey
      ? referralProfileLookup.exists
      : null
  const activeView = configViews[activeKey] ?? null
  // Purely presentational: the rip path never consults this, the on-chain
  // checks remain the authority.
  const restocking = !!activeView && (activeView.paused || activeView.soldOut)
  const glow = ACCENT_GLOW[packAccent(selectedIndex)] ?? ACCENT_GLOW.primary
  const connected = !!publicKey
  const displayName = activeView?.name || 'Loading pack…'
  const displayPrice = activeView?.priceSol ?? 0
  const displayOdds = activeView?.odds ?? RARITY_ODDS
  const displayBuybackPct = activeView?.buybackPct ?? 85
  const activePackImage = packImage(selectedIndex)
  const shareableLastWin =
    lastShare?.owner === publicKey?.toBase58() ? lastShare : null
  // A keep threshold routes below-threshold pulls through instant buyback, so
  // it needs buyback to be live on this config.
  const keepTierAvailable =
    !!activeView && !activeView.buybackPaused && activeView.buybackPct > 0
  const effectiveKeepTier = keepTierAvailable ? keepTier : 0

  const refreshFeed = useCallback(async (
    showLoading = true,
    dropMissingProvisional = false,
  ) => {
    const startedAt = performance.now()
    const traceId = activeOpeningTrace.current
    debugGacha('feed-refresh-start', { traceId, activeKey, showLoading })
    if (showLoading) setFeedLoading(true)
    setFeedError(null)
    try {
      const response = await fetch(
        `/api/gacha/recent?config=${encodeURIComponent(activeKey)}`,
      )
      debugGacha('feed-refresh-response', {
        traceId,
        activeKey,
        status: response.status,
        elapsedMs: Math.round(performance.now() - startedAt),
      })
      if (!response.ok) throw new Error('Recent openings request failed')
      const data = (await response.json()) as { entries?: OpeningEntry[] }
      const entries = data.entries ?? []
      optimisticOpenings.current = optimisticOpenings.current.filter((candidate) => {
        if (entries.some((entry) => sameOpening(entry, candidate))) {
          provisionalDeliveryIds.current.delete(candidate.id)
          return false
        }
        if (
          dropMissingProvisional
          && provisionalDeliveryIds.current.delete(candidate.id)
        ) return false
        return true
      })
      setFeed(withOptimisticOpenings(entries, optimisticOpenings.current))
      debugGacha('feed-refresh-complete', {
        traceId,
        activeKey,
        entries: entries.length,
        optimistic: optimisticOpenings.current.length,
        elapsedMs: Math.round(performance.now() - startedAt),
      })
    } catch (error) {
      debugGacha('feed-refresh-error', {
        traceId,
        activeKey,
        error: error instanceof Error ? error.message : String(error),
        elapsedMs: Math.round(performance.now() - startedAt),
      })
      setFeedError('Could not load recent rewards.')
    } finally {
      setFeedLoading(false)
    }
  }, [activeKey])

  // The feed follows the selected pack; clear it when the tenant changes.
  useEffect(() => {
    setFeed([])
    optimisticOpenings.current = []
    provisionalDeliveryIds.current.clear()
    void refreshFeed()
  }, [refreshFeed])

  const refreshFreeSpins = useCallback(async () => {
    if (!publicKey) {
      setFreeSpins(0)
      setReferralProfileLookup(null)
      return
    }
    const key = `${publicKey.toBase58()}:${activeKey}`
    try {
      const profile = await fetchReferralProfile(
        publicKey,
        createNftGachaProgram(connection),
        activeRef,
      )
      setFreeSpins(profile ? Number(profile.freeSpins.toString()) : 0)
      setReferralProfileLookup({ key, exists: !!profile })
    } catch {
      setFreeSpins(0)
      setReferralProfileLookup({ key, exists: null })
    }
  }, [activeKey, activeRef, connection, publicKey])

  useEffect(() => {
    const timer = setTimeout(() => void refreshFreeSpins(), 0)
    return () => clearTimeout(timer)
  }, [refreshFreeSpins])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const linkParams = new URLSearchParams(window.location.search)
    const hasRef = linkParams.has('r') || linkParams.has('ref')
    const saved = storeReferrerFromSearch(
      window.location.search,
      publicKey ?? null,
      activeRef.config,
    )
    if (hasRef && saved && !referralNoticeShown.current) {
      referralNoticeShown.current = true
      toast({
        kind: 'info',
        message: 'Referral saved. It will activate on your first rip.',
      })
    }
  }, [activeRef, publicKey, toast])

  useEffect(() => {
    const refreshGate = createDeliveryFeedRefreshGate(() => {
      debugGacha('delivery-feed-refresh-released', {
        traceId: activeOpeningTrace.current,
        activeKey,
      })
      void refreshFeed(false)
    })
    deliveryFeedRefreshGate.current = refreshGate
    const program = createNftGachaProgram(connection)
    const subscription = program.addEventListener(
      'prizeDelivered',
      (event, _slot, signature) => {
        if (!event.config.equals(activeRef.config)) return
        const entry = prizeDeliveredToOpening(
          event,
          signature,
          connection.rpcEndpoint,
        )
        optimisticOpenings.current = [
          entry,
          ...optimisticOpenings.current.filter(
            (candidate) => !sameOpening(candidate, entry),
          ),
        ].slice(0, RECENT_OPENINGS_LIMIT)
        provisionalDeliveryIds.current.add(entry.id)
        setFeed((current) => [
          entry,
          ...current.filter((candidate) => !sameOpening(candidate, entry)),
        ].slice(0, RECENT_OPENINGS_LIMIT))
        debugGacha('delivery-event-observed', {
          traceId: activeOpeningTrace.current,
          activeKey,
          signature,
          mint: entry.mint,
          deferred: !!activeOpeningTrace.current,
        })
        refreshGate.deliveryObserved()
        timers.current.push(setTimeout(
          () => void refreshFeed(false, true),
          RECENT_OPENINGS_RECONCILIATION_DELAY_MS,
        ))
      },
      'confirmed',
    )

    return () => {
      if (deliveryFeedRefreshGate.current === refreshGate) {
        deliveryFeedRefreshGate.current = null
      }
      void program.removeEventListener(subscription)
    }
  }, [activeKey, activeRef.config, connection, refreshFeed])

  // Load every tenant's config so unselected pack cards show live data too.
  // Failed reads preserve any server seed and otherwise leave a loading state.
  const refreshConfigViews = useCallback(async () => {
    const program = createNftGachaProgram(connection)
    const results = await Promise.allSettled(
      TENANTS.map(async ({ ref }) => {
        const [config, commonLen] = await Promise.all([
          fetchConfig(program, ref.config),
          fetchBucketLen(TIER_COMMON, ref, connection),
        ])
        return [
          ref.config.toBase58(),
          gachaConfigView(config, commonLen),
        ] as const
      }),
    )
    const views: GachaConfigViews = {}
    for (const result of results) {
      if (result.status === 'fulfilled') {
        const [key, view] = result.value
        views[key] = view
      }
    }
    setConfigViews((current) => ({ ...current, ...views }))
  }, [connection])

  useEffect(() => {
    // The server fetched a complete set immediately before this render. Avoid
    // duplicating those RPC reads during hydration; a partial server result
    // still gets repaired by the client path below.
    if (skipInitialConfigRefresh.current) {
      skipInitialConfigRefresh.current = false
      return
    }
    void refreshConfigViews()
  }, [refreshConfigViews])

  // While a restock banner is up, keep re-checking so the machine reopens
  // without a manual reload. The operational path schedules nothing.
  useEffect(() => {
    const anyRestocking = Object.values(configViews).some(
      (view) => view.paused || view.soldOut,
    )
    if (!anyRestocking) return
    const timer = setInterval(() => void refreshConfigViews(), 60_000)
    const onFocus = () => void refreshConfigViews()
    window.addEventListener('focus', onFocus)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [configViews, refreshConfigViews])

  // Flip the banner on when a rip fails for stock/pause reasons anyway — the
  // on-chain checks are the authority, this view state is only a mirror.
  const markActiveViewRestocking = useCallback(() => {
    setConfigViews((current) => {
      const view = current[activeKey]
      return view
        ? { ...current, [activeKey]: { ...view, soldOut: true } }
        : current
    })
  }, [activeKey])

  const wait = (ms: number) =>
    new Promise<void>((res) => {
      const t = setTimeout(res, ms)
      timers.current.push(t)
    })

  const runOpen = useCallback(async () => {
    if (opening) return
    if (!connected || !publicKey) {
      openConnectModal()
      return
    }
    playSfx('start')
    const traceId = openingTraceId('rip')
    let stage = 'starting'
    activeOpeningTrace.current = traceId
    debugGacha('rip-start', {
      traceId,
      wallet: publicKey?.toBase58(),
      activeKey,
      rpc: debugRpcEndpoint(connection.rpcEndpoint),
    })
    deliveryFeedRefreshGate.current?.openingStarted()
    setOpening(true)
    setPhase('idle')
    setOpeningVisual('wallet')
    setTxStatus('Preparing wallet transaction...')
    setResult(null)

    let submittedExplorerUrl: string | undefined
    let acceptDeliveryUpdates = true
    const ticketResolutionObserver: {
      current: SignatureResolutionWaiter<RipTicketAccount> | null
    } = { current: null }
    const installTicketResolutionObserver = (transaction: RipTxResult) => {
      if (ticketResolutionObserver.current) return ticketResolutionObserver.current
      const waiter = createSignatureResolutionWaiter((signature) =>
        waitForRipDeliveryBySignature(transaction.ticket, signature, {
          user: publicKey,
          config: activeRef.config,
          connection,
        }),
      )
      ticketResolutionObserver.current = observeTicketResolutions({
        connection,
        ticket: transaction.ticket,
        instructionNames: ['Deliver'],
        waiter,
      })
      return ticketResolutionObserver.current
    }
    const walletAnimation = startPackOpeningLoop({
      setPhase,
      playSound: playSfx,
      wait,
    })

    try {
      const referrer = resolveReferrerForRip(
        window.location.search,
        publicKey,
        activeRef.config,
      )
      let animationPromise: Promise<void> | null = null
      const submitted = await waitForTransactionSubmission<RipTxResult>(
        (onSubmitted) =>
          sendRipTransaction(
            wallet,
            connection,
            activeRef,
            referrer,
            { onSubmitted },
        ),
        (transaction) => {
          installTicketResolutionObserver(transaction)
          stage = 'submitted'
          submittedExplorerUrl = transaction.explorerUrl
          debugGacha('rip-submitted-callback', {
            traceId,
            signature: transaction.signature,
            ticket: transaction.ticket.toBase58(),
          })
          walletAnimation.stop()
          setOpeningVisual('delivery')
          animationPromise = wait(PACK_DELIVERY_ANIMATION_DURATION_MS)
        },
      )
      if (!animationPromise) {
        walletAnimation.stop()
        setOpeningVisual('delivery')
        animationPromise = wait(PACK_DELIVERY_ANIMATION_DURATION_MS)
      }

      debugGacha('rip-submission-complete', {
        traceId,
        signature: submitted.signature,
        ticket: submitted.ticket.toBase58(),
      })
      const liveDelivery = installTicketResolutionObserver(submitted).promise.then(
        (ticket) => {
          debugGacha('rip-delivery-signature-matched', {
            traceId,
            ticket: submitted.ticket.toBase58(),
            user: ticket.user.toBase58(),
            mint: ticket.selectedMint.toBase58(),
          })
          return { ticket, deliveryConfirmed: true as const }
        },
      )

      void refreshFreeSpins()
      setConfigViews((current) => ({
        ...current,
        [activeKey]: {
          name: current[activeKey]?.name ?? '',
          priceSol: lamportsToSolNumber(submitted.priceLamports),
          odds: current[activeKey]?.odds ?? RARITY_ODDS,
          buybackPct: current[activeKey]?.buybackPct ?? 85,
          buybackPaused: current[activeKey]?.buybackPaused ?? false,
          paused: current[activeKey]?.paused ?? false,
          soldOut: current[activeKey]?.soldOut ?? false,
        },
      }))
      toast({
        kind: 'info',
        message: 'Rip submitted. Waiting for VRF selection.',
        href: submitted.explorerUrl,
      })
      setTxStatus('Waiting for VRF selection...')

      const deliveryPromise = (async () => {
        stage = 'waiting-selection'
        debugGacha('rip-selection-wait-start', {
          traceId,
          ticket: submitted.ticket.toBase58(),
        })
        const selectionAbort = new AbortController()
        const selection = await Promise.race([
          waitForRipSelection(submitted.ticket, {
            connection,
            signal: selectionAbort.signal,
          }).then((ticket) => ({
            ticket,
            deliveryConfirmed: ripStatusName(ticket.status) === 'delivered',
          })),
          liveDelivery,
        ])
        selectionAbort.abort()
        const ticket = selection.ticket
        stage = 'loading-prize'
        debugGacha('rip-selection-ready', {
          traceId,
          ticket: submitted.ticket.toBase58(),
          ticketUser: ticket.user.toBase58(),
          mint: ticket.selectedMint.toBase58(),
          tier: ticket.tier,
        })
        void refreshFreeSpins()
        if (acceptDeliveryUpdates) setTxStatus('Loading selected prize...')
        const res = await fetch('/api/gacha/open', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            packId: PACK_TEMPLATE.id,
            mint: ticket.selectedMint.toBase58(),
            tier: ticket.tier,
            config: activeKey,
          }),
        })
        const data = (await res.json()) as GachaResult | { error: string }
        debugGacha('rip-prize-response', {
          traceId,
          ticket: submitted.ticket.toBase58(),
          status: res.status,
          hasError: 'error' in data,
        })
        if ('error' in data) throw new Error(data.error)
        void preloadNftImage(data.nft.image, 'reveal')
        if (acceptDeliveryUpdates) setTxStatus('Waiting for NFT delivery...')
        stage = 'waiting-delivery'
        let deliveryChecks = 0
        if (!selection.deliveryConfirmed) {
          const deliveryAbort = new AbortController()
          await Promise.race([
            liveDelivery.then(() => undefined),
            waitForOnChainResolution(
              async () => {
                deliveryChecks += 1
                debugGacha('rip-delivery-check-start', {
                  traceId,
                  ticket: submitted.ticket.toBase58(),
                  check: deliveryChecks,
                })
                try {
                  const resolved = await hasRipDeliveryTransaction(
                    submitted.ticket,
                    connection,
                  )
                  debugGacha('rip-delivery-check', {
                    traceId,
                    ticket: submitted.ticket.toBase58(),
                    check: deliveryChecks,
                    resolved,
                  })
                  return resolved
                } catch (error) {
                  debugGacha('rip-delivery-check-error', {
                    traceId,
                    ticket: submitted.ticket.toBase58(),
                    check: deliveryChecks,
                    error: error instanceof Error ? error.message : String(error),
                  })
                  throw error
                }
              },
              { wait, signal: deliveryAbort.signal },
            ),
          ])
          deliveryAbort.abort()
        }
        debugGacha('rip-delivery-ready', {
          traceId,
          ticket: submitted.ticket.toBase58(),
          checks: deliveryChecks,
        })
        return data
      })()

      stage = 'waiting-animation-and-delivery'
      const ready = await waitForAnimationAndDelivery(
        animationPromise,
        deliveryPromise,
      )
      acceptDeliveryUpdates = false

      const reveal: GachaResult = {
        ...ready,
        ticket: submitted.ticket.toBase58(),
        signature: submitted.signature,
        explorerUrl: submitted.explorerUrl,
        deliveryStatus: 'delivered',
      }

      stage = 'revealing'
      debugGacha('rip-reveal-ready', {
        traceId,
        ticket: reveal.ticket,
        mint: reveal.mint,
        owner: publicKey?.toBase58(),
      })
      setResult(reveal)
      setLastShare({
        owner: publicKey?.toBase58() ?? '',
        result: reveal,
        packImage: activePackImage,
      })
      setFeed((current) => {
        const entry = resultToEntry(reveal, publicKey?.toBase58() ?? '')
        optimisticOpenings.current = [entry]
        return [
          entry,
          ...current.filter((item) => !sameOpening(item, entry)),
        ].slice(0, RECENT_OPENINGS_LIMIT)
      })
      timers.current.push(
        setTimeout(
          () => void refreshFeed(false),
          RECENT_OPENINGS_RECONCILIATION_DELAY_MS,
        ),
      )
      debugGacha('rip-result-published', {
        traceId,
        ticket: reveal.ticket,
        mint: reveal.mint,
      })
      playSfx(reveal.tier === 'legendary' || reveal.tier === 'epic' ? 'rare' : 'reveal')
      if (reveal.tier === 'legendary' || reveal.tier === 'epic') {
        toast({
          kind: 'success',
          message: `${RARITY_META[reveal.tier].label} pull! ${reveal.nft.name} worth ${fmtSol(
            reveal.value,
          )} SOL`,
        })
      }
    } catch (error) {
      const raw = error instanceof Error ? error.message : 'Something went wrong.'
      debugGacha('rip-error', {
        traceId,
        stage,
        submitted: !!submittedExplorerUrl,
        error: raw,
      })
      if (submittedExplorerUrl) return
      const rejected = /reject|declin|cancel/i.test(raw)
      if (!rejected && RESTOCK_ERROR_PATTERN.test(raw)) {
        markActiveViewRestocking()
        toast({ kind: 'info', message: `${RESTOCK_MESSAGE} ${RESTOCK_SUBLINE}` })
      } else {
        toast({
          kind: 'error',
          message: rejected ? 'Transaction was not signed.' : raw,
        })
      }
    } finally {
      debugGacha('rip-finished', {
        traceId,
        stage,
        submitted: !!submittedExplorerUrl,
      })
      acceptDeliveryUpdates = false
      ticketResolutionObserver.current?.close()
      walletAnimation.stop()
      setPhase('idle')
      setOpeningVisual('idle')
      setTxStatus(null)
      setOpening(false)
      deliveryFeedRefreshGate.current?.openingFinished()
      if (activeOpeningTrace.current === traceId) activeOpeningTrace.current = null
    }
  }, [opening, connected, wallet, connection, activeRef, activeKey, activePackImage, markActiveViewRestocking, openConnectModal, toast, publicKey, playSfx, refreshFeed, refreshFreeSpins])

  const runTurboOpen = useCallback(async () => {
    if (opening) return
    if (!connected || !publicKey) {
      openConnectModal()
      return
    }
    playSfx('start')
    const traceId = openingTraceId('turbo')
    let stage = 'starting'
    activeOpeningTrace.current = traceId
    debugGacha('turbo-start', {
      traceId,
      wallet: publicKey?.toBase58(),
      activeKey,
      rpc: debugRpcEndpoint(connection.rpcEndpoint),
      spins: turboSpins,
      threshold: effectiveKeepTier,
    })
    deliveryFeedRefreshGate.current?.openingStarted()
    setOpening(true)
    setPhase('idle')
    setOpeningVisual('wallet')
    setTxStatus('Preparing wallet transaction...')
    setResult(null)
    setTurboOutcome(null)

    const spins = turboSpins
    const threshold = effectiveKeepTier
    let submittedExplorerUrl: string | undefined
    let acceptDeliveryUpdates = true
    const ticketResolutionObserver: {
      current: SignatureResolutionWaiter<TurboResolution[]> | null
    } = { current: null }
    const installTicketResolutionObserver = (transaction: TurboRipTxResult) => {
      if (ticketResolutionObserver.current) return ticketResolutionObserver.current
      const waiter = createIndexedSignatureResolutionWaiter(
        transaction.attempts,
        (signature) =>
          waitForTurboResolutionBySignature(transaction.ticket, signature, {
            user: publicKey,
            config: activeRef.config,
            attempts: transaction.attempts,
            connection,
          }),
      )
      ticketResolutionObserver.current = observeTicketResolutions({
        connection,
        ticket: transaction.ticket,
        instructionNames: ['TurboDeliver', 'TurboPayout'],
        waiter,
      })
      return ticketResolutionObserver.current
    }
    const walletAnimation = startPackOpeningLoop({
      setPhase,
      playSound: playSfx,
      wait,
    })

    try {
      let animationPromise: Promise<void> | null = null
      const submitted = await waitForTransactionSubmission<TurboRipTxResult>(
        (onSubmitted) =>
          sendTurboRipTransaction(
            wallet,
            connection,
            activeRef,
            spins,
            threshold,
            resolveReferrerForRip(
              window.location.search,
              publicKey,
              activeRef.config,
            ),
            { onSubmitted },
        ),
        (transaction) => {
          installTicketResolutionObserver(transaction)
          stage = 'submitted'
          submittedExplorerUrl = transaction.explorerUrl
          debugGacha('turbo-submitted-callback', {
            traceId,
            signature: transaction.signature,
            ticket: transaction.ticket.toBase58(),
          })
          walletAnimation.stop()
          setOpeningVisual('delivery')
          animationPromise = wait(PACK_DELIVERY_ANIMATION_DURATION_MS)
        },
      )
      if (!animationPromise) {
        walletAnimation.stop()
        setOpeningVisual('delivery')
        animationPromise = wait(PACK_DELIVERY_ANIMATION_DURATION_MS)
      }

      debugGacha('turbo-submission-complete', {
        traceId,
        signature: submitted.signature,
        ticket: submitted.ticket.toBase58(),
      })
      const liveResolution = installTicketResolutionObserver(submitted).promise.then(
        (resolutions) => {
          debugGacha('turbo-resolution-signatures-matched', {
            traceId,
            ticket: submitted.ticket.toBase58(),
            attempts: resolutions.length,
          })
          return resolvedTurboTicketFromResolutions(publicKey, resolutions)
        },
      )

      void refreshFreeSpins()
      toast({
        kind: 'info',
        message: `Turbo rip submitted: ${spins} ${spins === 1 ? 'spin' : 'spins'}. Waiting for VRF selection.`,
        href: submitted.explorerUrl,
      })
      setTxStatus('Waiting for VRF selection...')

      const deliveryPromise = (async () => {
        stage = 'waiting-selection'
        debugGacha('turbo-settlement-wait-start', {
          traceId,
          ticket: submitted.ticket.toBase58(),
        })
        const settlementAbort = new AbortController()
        const selection = await Promise.race([
          waitForTurboSettlement(submitted.ticket, {
            connection,
            signal: settlementAbort.signal,
          }).then((ticket) => ({
            ticket,
            resolutionConfirmed: turboResolutionComplete(ticket, spins),
          })),
          liveResolution.then((ticket) => ({
            ticket,
            resolutionConfirmed: true,
          })),
        ])
        settlementAbort.abort()
        const ticket = selection.ticket
        stage = 'loading-prizes'
        debugGacha('turbo-settlement-ready', {
          traceId,
          ticket: submitted.ticket.toBase58(),
          ticketUser: ticket.user.toBase58(),
          results: ticket.results.length,
          pendingResolutions: ticket.pendingResolutions,
        })
        if (acceptDeliveryUpdates) setTxStatus('Loading results...')

        const lookups = new Map<string, Promise<GachaResult | null>>()
        const prizeFor = (mint: string, tier: number) => {
          let pending = lookups.get(mint)
          if (!pending) {
            pending = fetch('/api/gacha/open', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                packId: PACK_TEMPLATE.id,
                mint,
                tier,
                config: activeKey,
              }),
            })
              .then(async (res) => {
                const data = (await res.json()) as GachaResult | { error: string }
                if ('error' in data) return null
                void preloadNftImage(data.nft.image, 'reveal')
                return data
              })
              .catch(() => null)
            lookups.set(mint, pending)
          }
          return pending
        }

        const attempts: TurboAttemptOutcome[] = await Promise.all(
          ticket.results.map(async (attempt, index) => {
            const kind =
              turboAttemptKindName(attempt.kind) === 'instantBuyback'
                ? ('buyback' as const)
                : ('deliver' as const)
            const prize = await prizeFor(attempt.mint.toBase58(), attempt.tier)
            const prizeResult: GachaResult | null = prize
              ? {
                  ...prize,
                  ticket: submitted.ticket.toBase58(),
                  signature: submitted.signature,
                  explorerUrl: submitted.explorerUrl,
                  deliveryStatus: kind === 'deliver' ? 'delivered' : 'scheduled',
                }
              : null
            return {
              index,
              kind,
              tier: prizeResult?.tier ?? rarityFromTier(attempt.tier),
              result: prizeResult,
              payoutSol:
                kind === 'buyback' && prizeResult
                  ? prizeResult.value * (displayBuybackPct / 100)
                  : 0,
            }
          }),
        )

        if (acceptDeliveryUpdates) setTxStatus('Waiting for NFT delivery...')
        stage = 'waiting-delivery'
        let deliveryChecks = 0
        if (!selection.resolutionConfirmed) {
          const resolutionAbort = new AbortController()
          await Promise.race([
            liveResolution.then(() => undefined),
            waitForOnChainResolution(
              async () => {
                deliveryChecks += 1
                debugGacha('turbo-delivery-check-start', {
                  traceId,
                  ticket: submitted.ticket.toBase58(),
                  check: deliveryChecks,
                })
                const resolved = await hasCompletedTurboResolution(
                  submitted.ticket,
                  spins,
                  connection,
                )
                debugGacha('turbo-delivery-check', {
                  traceId,
                  ticket: submitted.ticket.toBase58(),
                  check: deliveryChecks,
                  resolved,
                })
                return resolved
              },
              { wait, signal: resolutionAbort.signal },
            ),
          ])
          resolutionAbort.abort()
        }
        debugGacha('turbo-delivery-ready', {
          traceId,
          ticket: submitted.ticket.toBase58(),
          checks: deliveryChecks,
        })

        return {
          attempts,
          keepTier: threshold,
          keptCount: attempts.filter((attempt) => attempt.kind === 'deliver').length,
          totalPayoutSol: attempts.reduce((sum, attempt) => sum + attempt.payoutSol, 0),
          totalPaidSol: lamportsToSolNumber(submitted.paidLamports),
          ticket: submitted.ticket.toBase58(),
          signature: submitted.signature,
          explorerUrl: submitted.explorerUrl,
        } satisfies TurboOpenOutcome
      })()

      stage = 'waiting-animation-and-delivery'
      const outcome = await waitForAnimationAndDelivery(
        animationPromise,
        deliveryPromise,
      )
      acceptDeliveryUpdates = false

      stage = 'revealing'
      debugGacha('turbo-reveal-ready', {
        traceId,
        ticket: outcome.ticket,
        attempts: outcome.attempts.length,
        keptCount: outcome.keptCount,
      })
      setTurboOutcome(outcome)
      const bestResult = bestTurboShareResult(outcome)
      if (bestResult) {
        setLastShare({
          owner: publicKey?.toBase58() ?? '',
          result: bestResult,
          packImage: activePackImage,
        })
      }
      setFeed((current) => {
        const delivered = outcome.attempts.filter(
          (attempt) => attempt.kind === 'deliver' && attempt.result,
        )
        const me = publicKey?.toBase58() ?? ''
        const entries = delivered.map((attempt) =>
          resultToEntry(attempt.result!, me),
        )
        optimisticOpenings.current = entries
        const merged = [
          ...entries,
          ...current.filter(
            (item) => !entries.some((entry) => sameOpening(item, entry)),
          ),
        ].slice(0, RECENT_OPENINGS_LIMIT)
        return merged
      })
      timers.current.push(
        setTimeout(
          () => void refreshFeed(false),
          RECENT_OPENINGS_RECONCILIATION_DELAY_MS,
        ),
      )
      debugGacha('turbo-result-published', {
        traceId,
        ticket: outcome.ticket,
        delivered: outcome.keptCount,
      })
    } catch (error) {
      const raw = error instanceof Error ? error.message : 'Something went wrong.'
      debugGacha('turbo-error', {
        traceId,
        stage,
        submitted: !!submittedExplorerUrl,
        error: raw,
      })
      if (submittedExplorerUrl) return
      const rejected = /reject|declin|cancel/i.test(raw)
      if (!rejected && PAUSED_ERROR_PATTERN.test(raw)) {
        // Paused halts the pack for any attempt count — show the restock
        // banner right away, same as the single-rip path.
        markActiveViewRestocking()
        toast({ kind: 'info', message: `${RESTOCK_MESSAGE} ${RESTOCK_SUBLINE}` })
      } else if (!rejected && RESTOCK_ERROR_PATTERN.test(raw)) {
        // A turbo stock failure only proves the pack can't cover this many
        // spins — fewer spins or a single rip may still work. Re-read the
        // chain instead of declaring the pack sold out; a true sellout
        // raises the restock banner from that refresh.
        void refreshConfigViews()
        toast({
          kind: 'info',
          message: `Not enough Beyblades in stock for ${spins} ${spins === 1 ? 'spin' : 'spins'} — try fewer spins or a single rip.`,
        })
      } else {
        toast({
          kind: 'error',
          message: rejected ? 'Transaction was not signed.' : raw,
        })
      }
    } finally {
      debugGacha('turbo-finished', {
        traceId,
        stage,
        submitted: !!submittedExplorerUrl,
      })
      acceptDeliveryUpdates = false
      ticketResolutionObserver.current?.close()
      walletAnimation.stop()
      setPhase('idle')
      setOpeningVisual('idle')
      setTxStatus(null)
      setOpening(false)
      deliveryFeedRefreshGate.current?.openingFinished()
      if (activeOpeningTrace.current === traceId) activeOpeningTrace.current = null
    }
  }, [opening, connected, wallet, connection, activeRef, activeKey, activePackImage, markActiveViewRestocking, refreshConfigViews, openConnectModal, toast, publicKey, playSfx, turboSpins, effectiveKeepTier, displayBuybackPct, refreshFeed, refreshFreeSpins])

  const acceptTurboKeptBuyback = useCallback(
    async (outcome: TurboOpenOutcome) => {
      if (!publicKey) {
        openConnectModal()
        throw new Error('Connect wallet to accept buyback.')
      }
      const keptMints = outcome.attempts
        .filter((attempt) => attempt.kind === 'deliver' && attempt.result)
        .map((attempt) => new PublicKey(attempt.result!.mint))

      const result = await sendTurboKeptBuybackTransactions(
        wallet,
        connection,
        keptMints,
        activeRef,
      )
      if (result.stillDelivering.length > 0) {
        throw new Error(
          `Bought back ${result.boughtBack.length} of ${keptMints.length}; the rest are still delivering — try again in a few seconds.`,
        )
      }
      toast({
        kind: 'success',
        message: `Instant buyback accepted for ${result.boughtBack.length} ${
          result.boughtBack.length === 1 ? 'NFT' : 'NFTs'
        }.`,
        href: result.explorerUrls[0],
      })
    },
    [activeRef, connection, openConnectModal, publicKey, toast, wallet],
  )

  const acceptBuyback = useCallback(async (reveal: GachaResult) => {
    if (!publicKey) {
      openConnectModal()
      throw new Error('Connect wallet to accept buyback.')
    }

    const tx = await sendBuybackTransaction(
      wallet,
      new PublicKey(reveal.mint),
      connection,
      reveal.ticket ? new PublicKey(reveal.ticket) : undefined,
      activeRef,
    )
    toast({
      kind: 'success',
      message: 'Instant buyback accepted.',
      href: tx.explorerUrl,
    })
  }, [activeRef, connection, openConnectModal, publicKey, toast, wallet])

  const openAction = opening
    ? 'Opening…'
    : !activeView
      ? 'Loading pack…'
      : !connected
        ? 'Connect Wallet to Open'
        : turboEnabled
          ? (
            <>
              Open {turboSpins} {turboSpins === 1 ? 'Pack' : 'Packs'} ·{' '}
              <SolAmount
                value={displayPrice * turboSpins}
                iconClassName="size-4"
              />
            </>
          )
          : freeSpins > 0
            ? (
              <>
                Open Pack · Use Free Spin ·{' '}
                <SolAmount
                  value={displayPrice}
                  className="line-through opacity-60"
                  iconClassName="size-4"
                />
              </>
            )
            : (
              <>
                Open Pack ·{' '}
                <SolAmount value={displayPrice} iconClassName="size-4" />
              </>
            )

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[1.4fr_1fr]">
      {/* Left: machine + pack controls */}
      <section className="flex flex-col gap-5">
        {/* machine stage */}
        <div
          className="relative overflow-hidden rounded-2xl border border-border bg-card"
          style={{
            background: [
              `radial-gradient(ellipse at 50% 78%, ${glowMix(glow, 34)}, transparent 62%)`,
              `radial-gradient(ellipse at 50% 46%, ${glowMix(glow, 16)}, transparent 64%)`,
              'linear-gradient(180deg, color-mix(in oklch, var(--card) 40%, transparent), var(--background))',
            ].join(', '),
          }}
        >
          {openingVisual === 'wallet' && phase !== 'idle' && (
            <SparkField
              color={glow}
              count={phase === 'bursting' ? 24 : 14}
              className="z-0 opacity-50"
            />
          )}
          <div className="relative z-10">
            {openingVisual === 'delivery' ? (
              <GachaDeliveryAnimation
                src={packWaitingAnimation(selectedIndex)}
                packName={displayName}
              />
            ) : (
              <GachaMachine
                phase={openingVisual === 'wallet' ? phase : 'idle'}
                glow={glow}
                packImage={activePackImage}
                packName={displayName}
              />
            )}
          </div>
        </div>

        {/* title + value */}
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground text-balance">
              {displayName}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {packPresentationForTenant(selectedIndex).tagline}
            </p>
          </div>
        </div>

        {/* stat row */}
        <div className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-border bg-border text-center">
          {[
            { label: 'Pack Contains', value: '1 NFT' },
            { label: 'Instant Buyback', value: `${fmtSol(displayBuybackPct, 0)}% of value` },
            { label: 'Big Win Chance', value: `${Math.round((displayOdds.epic + displayOdds.legendary) * 100)}%` },
          ].map((s) => (
            <div key={s.label} className="bg-card px-3 py-3">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                {s.label}
              </p>
              <p className="mt-0.5 text-sm font-bold text-foreground">{s.value}</p>
            </div>
          ))}
        </div>

        {/* open button */}
        <div className="space-y-2">
          <div className="flex items-center">
            {restocking ? (
              <div
                role="status"
                className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-center"
              >
                <p className="text-sm font-bold uppercase tracking-wider text-primary">
                  {RESTOCK_MESSAGE}
                </p>
                <p className="text-xs text-muted-foreground">{RESTOCK_SUBLINE}</p>
              </div>
            ) : (
              <button
                type="button"
                onClick={turboEnabled ? runTurboOpen : runOpen}
                disabled={opening || !activeView}
                className="relative h-14 flex-1 overflow-hidden rounded-xl bg-primary text-base font-bold uppercase tracking-wider text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-70"
              >
                <span className="relative z-10 flex items-center justify-center gap-2">
                  {turboEnabled ? <Zap className="size-5" /> : <Sparkles className="size-5" />}
                  {openAction}
                </span>
              </button>
            )}
          </div>
          {shareableLastWin && (
            <button
              type="button"
              onClick={() => setLastShareOpen(true)}
              disabled={opening}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-4 text-sm font-bold text-primary transition hover:bg-primary/20 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <Share2 className="size-4" aria-hidden="true" />
              <span>Share last win</span>
              <span className="max-w-[45%] truncate text-xs font-medium text-muted-foreground">
                {shareableLastWin.result.nft.name}
              </span>
            </button>
          )}
          {connected && hasReferralProfile === false && (
            <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>
                Your first rip includes an extra{' '}
                <SolAmount
                  value={REFERRAL_PROFILE_RENT_LAMPORTS / LAMPORTS_PER_SOL}
                  decimals={3}
                  iconClassName="size-3"
                />{' '}
                one-time cost to create your account.
              </span>
            </p>
          )}
        </div>
        {/* turbo controls */}
        <div className="rounded-xl border border-border bg-card/60 p-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Zap
                className={`size-4 ${turboEnabled ? 'text-primary' : 'text-muted-foreground'}`}
              />
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
                  Turbo Mode
                </h2>
                <p className="text-[11px] leading-snug text-muted-foreground">
                  Open several packs in one go
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={turboEnabled}
              aria-label="Turbo mode"
              disabled={opening}
              onClick={() => setTurboEnabled((value) => !value)}
              className={[
                'relative h-6 w-11 shrink-0 rounded-full border transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-70',
                turboEnabled ? 'border-primary bg-primary' : 'border-border bg-muted',
              ].join(' ')}
            >
              <span
                className={[
                  'absolute left-0.5 top-1/2 size-4 -translate-y-1/2 rounded-full bg-background transition-transform',
                  turboEnabled ? 'translate-x-[1.25rem]' : 'translate-x-0',
                ].join(' ')}
                aria-hidden
              />
            </button>
          </div>

          {turboEnabled && (
            <div className="mt-3 flex flex-col gap-3">
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Spins
                </p>
                <div
                  className="grid grid-cols-5 gap-1"
                  role="radiogroup"
                  aria-label="Number of spins"
                >
                  {Array.from({ length: MAX_TURBO_SPINS_UI }, (_, i) => i + 1).map(
                    (count) => (
                      <button
                        key={count}
                        type="button"
                        role="radio"
                        aria-checked={turboSpins === count}
                        disabled={opening}
                        onClick={() => setTurboSpins(count)}
                        className={[
                          'min-h-9 rounded-md border text-sm font-bold transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-70',
                          turboSpins === count
                            ? 'border-primary bg-primary/15 text-primary'
                            : 'border-border text-muted-foreground hover:border-muted-foreground/40 hover:text-foreground',
                        ].join(' ')}
                      >
                        {count}
                      </button>
                    ),
                  )}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Keep Threshold
                </p>
                <div
                  className="grid grid-cols-4 gap-1"
                  role="radiogroup"
                  aria-label="Keep threshold"
                >
                  {KEEP_TIER_OPTIONS.map((option) => {
                    const selected = effectiveKeepTier === option.tier
                    const locked = option.tier > 0 && !keepTierAvailable
                    const meta = RARITY_META[option.rarity]
                    return (
                      <button
                        key={option.tier}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={opening || locked}
                        onClick={() => setKeepTier(option.tier)}
                        title={
                          locked
                            ? 'Instant buyback is unavailable on this pack right now.'
                            : undefined
                        }
                        className={[
                          'min-h-9 rounded-md border px-1 text-[11px] font-bold uppercase tracking-wide transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50',
                          selected
                            ? 'bg-card'
                            : 'border-border text-muted-foreground hover:border-muted-foreground/40',
                        ].join(' ')}
                        style={
                          selected
                            ? { borderColor: meta.token, color: meta.token }
                            : undefined
                        }
                      >
                        {option.label}
                      </button>
                    )
                  })}
                </div>
                <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
                  {effectiveKeepTier === 0
                    ? 'Every pull is delivered to your wallet.'
                    : `Pulls below ${RARITY_META[KEEP_TIER_OPTIONS[effectiveKeepTier].rarity].label} are bought back instantly for ${fmtSol(displayBuybackPct, 0)}% of value; the rest are delivered.`}
                  {' '}Free spins apply to single packs only.
                </p>
              </div>
            </div>
          )}
        </div>
        {txStatus && (
          <p className="text-sm text-muted-foreground" role="status">
            {txStatus}
          </p>
        )}

      </section>

      {/* Right: pack picker, odds, feed */}
      <aside className="flex flex-col gap-5">
        {/* pack picker */}
        <div className="rounded-xl border border-border bg-card/60 p-3">
          <div className="mb-2 px-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
              Choose a Pack
            </h2>
          </div>
          <div className="flex flex-col gap-2">
            {TENANTS.map((t, index) => {
              const selected = index === selectedIndex
              const key = t.ref.config.toBase58()
              const view = configViews[key] ?? null
              const pglow =
                ACCENT_GLOW[packAccent(index)] ?? ACCENT_GLOW.primary
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`Select ${view?.name || 'loading pack'}`}
                  onClick={() => !opening && setSelectedIndex(index)}
                  className={[
                    'group flex min-h-36 items-center gap-5 rounded-lg border p-4 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                    selected
                      ? 'bg-card'
                      : 'border-border hover:border-muted-foreground/40',
                  ].join(' ')}
                  style={
                    selected
                      ? {
                          borderColor: pglow,
                          boxShadow: `inset 0 0 0 1px ${glowMix(pglow, 20)}`,
                        }
                      : undefined
                  }
                >
                  <span
                    className={[
                      'gacha-pack-preview relative flex h-28 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg motion-safe:transition-transform motion-safe:group-hover:scale-[1.02]',
                      selected ? 'is-selected' : '',
                    ].join(' ')}
                    style={{
                      boxShadow: `0 16px 36px -24px ${pglow}`,
                    }}
                  >
                    <Image
                      src={packImage(index)}
                      alt=""
                      width={1200}
                      height={1800}
                      className="relative z-10 h-full w-auto object-contain drop-shadow-lg"
                    />
                    <span className="gacha-pack-shine" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-foreground">
                      {view?.name || 'Loading pack…'}
                    </span>
                    <span className="block text-[11px] leading-snug text-muted-foreground">
                      {packPresentationForTenant(index).tagline}
                    </span>
                  </span>
                  <span className="text-sm font-bold text-foreground">
                    {view ? (
                      view.paused || view.soldOut ? (
                        <span className="rounded bg-primary/15 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">
                          Restocking
                        </span>
                      ) : (
                        <SolAmount value={view.priceSol} iconClassName="size-3.5" />
                      )
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        Loading price…
                      </span>
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* odds */}
        <div className="rounded-xl border border-border bg-card/60 p-4">
          <div className="mb-3 flex items-center gap-1.5">
            <Info className="size-3.5 text-muted-foreground" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
              Drop Rates
            </h2>
          </div>
          <div className="flex flex-col gap-2.5">
            {(['legendary', 'epic', 'rare', 'common'] as const).map((tier) => {
              const meta = RARITY_META[tier]
              const pct = displayOdds[tier] * 100
              return (
                <div key={tier}>
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <span style={{ color: meta.token }} className="font-bold uppercase tracking-wider">
                      {meta.label}
                    </span>
                    <span className="text-muted-foreground">{pct.toFixed(0)}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, background: meta.token }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <RecentOpenings
          entries={feed}
          loading={feedLoading}
          error={feedError}
          onRetry={refreshFeed}
        />
      </aside>

      {turboOutcome && (
        <TurboRevealOverlay
          outcome={turboOutcome}
          buybackPct={displayBuybackPct}
          onClose={() => setTurboOutcome(null)}
          onAgain={() => {
            setTurboOutcome(null)
            const t = setTimeout(runTurboOpen, 200)
            timers.current.push(t)
          }}
          onShareResult={(shareResult) => {
            setLastShare({
              owner: publicKey?.toBase58() ?? '',
              result: shareResult,
              packImage: activePackImage,
            })
            setLastShareOpen(true)
          }}
          onBuybackKept={acceptTurboKeptBuyback}
        />
      )}

      {result && (
        <RevealOverlay
          result={result}
          buybackPct={displayBuybackPct}
          packImage={activePackImage}
          onClose={() => setResult(null)}
          onAgain={() => {
            setResult(null)
            const t = setTimeout(runOpen, 200)
            timers.current.push(t)
          }}
          onBuyback={acceptBuyback}
        />
      )}
      {lastShareOpen && shareableLastWin && (
        <WinShareDialog
          result={shareableLastWin.result}
          packImage={shareableLastWin.packImage}
          onClose={() => setLastShareOpen(false)}
        />
      )}
    </div>
  )
}
