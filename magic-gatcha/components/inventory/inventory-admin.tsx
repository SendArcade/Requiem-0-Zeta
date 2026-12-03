'use client'

import { BN } from '@anchor-lang/core'
import { Buffer } from 'buffer'
import { useConnection } from '@solana/wallet-adapter-react'
import {
  ComputeBudgetProgram,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  type AccountInfo,
  type Connection,
  type ParsedAccountData,
  type TransactionInstruction,
} from '@solana/web3.js'
import {
  AlertCircle,
  ArrowRightLeft,
  Boxes,
  CheckCircle2,
  ChevronDown,
  Copy,
  Database,
  ExternalLink,
  FileCode2,
  Gift,
  Info,
  Loader2,
  PauseCircle,
  Pencil,
  PlayCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  TrendingUp,
  WalletCards,
  X,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import {
  BUCKET_TARGET_CAPS,
  DEFAULT_BUYBACK_WINDOW_HOURS,
  DEFAULT_VRF_QUEUE,
  MAX_DEPOSIT_TRANSACTION_BATCH_SIZE,
  MAX_PRICE_UPDATES_PER_TX,
  NFT_GACHA_TX_COMPUTE_UNITS,
  REFERRAL_PROFILE_RENT_LAMPORTS,
  TOKEN_PROGRAM_ID,
  associatedTokenAddress,
  buildAddOperatorInstruction,
  buildAwardFreeSpinsInstruction,
  buildDepositPrizeInstruction,
  buildGrowBucketInstruction,
  buildRemoveOperatorInstruction,
  buildInitBucketInstruction,
  buildInitializeConfigInstruction,
  buildMovePrizeInstruction,
  buildSetBuybackInstruction,
  buildSetPausedInstruction,
  buildUpdateConfigInstruction,
  buildUpdatePrizePriceInstruction,
  buildWithdrawPrizeInstruction,
  fetchBucketIndex,
  fetchConfig,
  buildOperatorWithdrawTreasuryInstruction,
  confirmTransactionOrThrow,
  createNftGachaProgram,
  fetchNftTransferKind,
  fetchPrizeRecord,
  fetchPrizeRecords,
  NFT_GACHA_PROGRAM_ID,
  operatorRecordPda,
  resolveTenants,
  signAndSendWalletTransaction,
  signAndSendWalletTransactionBatch,
  solscanAddressUrl,
  solscanTxUrl,
  treasuryPda,
  vaultAuthorityPda,
  type ConfigUpdate,
  type NftTransferKind,
  type ConfigAccount,
  type PrizeRecordAccount,
} from '@/lib/nft-gacha/program'
import { useToast } from '@/components/toast'
import { useAppWallet } from '@/components/providers/wallet-provider'
import {
  chunkFreeSpinAwards,
  freeSpinAwardsToCsv,
  parseFreeSpinsCsv,
} from '@/lib/free-spins-batch'
import { fmtNum, shortAddr } from '@/lib/format'
import {
  resolveNftDisplayMetadata,
  type NftCacheStatus,
} from '@/lib/nft-display-metadata'
import {
  decodeMetaplexMetadata,
  jsonCollectionName,
  jsonImageField,
  jsonStringField,
  normalizeNftUri,
  parseJsonDataUri,
  resolveMetadataImage,
} from '@/lib/nft-metadata'
import {
  inventorySnapshotRequest,
  mergeRecoveredInventoryMetadata,
  needsInventoryMetadataHydration,
} from '@/lib/inventory-cache'

const TIER_META = [
  { id: 0, label: 'Common' },
  { id: 1, label: 'Rare' },
  { id: 2, label: 'Epic' },
  { id: 3, label: 'Legendary' },
] as const

const TOKEN_METADATA_PROGRAM_ID = new PublicKey(
  'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s',
)
const INPUT_CLASS =
  'h-10 w-full rounded-md border border-input bg-background px-3 text-base text-foreground shadow-sm transition placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm'
const SELECT_CLASS =
  'h-10 w-full rounded-md border border-input bg-background px-3 text-base text-foreground shadow-sm transition focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm'
const BUTTON_BASE =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-3 text-sm font-bold transition focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60'
const BUTTON_PRIMARY = `${BUTTON_BASE} bg-primary text-primary-foreground hover:opacity-90`
const BUTTON_SECONDARY = `${BUTTON_BASE} border border-border bg-card text-foreground hover:border-primary/50 hover:text-primary`
const BUTTON_DANGER = `${BUTTON_BASE} border border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/20`
const TENANTS = resolveTenants()

function clusterLabel(endpoint: string): string {
  if (endpoint.includes('mainnet')) return 'Mainnet'
  if (endpoint.includes('devnet')) return 'Devnet'
  if (endpoint.includes('testnet')) return 'Testnet'
  return 'Configured cluster'
}

type TierId = (typeof TIER_META)[number]['id']

interface ProgramProbe {
  label: string
  address: PublicKey
  exists: boolean
  executable: boolean
  lamports: number
}

interface BucketSnapshot {
  tier: TierId
  address: PublicKey
  exists: boolean
  valid: boolean
  cap: number
  len: number
  dataLength: number
  mints: PublicKey[]
  error?: string
}

interface WalletNft {
  mint: PublicKey
  tokenAccount: PublicKey
  kind: NftTransferKind | null
  eligible: boolean
  ineligibilityReason: string | null
  metadata: NftMetadata | null
  collection: WalletNftCollection
}
interface WalletNftCandidate {
  mint: PublicKey
  tokenAccount: PublicKey
}

interface WalletNftDepositValues {
  referencePriceSol: string
  rarityRank: string
}

interface WalletNftCollection {
  id: string
  name: string
  address: string | null
  verified: boolean
  metadata: NftMetadata | null
}

interface WalletNftCollectionGroup extends WalletNftCollection {
  nfts: WalletNft[]
  eligibleCount: number
  ineligibleCount: number
}

type WalletNftClassification = Omit<WalletNft, 'metadata' | 'collection'>

interface InventorySnapshot {
  config: ConfigAccount | null
  configError: string | null
  treasuryLamports: number
  uniqueUsers: number | null
  freeSpinLiability: FreeSpinLiabilitySnapshot | null
  programs: ProgramProbe[]
  buckets: BucketSnapshot[]
  records: Record<string, PrizeRecordAccount | null>
  metadata: Record<string, NftMetadata | null>
}

interface FreeSpinLiabilitySnapshot {
  freeSpins: BN
  holders: number
}

interface InventoryAdminProps {
  endpoint: string
  initialSnapshot?: InventorySnapshotResponse | null
}

interface NftMetadata {
  name: string | null
  symbol: string | null
  image: string | null
  uri: string | null
  collectionAddress: string | null
  collectionVerified: boolean
  collectionName: string | null
  cacheStatus?: NftCacheStatus | null
  cachedAt?: string | null
}

interface NftDepositEnrichmentResponse {
  name: string | null
  collectionName: string | null
  referencePriceSol: string | null
  rarityRank: number | null
  tier: TierId | null
  rarityUrl: string | null
  sources: {
    price?: string
    rarity?: string
    tier?: string
  }
}

interface InventorySnapshotResponse {
  config: CachedConfigAccount | null
  configError: string | null
  treasuryLamports: number
  // Cached snapshots predating the unique-user metric lack the field.
  uniqueUsers?: number | null
  // Cached snapshots predating the free-spin liability metric lack the field.
  freeSpinLiability?: { freeSpins: string; holders: number } | null
  programs: CachedProgramProbe[]
  buckets: CachedBucketSnapshot[]
  records: Record<string, CachedPrizeRecordAccount | null>
  metadata: Record<string, NftMetadata | null>
}

interface CachedProgramProbe extends Omit<ProgramProbe, 'address'> {
  address: string
}

interface CachedBucketSnapshot extends Omit<BucketSnapshot, 'address' | 'mints'> {
  address: string
  mints: string[]
}

interface CachedConfigAccount {
  admin: string
  vrfOracleQueue: string
  priceLamports: string
  tierOdds: number[]
  buybackBps: number
  treasuryReserve: string
  hydraPriorityTip: string
  totalInventory: string
  inFlight: string
  pendingRefundLamports: string
  ripNonce: string
  grossRevenueLamports: string
  refundLamports: string
  buybackPayoutLamports: string
  awardedReferenceLamports: string
  recycledReferenceLamports: string
  profitLamports: string
  paused: boolean
  buybackPaused: boolean
  buybackWindowSeconds: string
  configBump: number
  treasuryBump: number
  vaultBump: number
  name: string
}

interface CachedPrizeRecordAccount {
  mint: string
  depositedBy: string
  referencePrice: string
  rarityRank: number
  tier: number
  inPool: boolean
  lastDelivered: string
  bump: number
}

function deserializeConfig(config: CachedConfigAccount | null): ConfigAccount | null {
  if (!config) return null
  return {
    admin: new PublicKey(config.admin),
    vrfOracleQueue: new PublicKey(config.vrfOracleQueue),
    priceLamports: new BN(config.priceLamports),
    tierOdds: config.tierOdds,
    buybackBps: config.buybackBps,
    treasuryReserve: new BN(config.treasuryReserve),
    hydraPriorityTip: new BN(config.hydraPriorityTip),
    totalInventory: new BN(config.totalInventory),
    inFlight: new BN(config.inFlight),
    pendingRefundLamports: new BN(config.pendingRefundLamports),
    ripNonce: new BN(config.ripNonce),
    grossRevenueLamports: new BN(config.grossRevenueLamports),
    refundLamports: new BN(config.refundLamports),
    buybackPayoutLamports: new BN(config.buybackPayoutLamports),
    awardedReferenceLamports: new BN(config.awardedReferenceLamports),
    recycledReferenceLamports: new BN(config.recycledReferenceLamports),
    profitLamports: new BN(config.profitLamports),
    paused: config.paused,
    buybackPaused: config.buybackPaused,
    // Cached snapshots predating the buyback window lack the field.
    buybackWindowSeconds: new BN(config.buybackWindowSeconds ?? '0'),
    configBump: config.configBump,
    treasuryBump: config.treasuryBump,
    vaultBump: config.vaultBump,
    name: config.name ?? '',
  }
}

function deserializePrizeRecord(
  record: CachedPrizeRecordAccount | null,
): PrizeRecordAccount | null {
  if (!record) return null
  return {
    mint: new PublicKey(record.mint),
    depositedBy: new PublicKey(record.depositedBy),
    referencePrice: new BN(record.referencePrice),
    rarityRank: record.rarityRank,
    tier: record.tier,
    inPool: record.inPool,
    lastDelivered: new BN(record.lastDelivered ?? '0'),
    bump: record.bump,
  }
}

function deserializeSnapshot(snapshot: InventorySnapshotResponse): InventorySnapshot {
  return {
    config: deserializeConfig(snapshot.config),
    configError: snapshot.configError,
    treasuryLamports: snapshot.treasuryLamports,
    uniqueUsers: snapshot.uniqueUsers ?? null,
    freeSpinLiability: snapshot.freeSpinLiability
      ? {
          freeSpins: new BN(snapshot.freeSpinLiability.freeSpins),
          holders: snapshot.freeSpinLiability.holders,
        }
      : null,
    programs: snapshot.programs.map((item) => ({
      ...item,
      address: new PublicKey(item.address),
    })),
    buckets: snapshot.buckets.map((bucket) => ({
      ...bucket,
      address: new PublicKey(bucket.address),
      mints: bucket.mints.map((mint) => new PublicKey(mint)),
    })),
    records: Object.fromEntries(
      Object.entries(snapshot.records).map(([mint, record]) => [
        mint,
        deserializePrizeRecord(record),
      ]),
    ),
    metadata: snapshot.metadata,
  }
}

function parsePublicKey(value: string, label: string): PublicKey {
  try {
    return new PublicKey(value.trim())
  } catch {
    throw new Error(`${label} is not a valid public key`)
  }
}

function parseU16(value: string, label: string): number {
  if (!/^\d+$/.test(value.trim())) throw new Error(`${label} must be a whole number`)
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 65_535) {
    throw new Error(`${label} must fit in u16`)
  }
  return parsed
}

function parseOdds(values: string[]): [number, number, number, number] {
  const odds = values.map((value, index) =>
    parseU16(value, `${TIER_META[index].label} odds`),
  ) as [number, number, number, number]
  const total = odds.reduce((sum, value) => sum + value, 0)
  if (total !== 10_000) throw new Error('Tier odds must sum to 10,000 bps')
  return odds
}

function parseU32(value: string, label: string): number {
  if (!/^\d+$/.test(value.trim())) throw new Error(`${label} must be a whole number`)
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 4_294_967_295) {
    throw new Error(`${label} must fit in u32`)
  }
  return parsed
}

function parseU64(value: string, label: string): BN {
  if (!/^\d+$/.test(value.trim())) throw new Error(`${label} must be a whole number`)
  const parsed = new BN(value.trim())
  if (parsed.bitLength() > 64) throw new Error(`${label} must fit in u64`)
  return parsed
}

function parseHoursToSeconds(value: string, label: string): BN {
  const cleaned = value.trim()
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    throw new Error(`${label} must be a number of hours`)
  }
  const seconds = Math.round(Number(cleaned) * 3600)
  if (!Number.isSafeInteger(seconds)) throw new Error(`${label} is too large`)
  return new BN(seconds)
}

function secondsToHours(seconds: BN): string {
  return String(Number((seconds.toNumber() / 3600).toFixed(2)))
}

function parseSolToLamports(value: string, label: string): BN {
  const cleaned = value.trim()
  if (!cleaned) return new BN(0)
  if (!/^\d+(\.\d{0,9})?$/.test(cleaned)) {
    throw new Error(`${label} must be a SOL amount with at most 9 decimals`)
  }

  const [whole, fraction = ''] = cleaned.split('.')
  return new BN(whole)
    .mul(new BN(LAMPORTS_PER_SOL))
    .add(new BN(fraction.padEnd(9, '0').slice(0, 9) || '0'))
}

function lamportsToSol(value: BN | number): string {
  const raw = BigInt(value instanceof BN ? value.toString() : value)
  const zero = BigInt(0)
  const sign = raw < zero ? '-' : ''
  const abs = raw < zero ? -raw : raw
  const whole = abs / BigInt(LAMPORTS_PER_SOL)
  const fraction = (abs % BigInt(LAMPORTS_PER_SOL)).toString().padStart(9, '0')
  const trimmed = fraction.replace(/0+$/, '')
  return `${sign}${trimmed ? `${whole.toString()}.${trimmed}` : whole.toString()}`
}

function bpsToPercent(bps: number): string {
  return `${(bps / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`
}

function formatSolBalance(lamports: number): string {
  return (lamports / LAMPORTS_PER_SOL).toLocaleString('en-US', {
    maximumFractionDigits: 6,
  })
}

function metadataPda(mint: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from('metadata'), TOKEN_METADATA_PROGRAM_ID.toBuffer(), mint.toBuffer()],
    TOKEN_METADATA_PROGRAM_ID,
  )[0]
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size))
  }
  return chunks
}

async function mapWithConcurrency<T, U>(
  items: T[],
  limit: number,
  mapItem: (item: T, index: number) => Promise<U>,
): Promise<U[]> {
  const results = new Array<U>(items.length)
  let nextIndex = 0

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (nextIndex < items.length) {
        const index = nextIndex
        nextIndex += 1
        results[index] = await mapItem(items[index], index)
      }
    }),
  )

  return results
}

function decodeMetadataAccount(account: AccountInfo<Buffer> | null): NftMetadata | null {
  if (!account || !account.owner.equals(TOKEN_METADATA_PROGRAM_ID)) return null
  return decodeMetaplexMetadata(account.data)
}

async function fetchJsonMetadata(uri: string): Promise<unknown | null> {
  const normalized = normalizeNftUri(uri)
  if (!normalized) return null
  if (normalized.startsWith('data:')) return parseJsonDataUri(normalized)
  if (!/^https?:\/\//.test(normalized)) return null

  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 3000)
  try {
    const response = await fetch(normalized, { signal: controller.signal })
    if (!response.ok) return null
    return response.json()
  } catch {
    return null
  } finally {
    window.clearTimeout(timeout)
  }
}

async function hydrateMetadata(base: NftMetadata | null): Promise<NftMetadata | null> {
  if (!base) return null
  const json = base.uri ? await fetchJsonMetadata(base.uri) : null

  return {
    name: jsonStringField(json, 'name') || base.name,
    symbol: jsonStringField(json, 'symbol') || base.symbol,
    image: resolveMetadataImage(jsonImageField(json), base.uri),
    uri: base.uri,
    collectionAddress: base.collectionAddress,
    collectionVerified: base.collectionVerified,
    collectionName: jsonCollectionName(json),
    cacheStatus: base.cacheStatus,
    cachedAt: base.cachedAt,
  }
}

async function fetchMintMetadataBaseMap(
  connection: Connection,
  mints: PublicKey[],
): Promise<Record<string, NftMetadata | null>> {
  const uniqueMints = Array.from(
    new Map(mints.map((mint) => [mint.toBase58(), mint])).values(),
  )
  if (uniqueMints.length === 0) return {}

  try {
    const metadataAccounts = (
      await Promise.all(
        chunkArray(uniqueMints.map(metadataPda), 100).map((chunk) =>
          connection.getMultipleAccountsInfo(chunk, 'confirmed'),
        ),
      )
    ).flat()
    return Object.fromEntries(
      uniqueMints.map((mint, index) => [
        mint.toBase58(),
        decodeMetadataAccount(metadataAccounts[index]),
      ]),
    )
  } catch {
    return Object.fromEntries(uniqueMints.map((mint) => [mint.toBase58(), null]))
  }
}

async function hydrateMetadataMap(
  metadata: Record<string, NftMetadata | null>,
): Promise<Record<string, NftMetadata | null>> {
  return Object.fromEntries(
    await mapWithConcurrency(Object.entries(metadata), 8, async ([mint, base]) => [
      mint,
      await hydrateMetadata(base),
    ] as const),
  )
}

function mergeMetadataMaps(
  primary: Record<string, NftMetadata | null>,
  fallback: Record<string, NftMetadata | null>,
): Record<string, NftMetadata | null> {
  const merged = { ...fallback }
  for (const [mint, metadata] of Object.entries(primary)) {
    const backup = fallback[mint]
    merged[mint] = metadata
      ? resolveNftDisplayMetadata({ onChain: metadata, das: backup })
      : backup ?? null
  }
  return merged
}

async function fetchDasMetadataMap(
  mints: PublicKey[],
): Promise<Record<string, NftMetadata | null>> {
  if (mints.length === 0) return {}
  const responses = await mapWithConcurrency(
    chunkArray(mints, 500),
    2,
    async (chunk) => {
      try {
        const response = await fetch('/api/inventory/nft-metadata', {
          method: 'POST',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mints: chunk.map((mint) => mint.toBase58()),
          }),
        })
        if (!response.ok) return {}
        const payload = (await response.json()) as { metadata?: unknown }
        return payload.metadata && typeof payload.metadata === 'object'
          ? payload.metadata as Record<string, NftMetadata | null>
          : {}
      } catch {
        return {}
      }
    },
  )
  return Object.assign({}, ...responses)
}

async function fetchMintMetadataMap(
  connection: Connection,
  mints: PublicKey[],
): Promise<Record<string, NftMetadata | null>> {
  return hydrateMetadataMap(await fetchMintMetadataBaseMap(connection, mints))
}

async function classifyWalletNfts(
  connection: Connection,
  nfts: WalletNftCandidate[],
): Promise<WalletNftClassification[]> {
  return mapWithConcurrency(nfts, 8, async (nft) => {
    try {
      const kind = await fetchNftTransferKind(connection, nft.mint)
      return {
        ...nft,
        kind,
        eligible: true,
        ineligibilityReason: null,
      }
    } catch (error) {
      const reason = errorMessage(error)
      if (
        !reason.includes('is not a parsed SPL token mint') &&
        !reason.includes('must have decimals 0 and supply 1')
      ) {
        throw error
      }
      return {
        ...nft,
        kind: null,
        eligible: false,
        ineligibilityReason: reason,
      }
    }
  })
}

function resolveWalletNftCollection(
  metadata: NftMetadata | null,
  collectionMetadata: Record<string, NftMetadata | null>,
): WalletNftCollection {
  const address = metadata?.collectionAddress ?? null
  if (address) {
    const collection = collectionMetadata[address] ?? null
    return {
      id: `mint:${address}`,
      name:
        collection?.name ??
        metadata?.collectionName ??
        metadata?.symbol ??
        `Collection ${shortAddr(address)}`,
      address,
      verified: metadata?.collectionVerified ?? false,
      metadata: collection,
    }
  }

  const collectionName = metadata?.collectionName?.trim() || null
  const symbol = metadata?.symbol?.trim() || null
  if (collectionName || symbol) {
    return {
      id: symbol
        ? `symbol:${symbol.toLocaleLowerCase()}`
        : `name:${collectionName?.toLocaleLowerCase()}`,
      name: collectionName ?? symbol ?? 'Uncategorized',
      address: null,
      verified: false,
      metadata: null,
    }
  }

  return {
    id: 'uncategorized',
    name: 'Uncategorized',
    address: null,
    verified: false,
    metadata: null,
  }
}

function attachWalletNftMetadata(
  nfts: WalletNftClassification[],
  metadata: Record<string, NftMetadata | null>,
  collectionMetadata: Record<string, NftMetadata | null>,
): WalletNft[] {
  return nfts.map((nft) => {
    const nftMetadata = metadata[nft.mint.toBase58()] ?? null
    return {
      ...nft,
      metadata: nftMetadata,
      collection: resolveWalletNftCollection(nftMetadata, collectionMetadata),
    }
  })
}

function parseWalletNft(value: unknown): WalletNftCandidate | null {
  const account = value as {
    pubkey?: PublicKey
    account?: { data?: ParsedAccountData | Buffer }
  }
  const data = account.account?.data
  if (!account.pubkey || !data || !('parsed' in data)) return null

  const info = data.parsed?.info as
    | {
        mint?: string
        tokenAmount?: { amount?: string; decimals?: number }
      }
    | undefined
  if (
    !info?.mint ||
    info.tokenAmount?.amount !== '1' ||
    info.tokenAmount.decimals !== 0
  ) {
    return null
  }

  return {
    mint: new PublicKey(info.mint),
    tokenAccount: account.pubkey,
  }
}

function isWalletCancel(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /reject|declin|cancel/i.test(message)
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

function tierLabel(tier: TierId | null): string | null {
  if (tier === null) return null
  return TIER_META[tier]?.label ?? null
}

export function canEditReferencePrice(
  isAdmin: boolean,
  isOperator: boolean,
): boolean {
  return isAdmin || isOperator
}

export function canMovePrizeTier(
  isAdmin: boolean,
  isOperator: boolean,
): boolean {
  return isAdmin || isOperator
}

/** Parses a signed percentage ("+10", "-5", "2.5") into whole basis points. */
export function parsePercentToBps(value: string): number {
  const cleaned = value.trim()
  if (!/^[+-]?\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new Error('Adjustment must be a percentage with at most 2 decimals')
  }
  const bps = Math.round(Number(cleaned) * 100)
  if (bps === 0) throw new Error('Adjustment must not be zero')
  if (bps <= -10_000) throw new Error('Adjustment must be greater than -100%')
  if (bps > 100_000) throw new Error('Adjustment must be at most +1000%')
  return bps
}

/** Applies a basis-point adjustment to a lamport price, flooring the result. */
export function adjustLamportsByBps(price: BN, bps: number): BN {
  return price.mul(new BN(10_000 + bps)).div(new BN(10_000))
}

/** Splits selected mint keys into transaction-sized groups for batch price updates. */
export function chunkPriceUpdateMints(
  keys: readonly string[],
  size = MAX_PRICE_UPDATES_PER_TX,
): string[][] {
  const chunks: string[][] = []
  for (let start = 0; start < keys.length; start += size) {
    chunks.push(keys.slice(start, start + size))
  }
  return chunks
}

function buildEnrichmentNote(enrichment: NftDepositEnrichmentResponse): string {
  const parts = [
    enrichment.collectionName,
    enrichment.rarityRank
      ? `rank ${fmtNum(enrichment.rarityRank)}${
          enrichment.sources.rarity ? ` from ${enrichment.sources.rarity}` : ''
        }`
      : null,
    tierLabel(enrichment.tier)
      ? `${tierLabel(enrichment.tier)} tier${
          enrichment.sources.tier ? ` from ${enrichment.sources.tier}` : ''
        }`
      : null,
    enrichment.referencePriceSol
      ? `${enrichment.referencePriceSol} SOL${
          enrichment.sources.price ? ` from ${enrichment.sources.price}` : ''
        }`
      : null,
  ].filter(Boolean)

  return parts.length > 0
    ? `Filled ${parts.join(' · ')}.`
    : 'No auto-fill values were available for this mint.'
}

function formatSimulationError(err: unknown, logs?: string[] | null): string {
  const messageLog = logs?.find((log) => log.includes('Error Message:'))
  const codeLog = logs?.find((log) => log.includes('Error Code:'))
  const anchorMessage = messageLog?.replace(/^Program log:\s*/, '').trim()
  const anchorCode = codeLog?.replace(/^Program log:\s*/, '').trim()
  const lastLogs = logs?.slice(-6).map((log) => log.replace(/^Program log:\s*/, '').trim())

  return [
    'Preflight simulation failed.',
    anchorMessage,
    anchorCode,
    !anchorMessage && `RPC error: ${JSON.stringify(err)}`,
    lastLogs?.length ? `Recent logs: ${lastLogs.join(' | ')}` : undefined,
  ]
    .filter(Boolean)
    .join(' ')
}

async function assertSupportedNftMint(
  connection: Connection,
  mint: PublicKey,
): Promise<NftTransferKind> {
  try {
    return await fetchNftTransferKind(connection, mint)
  } catch (error) {
    throw new Error(`${mint.toBase58()} cannot be deposited: ${errorMessage(error)}`)
  }
}

function Field({
  id,
  label,
  value,
  onChange,
  hint,
  inputMode,
  disabled,
  maxLength,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  hint?: string
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']
  disabled?: boolean
  maxLength?: number
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-bold uppercase text-foreground">
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        inputMode={inputMode}
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        maxLength={maxLength}
        className={INPUT_CLASS}
      />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

function AddressActions({
  address,
  endpoint,
  copied,
  onCopy,
}: {
  address: PublicKey
  endpoint: string
  copied: boolean
  onCopy: (address: string) => void
}) {
  const value = address.toBase58()
  return (
    <div className="flex items-center gap-1">
      <code className="rounded bg-muted px-2 py-1 text-xs text-foreground">
        {shortAddr(value)}
      </code>
      <button
        type="button"
        onClick={() => onCopy(value)}
        className="inline-flex size-10 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
        aria-label={`Copy ${value}`}
      >
        {copied ? <CheckCircle2 className="size-4" /> : <Copy className="size-4" />}
      </button>
      <a
        href={solscanAddressUrl(address, endpoint)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex size-10 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
        aria-label={`Open ${value} on Solscan`}
      >
        <ExternalLink className="size-4" />
      </a>
    </div>
  )
}

function SectionHeader({
  icon,
  title,
  detail,
}: {
  icon: React.ReactNode
  title: string
  detail?: string
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 text-primary">{icon}</div>
      <div>
        <h2 className="text-base font-bold text-foreground">{title}</h2>
        {detail && <p className="mt-1 text-sm text-muted-foreground">{detail}</p>}
      </div>
    </div>
  )
}

function InventoryStat({
  label,
  children,
  className,
}: {
  label: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className="flex flex-col">
      <span className={`font-mono text-sm font-semibold leading-tight ${className ?? ''}`}>
        {children}
      </span>
      <span className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
    </div>
  )
}

function InfoTip({ id, label, children }: {
  id: string
  label: string
  children: React.ReactNode
}) {
  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        className="-m-2 rounded p-2 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Info className="size-3.5" aria-hidden="true" />
      </button>
      <span
        id={id}
        role="tooltip"
        className="pointer-events-none invisible absolute right-0 top-full z-20 mt-2 w-72 rounded-md border border-border bg-card p-3 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-muted-foreground opacity-0 shadow-lg group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100 motion-safe:transition-opacity"
      >
        {children}
      </span>
    </span>
  )
}

function StatusPill({
  children,
  tone = 'muted',
}: {
  children: React.ReactNode
  tone?: 'buy' | 'danger' | 'muted'
}) {
  return (
    <span
      className={[
        'rounded px-2 py-0.5 text-xs font-bold uppercase',
        tone === 'buy'
          ? 'bg-buy/15 text-buy'
          : tone === 'danger'
            ? 'bg-destructive/10 text-destructive'
            : 'bg-muted text-muted-foreground',
      ].join(' ')}
    >
      {children}
    </span>
  )
}

function NftThumbnail({
  metadata,
  mint,
  className = 'size-12',
}: {
  metadata: NftMetadata | null
  mint: PublicKey
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const name = metadata?.name ?? mint.toBase58()
  const src = !failed ? metadata?.image : null

  return (
    <div
      className={`${className} shrink-0 overflow-hidden rounded-md border border-border bg-muted`}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={name}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center font-mono text-[10px] text-muted-foreground">
          NFT
        </div>
      )}
    </div>
  )
}

export function InventoryAdmin({ endpoint, initialSnapshot }: InventoryAdminProps) {
  const { connection } = useConnection()
  const wallet = useAppWallet()
  const { publicKey } = wallet
  const { openConnectModal } = wallet
  const toast = useToast()
  const program = useMemo(() => createNftGachaProgram(connection), [connection])
  const [tenantIndex, setTenantIndex] = useState(0)
  const tenant = TENANTS[tenantIndex] ?? TENANTS[0]
  const configRef = tenant.ref

  // The pack selection lives in the URL (?nonce=…) so a reload or a shared
  // link restores the same pack. Read after mount: the component is
  // server-rendered, where only the default tenant is known.
  useEffect(() => {
    const nonce = new URLSearchParams(window.location.search).get('nonce')
    if (!nonce) return
    const index = TENANTS.findIndex((item) => item.nonce === nonce)
    if (index > 0) setTenantIndex(index)
  }, [])

  const selectTenant = useCallback((index: number) => {
    setTenantIndex(index)
    const nonce = TENANTS[index]?.nonce
    const url = new URL(window.location.href)
    // The default pack keeps the URL clean; a reload lands on it anyway.
    if (!nonce || index === 0) url.searchParams.delete('nonce')
    else url.searchParams.set('nonce', nonce)
    window.history.replaceState(window.history.state, '', url)
  }, [])

  // The server-prefetched snapshot (default tenant) paints content on first
  // render; the mount-time refresh replaces it with fresh chain data.
  const [snapshot, setSnapshot] = useState<InventorySnapshot | null>(() =>
    initialSnapshot ? deserializeSnapshot(initialSnapshot) : null,
  )
  const [walletNfts, setWalletNfts] = useState<WalletNft[]>([])
  const [selectedWalletNftMints, setSelectedWalletNftMints] = useState<string[]>(
    [],
  )
  const [selectedWalletNftValues, setSelectedWalletNftValues] = useState<
    Record<string, WalletNftDepositValues>
  >({})
  const [collectionSearch, setCollectionSearch] = useState('')
  const [expandedCollectionId, setExpandedCollectionId] = useState<string | null>(
    null,
  )
  const [loading, setLoading] = useState(!initialSnapshot)
  const [loadingNfts, setLoadingNfts] = useState(false)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const walletNftRequestRef = useRef(0)
  const walletNftScopeRef = useRef('')

  const [initializeForm, setInitializeForm] = useState({
    nonce: tenant.nonce,
    name: '',
    priceSol: '0.05',
    odds: ['5500', '2500', '1800', '200'],
    buybackBps: '8500',
    buybackWindowHours: String(DEFAULT_BUYBACK_WINDOW_HOURS),
    treasuryReserveSol: '0',
    hydraPriorityTipSol: '0',
  })
  const [configForm, setConfigForm] = useState({
    name: '',
    priceSol: '0.05',
    odds: ['5500', '2500', '1800', '200'],
    buybackBps: '8500',
    buybackPaused: false,
    buybackWindowHours: String(DEFAULT_BUYBACK_WINDOW_HOURS),
    treasuryReserveSol: '0',
    hydraPriorityTipSol: '0',
  })
  const [depositForm, setDepositForm] = useState({
    mint: '',
    authorityAta: '',
    tier: '0',
    referencePriceSol: '0',
    rarityRank: '0',
  })
  const [removeForm, setRemoveForm] = useState({
    mint: '',
  })
  const [operatorForm, setOperatorForm] = useState({
    operator: '',
  })
  const [freeSpinForm, setFreeSpinForm] = useState({
    user: '',
    count: '1',
  })
  const [freeSpinBatch, setFreeSpinBatch] = useState('')
  const [freeSpinBatchProgress, setFreeSpinBatchProgress] = useState<
    string | null
  >(null)
  const [priceEdit, setPriceEdit] = useState<{ mint: string; value: string } | null>(
    null,
  )
  const [priceBatchSelection, setPriceBatchSelection] = useState<ReadonlySet<string>>(
    new Set(),
  )
  const [priceBatchMode, setPriceBatchMode] = useState<'sol' | 'percent'>('sol')
  const [priceBatchValue, setPriceBatchValue] = useState('')
  const [priceBatchProgress, setPriceBatchProgress] = useState<string | null>(null)
  const [tierEdit, setTierEdit] = useState<{ mint: string; value: string } | null>(
    null,
  )
  const [enrichingDeposit, setEnrichingDeposit] = useState(false)
  const [depositEnrichment, setDepositEnrichment] = useState<{
    message: string
    rarityUrl: string | null
  } | null>(null)
  const [depositEnrichmentError, setDepositEnrichmentError] = useState<string | null>(
    null,
  )
  const [withdrawForm, setWithdrawForm] = useState({
    destination: '',
    amountSol: '',
  })
  const [topUpForm, setTopUpForm] = useState({
    amountSol: '',
  })

  // The snapshot rides a ~10-minute CDN cache, so config-derived stats (rip
  // count, revenue, paused flags) can lag the chain. A direct account read
  // overlays fresh config on top; the poll keeps it current while the tab
  // stays open.
  const [liveConfigEntry, setLiveConfigEntry] = useState<{
    config: string
    account: ConfigAccount
  } | null>(null)
  // Serial of the latest live-config read: latest response wins.
  const liveConfigRequestRef = useRef(0)
  const refreshLiveConfig = useCallback(() => {
    const requestId = ++liveConfigRequestRef.current
    const configKey = configRef.config
    const configAddress = configKey.toBase58()
    return fetchConfig(program, configKey)
      .then((account) => {
        if (liveConfigRequestRef.current !== requestId) return
        setLiveConfigEntry({ config: configAddress, account })
      })
      .catch(() => {})
  }, [program, configRef])

  useEffect(() => {
    void refreshLiveConfig()
    const interval = setInterval(() => void refreshLiveConfig(), 30_000)
    return () => clearInterval(interval)
  }, [refreshLiveConfig])

  // The entry is keyed by config address so a read fetched for a previously
  // selected tenant never overlays another tenant's config.
  const liveConfig =
    liveConfigEntry && liveConfigEntry.config === configRef.config.toBase58()
      ? liveConfigEntry.account
      : null
  const config = liveConfig ?? snapshot?.config ?? null
  const connectedAddress = publicKey?.toBase58() ?? ''
  const configAdminAddress = config?.admin.toBase58() ?? ''
  const needsWallet = !publicKey

  const copyAddress = useCallback((value: string) => {
    navigator.clipboard.writeText(value)
    setCopied(value)
    setTimeout(() => setCopied(null), 1200)
  }, [])

  // Keep the initialize form's nonce in step with the selected tenant.
  useEffect(() => {
    setInitializeForm((current) => ({ ...current, nonce: tenant.nonce }))
  }, [tenant.nonce])

  // Fingerprint of the last on-chain config synced into the form. Snapshot
  // refetches that carry no on-chain change must not clobber in-progress
  // edits, and the form must hold the literal on-chain values — a display
  // fallback here would read back as a phantom edit and get saved on-chain.
  const syncedConfigRef = useRef<string | null>(null)
  const syncConfigForm = useCallback((nextConfig: ConfigAccount) => {
    const next = {
      name: nextConfig.name,
      priceSol: lamportsToSol(nextConfig.priceLamports),
      odds: nextConfig.tierOdds.map((value) => String(value)),
      buybackBps: String(nextConfig.buybackBps),
      buybackPaused: nextConfig.buybackPaused,
      buybackWindowHours: secondsToHours(nextConfig.buybackWindowSeconds),
      treasuryReserveSol: lamportsToSol(nextConfig.treasuryReserve),
      hydraPriorityTipSol: lamportsToSol(nextConfig.hydraPriorityTip),
    }
    const fingerprint = JSON.stringify(next)
    if (fingerprint === syncedConfigRef.current) return
    syncedConfigRef.current = fingerprint
    setConfigForm(next)
  }, [])

  // Sync the form from whichever config the UI shows (live overlay first,
  // cached snapshot as fallback) so it mirrors the freshest on-chain values.
  useEffect(() => {
    if (config) syncConfigForm(config)
  }, [config, syncConfigForm])

  // Serial number of the latest snapshot request. A response that lost the
  // race to a newer request (tenant switched mid-flight) must be dropped, or
  // it would clobber the selected tenant's snapshot and config form with
  // another tenant's data.
  const snapshotRequestRef = useRef(0)
  const refreshSnapshot = useCallback(async (force = false) => {
    const requestId = ++snapshotRequestRef.current
    const stale = () => snapshotRequestRef.current !== requestId
    setError(null)
    setLoading(true)
    try {
      if (force) {
        // Purge the shared server/CDN cache so every viewer — not just this
        // tab — gets fresh chain data on their next load.
        await fetch('/api/inventory/snapshot', { method: 'POST' }).catch(
          () => {},
        )
      }
      const request = inventorySnapshotRequest(
        configRef.config.toBase58(),
        force,
      )
      const response = await fetch(request.url, request.init)
      const payload = (await response.json().catch(() => ({}))) as
        | InventorySnapshotResponse
        | { error?: string }
      if (stale()) return
      if (!response.ok) {
        throw new Error('error' in payload ? payload.error : 'Inventory load failed.')
      }

      const nextSnapshot = deserializeSnapshot(payload as InventorySnapshotResponse)
      setSnapshot(nextSnapshot)
      if (force) {
        const configAddress = configRef.config.toBase58()
        setLiveConfigEntry((current) =>
          current?.config === configAddress ? null : current,
        )
      }
      // Re-read the account after every snapshot fetch. A forced snapshot
      // remains visible if this direct read fails.
      void refreshLiveConfig()
      const mints = nextSnapshot.buckets.flatMap((bucket) => bucket.mints)
      const missingMints = mints.filter(
        (mint) =>
          needsInventoryMetadataHydration(
            nextSnapshot.metadata[mint.toBase58()],
          ),
      )
      void fetchMintMetadataMap(connection, missingMints).then((metadata) => {
        setSnapshot((current) =>
          current === nextSnapshot
            ? {
                ...current,
                metadata: mergeRecoveredInventoryMetadata(
                  current.metadata,
                  metadata,
                ),
              }
            : current,
        )
      })
    } catch (err) {
      if (!stale()) setError(errorMessage(err))
    } finally {
      if (!stale()) setLoading(false)
    }
  }, [configRef, connection, refreshLiveConfig])

  // House-side detection: admin is read off the config, operators are
  // recognized by their on-chain OperatorRecord PDA. Gates the EV panel and
  // the wallet NFT scan below.
  const [isOperator, setIsOperator] = useState(false)
  useEffect(() => {
    if (!publicKey) {
      setIsOperator(false)
      return
    }
    let cancelled = false
    connection
      .getAccountInfo(operatorRecordPda(publicKey, configRef))
      .then((info) => {
        if (!cancelled) setIsOperator(!!info)
      })
      .catch(() => {
        if (!cancelled) setIsOperator(false)
      })
    return () => {
      cancelled = true
    }
  }, [connection, publicKey, configRef])

  const refreshWalletNfts = useCallback(async () => {
    const requestId = walletNftRequestRef.current + 1
    walletNftRequestRef.current = requestId
    const scope = `${connectedAddress}:${configRef.config.toBase58()}`
    if (walletNftScopeRef.current !== scope) {
      walletNftScopeRef.current = scope
      setSelectedWalletNftMints([])
      setSelectedWalletNftValues({})
      setDepositForm((current) => ({ ...current, mint: '', authorityAta: '' }))
    }
    // Only the house side sees the deposit browser, so spare every other
    // connected wallet the token-account sweep and per-NFT RPC classification.
    const isManager =
      !!configAdminAddress &&
      !!publicKey &&
      (configAdminAddress === connectedAddress || isOperator)
    if (!publicKey || !configAdminAddress || !isManager) {
      setWalletNfts([])
      setExpandedCollectionId(null)
      return
    }
    setLoadingNfts(true)
    try {
      const accounts = await connection.getParsedTokenAccountsByOwner(publicKey, {
        programId: TOKEN_PROGRAM_ID,
      })
      const candidates = accounts.value
        .map((account) => parseWalletNft(account))
        .filter((item): item is WalletNftCandidate => !!item)
      const classified = await classifyWalletNfts(connection, candidates)
      const classifiedMints = classified.map((nft) => nft.mint)
      const [baseMetadata, dasMetadata] = await Promise.all([
        fetchMintMetadataBaseMap(connection, classifiedMints),
        fetchDasMetadataMap(classifiedMints),
      ])
      const metadata = mergeMetadataMaps(baseMetadata, dasMetadata)
      const collectionMints = Array.from(
        new Set(
          Object.values(metadata)
            .map((item) => item?.collectionAddress)
            .filter((address): address is string => !!address),
        ),
        (address) => new PublicKey(address),
      )
      const [baseCollectionMetadata, dasCollectionMetadata] = await Promise.all([
        fetchMintMetadataBaseMap(connection, collectionMints),
        fetchDasMetadataMap(collectionMints),
      ])
      const collectionMetadata = mergeMetadataMaps(
        baseCollectionMetadata,
        dasCollectionMetadata,
      )

      if (walletNftRequestRef.current !== requestId) return
      setWalletNfts(
        attachWalletNftMetadata(classified, metadata, collectionMetadata),
      )
      const eligibleMints = new Set(
        classified
          .filter((nft) => nft.eligible)
          .map((nft) => nft.mint.toBase58()),
      )
      setSelectedWalletNftMints((current) =>
        current.filter((mint) => eligibleMints.has(mint)),
      )
      setSelectedWalletNftValues((current) =>
        Object.fromEntries(
          Object.entries(current).filter(([mint]) => eligibleMints.has(mint)),
        ),
      )

      let hydratedMetadata = metadata
      let hydratedCollectionMetadata = collectionMetadata
      const commitHydratedMetadata = () => {
        if (walletNftRequestRef.current !== requestId) return
        setWalletNfts(
          attachWalletNftMetadata(
            classified,
            hydratedMetadata,
            hydratedCollectionMetadata,
          ),
        )
      }
      void hydrateMetadataMap(metadata).then((hydrated) => {
        hydratedMetadata = mergeMetadataMaps(hydrated, metadata)
        commitHydratedMetadata()
      })
      void hydrateMetadataMap(collectionMetadata).then((hydrated) => {
        hydratedCollectionMetadata = mergeMetadataMaps(
          hydrated,
          collectionMetadata,
        )
        commitHydratedMetadata()
      })
    } catch (err) {
      if (walletNftRequestRef.current === requestId) setError(errorMessage(err))
    } finally {
      if (walletNftRequestRef.current === requestId) setLoadingNfts(false)
    }
  }, [
    configAdminAddress,
    configRef.config,
    connectedAddress,
    connection,
    isOperator,
    publicKey,
  ])

  useEffect(() => {
    refreshSnapshot()
  }, [refreshSnapshot])

  useEffect(() => {
    refreshWalletNfts()
  }, [refreshWalletNfts])

  useEffect(() => {
    if (!publicKey) return
    setWithdrawForm((current) => ({
      ...current,
      destination: current.destination || publicKey.toBase58(),
    }))
  }, [publicKey])

  const runInstructions = useCallback(
    async (
      label: string,
      build: (payer: PublicKey) => Promise<TransactionInstruction[]>,
      afterConfirm?: () => Promise<void>,
    ) => {
      if (!publicKey || !wallet.sendTransaction) {
        openConnectModal()
        return
      }
      setBusyAction(label)
      setError(null)
      try {
        const instructions = await build(publicKey)
        const latest = await connection.getLatestBlockhash('confirmed')
        const transaction = new Transaction({
          feePayer: publicKey,
          blockhash: latest.blockhash,
          lastValidBlockHeight: latest.lastValidBlockHeight,
        }).add(
          ComputeBudgetProgram.setComputeUnitLimit({
            units: NFT_GACHA_TX_COMPUTE_UNITS,
          }),
          ...instructions,
        )

        const simulation = await connection.simulateTransaction(transaction)
        if (simulation.value.err) {
          throw new Error(
            formatSimulationError(simulation.value.err, simulation.value.logs),
          )
        }

        const signature = await signAndSendWalletTransaction(
          wallet,
          connection,
          transaction,
        )
        toast({
          kind: 'info',
          message: `${label} submitted`,
          href: solscanTxUrl(signature, endpoint),
        })
        await confirmTransactionOrThrow(connection, transaction, {
          signature,
          ...latest,
        })
        toast({
          kind: 'success',
          message: `${label} confirmed`,
          href: solscanTxUrl(signature, endpoint),
        })
        await refreshSnapshot(true)
        await afterConfirm?.()
      } catch (err) {
        setError(isWalletCancel(err) ? 'Transaction was not signed.' : errorMessage(err))
      } finally {
        setBusyAction(null)
      }
    },
    [connection, endpoint, openConnectModal, publicKey, refreshSnapshot, toast, wallet],
  )

  // Operator-tier instructions carry an `OperatorRecord` only when the signer
  // is not the admin; the admin acts with `None`. If config hasn't loaded we
  // assume the admin path and let the program reject a genuine mismatch.
  const actingAsOperator = useCallback(
    (signer: PublicKey) => !!config && !config.admin.equals(signer),
    [config],
  )

  const onAddOperator = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    runInstructions('Add operator', async (admin) => {
      const operator = parsePublicKey(operatorForm.operator, 'Operator')
      const { instruction } = await buildAddOperatorInstruction(
        program,
        admin,
        operator,
        configRef,
      )
      return [instruction]
    })
  }

  const onRemoveOperator = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    runInstructions('Remove operator', async (admin) => {
      const operator = parsePublicKey(operatorForm.operator, 'Operator')
      const { instruction } = await buildRemoveOperatorInstruction(
        program,
        admin,
        operator,
        configRef,
      )
      return [instruction]
    })
  }

  const onAwardFreeSpins = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    runInstructions('Award free spins', async (signer) => {
      const user = parsePublicKey(freeSpinForm.user, 'User')
      const count = parseU64(freeSpinForm.count, 'Free spins')
      const { instruction } = await buildAwardFreeSpinsInstruction(
        program,
        signer,
        user,
        count,
        configRef,
        actingAsOperator(signer),
      )
      return [instruction]
    })
  }

  const freeSpinBatchParsed = useMemo(
    () => parseFreeSpinsCsv(freeSpinBatch),
    [freeSpinBatch],
  )

  // One transaction per chunk of MAX_FREE_SPIN_AWARDS_PER_TX awards, signed
  // sequentially — the wallet prompts once per chunk. Confirmed chunks leave
  // the textarea, so after a mid-batch failure "submit again" resumes exactly
  // where it stopped.
  const onAwardFreeSpinsBatch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!publicKey || !wallet.sendTransaction) {
      openConnectModal()
      return
    }
    const { awards, errors } = parseFreeSpinsCsv(freeSpinBatch)
    if (errors.length > 0 || awards.length === 0) return

    setBusyAction('Batch free spins')
    setError(null)
    try {
      const chunks = chunkFreeSpinAwards(awards)
      for (let index = 0; index < chunks.length; index++) {
        setFreeSpinBatchProgress(
          `Transaction ${index + 1} of ${chunks.length} — ${chunks[index].length} wallet${chunks[index].length === 1 ? '' : 's'}…`,
        )
        const instructions = await Promise.all(
          chunks[index].map(async (award) => {
            const { instruction } = await buildAwardFreeSpinsInstruction(
              program,
              publicKey,
              award.user,
              new BN(award.spins),
              configRef,
              actingAsOperator(publicKey),
            )
            return instruction
          }),
        )
        const latest = await connection.getLatestBlockhash('confirmed')
        const transaction = new Transaction({
          feePayer: publicKey,
          blockhash: latest.blockhash,
          lastValidBlockHeight: latest.lastValidBlockHeight,
        }).add(
          ComputeBudgetProgram.setComputeUnitLimit({
            units: NFT_GACHA_TX_COMPUTE_UNITS,
          }),
          ...instructions,
        )

        const simulation = await connection.simulateTransaction(transaction)
        if (simulation.value.err) {
          throw new Error(
            formatSimulationError(simulation.value.err, simulation.value.logs),
          )
        }

        const signature = await signAndSendWalletTransaction(
          wallet,
          connection,
          transaction,
        )
        await confirmTransactionOrThrow(connection, transaction, {
          signature,
          ...latest,
        })
        setFreeSpinBatch(freeSpinAwardsToCsv(chunks.slice(index + 1).flat()))
        toast({
          kind: 'success',
          message: `Free spins ${index + 1}/${chunks.length} confirmed`,
          href: solscanTxUrl(signature, endpoint),
        })
      }
      await refreshSnapshot(true)
    } catch (err) {
      setError(
        isWalletCancel(err)
          ? 'Transaction was not signed. Unsent rows are still in the box — submit again to continue.'
          : `${errorMessage(err)} Unsent rows are still in the box — submit again to continue.`,
      )
    } finally {
      setFreeSpinBatchProgress(null)
      setBusyAction(null)
    }
  }

  const onInitialize = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    runInstructions('Initialize', async (admin) => {
      const args = {
        vrfOracleQueue: DEFAULT_VRF_QUEUE,
        priceLamports: parseSolToLamports(initializeForm.priceSol, 'Pack price'),
        tierOdds: parseOdds(initializeForm.odds),
        buybackBps: parseU16(initializeForm.buybackBps, 'Buyback bps'),
        treasuryReserve: parseSolToLamports(
          initializeForm.treasuryReserveSol,
          'Treasury reserve',
        ),
        hydraPriorityTip: parseSolToLamports(
          initializeForm.hydraPriorityTipSol,
          'Hydra priority tip',
        ),
        name: initializeForm.name.trim(),
        buybackWindowSeconds: parseHoursToSeconds(
          initializeForm.buybackWindowHours,
          'Buyback window',
        ),
      }
      const { instruction, config: derivedConfig } =
        await buildInitializeConfigInstruction(
          program,
          admin,
          parseU64(initializeForm.nonce, 'Config nonce'),
          args,
        )
      if (!derivedConfig.equals(configRef.config)) {
        throw new Error(
          'Connected operator and nonce do not derive the configured tenant address.',
        )
      }
      return [instruction]
    })
  }

  const onUpdateConfig = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    runInstructions('Update config', async (admin) => {
      if (!config) throw new Error('Config has not loaded.')
      const priceLamports = parseSolToLamports(configForm.priceSol, 'Pack price')
      const tierOdds = parseOdds(configForm.odds)
      const treasuryReserve = parseSolToLamports(
        configForm.treasuryReserveSol,
        'Treasury reserve',
      )
      const hydraPriorityTip = parseSolToLamports(
        configForm.hydraPriorityTipSol,
        'Hydra priority tip',
      )
      const buybackBps = parseU16(configForm.buybackBps, 'Buyback bps')
      const updates: ConfigUpdate[] = []
      if (!priceLamports.eq(config.priceLamports)) {
        updates.push({ priceLamports: { value: priceLamports } })
      }
      if (tierOdds.some((value, index) => value !== config.tierOdds[index])) {
        updates.push({ tierOdds: { value: tierOdds } })
      }
      if (!treasuryReserve.eq(config.treasuryReserve)) {
        updates.push({ treasuryReserve: { value: treasuryReserve } })
      }
      if (!hydraPriorityTip.eq(config.hydraPriorityTip)) {
        updates.push({ hydraPriorityTip: { value: hydraPriorityTip } })
      }
      if (buybackBps !== config.buybackBps) {
        updates.push({ buybackBps: { value: buybackBps } })
      }
      const name = configForm.name.trim()
      if (name !== config.name) {
        updates.push({ name: { value: name } })
      }
      const buybackWindowSeconds = parseHoursToSeconds(
        configForm.buybackWindowHours,
        'Buyback window',
      )
      if (!buybackWindowSeconds.eq(config.buybackWindowSeconds)) {
        updates.push({ buybackWindowSeconds: { value: buybackWindowSeconds } })
      }
      if (updates.length === 0) {
        throw new Error('Change at least one config field before saving.')
      }
      const { instruction } = await buildUpdateConfigInstruction(
        program,
        admin,
        updates,
        configRef,
        actingAsOperator(admin),
      )
      return [instruction]
    })
  }

  const onSetBuyback = () => {
    runInstructions('Set buyback', async (admin) => {
      const { instruction } = await buildSetBuybackInstruction(
        program,
        admin,
        parseU16(configForm.buybackBps, 'Buyback bps'),
        configForm.buybackPaused,
        configRef,
        actingAsOperator(admin),
      )
      return [instruction]
    })
  }

  const onSetPaused = (paused: boolean) => {
    runInstructions(paused ? 'Pause gacha' : 'Resume gacha', async (admin) => {
      const { instruction } = await buildSetPausedInstruction(
        program,
        admin,
        paused,
        configRef,
        actingAsOperator(admin),
      )
      return [instruction]
    })
  }

  const onInitBucket = (tier: TierId) => {
    runInstructions(`Init ${TIER_META[tier].label} bucket`, async (admin) => {
      const { instruction } = await buildInitBucketInstruction(program, admin, tier, configRef)
      return [instruction]
    })
  }

  const onGrowBucket = (tier: TierId) => {
    runInstructions(`Grow ${TIER_META[tier].label} bucket`, async (admin) => {
      const { instruction } = await buildGrowBucketInstruction(
        program,
        admin,
        tier,
        configRef,
      )
      return [instruction]
    })
  }

  const onAutoFillDeposit = async () => {
    const mint = depositForm.mint.trim()
    if (!mint) {
      setDepositEnrichmentError('Enter a mint before auto-fill.')
      return
    }

    setEnrichingDeposit(true)
    setDepositEnrichment(null)
    setDepositEnrichmentError(null)
    try {
      const response = await fetch(
        `/api/inventory/nft-enrich?mint=${encodeURIComponent(mint)}`,
        { cache: 'no-store' },
      )
      const payload = (await response.json().catch(() => ({}))) as
        | NftDepositEnrichmentResponse
        | { error?: string }

      if (!response.ok) {
        throw new Error('error' in payload ? payload.error : 'NFT auto-fill failed.')
      }

      const enrichment = payload as NftDepositEnrichmentResponse
      const selectedMint =
        selectedWalletNftMints.length === 1 ? selectedWalletNftMints[0] : null
      setDepositForm((current) => ({
        ...current,
        mint,
        referencePriceSol:
          enrichment.referencePriceSol ?? current.referencePriceSol,
        rarityRank:
          typeof enrichment.rarityRank === 'number'
            ? String(enrichment.rarityRank)
            : current.rarityRank,
        tier: enrichment.tier !== null ? String(enrichment.tier) : current.tier,
      }))
      if (selectedMint) {
        setSelectedWalletNftValues((current) => {
          const existing = current[selectedMint] ?? {
            referencePriceSol: depositForm.referencePriceSol,
            rarityRank: depositForm.rarityRank,
          }
          return {
            ...current,
            [selectedMint]: {
              referencePriceSol:
                enrichment.referencePriceSol ?? existing.referencePriceSol,
              rarityRank:
                typeof enrichment.rarityRank === 'number'
                  ? String(enrichment.rarityRank)
                  : existing.rarityRank,
            },
          }
        })
      }
      setDepositEnrichment({
        message: buildEnrichmentNote(enrichment),
        rarityUrl: enrichment.rarityUrl,
      })
    } catch (err) {
      setDepositEnrichmentError(errorMessage(err))
    } finally {
      setEnrichingDeposit(false)
    }
  }

  const onDeposit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (
      !publicKey ||
      (!wallet.signAllTransactions &&
        !wallet.signTransaction &&
        !wallet.sendTransaction)
    ) {
      openConnectModal()
      return
    }

    const selectedNfts = selectedWalletNftMints.map((mint) =>
      walletNfts.find((nft) => nft.mint.toBase58() === mint),
    )
    if (selectedNfts.some((nft) => !nft?.eligible || !nft.kind)) {
      setError(
        'One or more selected NFTs are no longer available. Refresh and try again.',
      )
      return
    }

    const label = selectedNfts.length > 1 ? 'Deposit NFTs' : 'Deposit NFT'
    setBusyAction(label)
    setError(null)
    try {
      const tier = Number(depositForm.tier) as TierId
      const deposits = selectedNfts.length
        ? selectedNfts.map((nft, index) => {
            const mint = nft!.mint.toBase58()
            const values = selectedWalletNftValues[mint]
            if (!values) {
              throw new Error(`NFT ${index + 1} is missing its deposit details.`)
            }
            return {
              mint: nft!.mint,
              authorityAta: nft!.tokenAccount,
              nftKind: nft!.kind!,
              referencePrice: parseSolToLamports(
                values.referencePriceSol,
                `Reference price for NFT ${index + 1}`,
              ),
              rarityRank: parseU32(
                values.rarityRank,
                `Rarity rank for NFT ${index + 1}`,
              ),
            }
          })
        : await (async () => {
            const mint = parsePublicKey(depositForm.mint, 'Mint')
            const nftKind = await assertSupportedNftMint(connection, mint)
            const authorityAta = depositForm.authorityAta
              ? parsePublicKey(depositForm.authorityAta, 'Depositor token account')
              : associatedTokenAddress(publicKey, mint)
            return [
              {
                mint,
                authorityAta,
                nftKind,
                referencePrice: parseSolToLamports(
                  depositForm.referencePriceSol,
                  'Reference price',
                ),
                rarityRank: parseU32(depositForm.rarityRank, 'Rarity rank'),
              },
            ]
          })()

      if (deposits.length > MAX_DEPOSIT_TRANSACTION_BATCH_SIZE) {
        throw new Error(
          `Select at most ${MAX_DEPOSIT_TRANSACTION_BATCH_SIZE} NFTs per deposit batch.`,
        )
      }

      const latest = await connection.getLatestBlockhash('confirmed')
      const transactions: Transaction[] = []
      for (let index = 0; index < deposits.length; index += 1) {
        const deposit = deposits[index]
        const { instruction } = await buildDepositPrizeInstruction(
          program,
          publicKey,
          deposit.mint,
          tier,
          deposit.referencePrice,
          deposit.rarityRank,
          deposit.authorityAta,
          deposit.nftKind,
          configRef,
          actingAsOperator(publicKey),
        )
        const transaction = new Transaction({
          feePayer: publicKey,
          blockhash: latest.blockhash,
          lastValidBlockHeight: latest.lastValidBlockHeight,
        }).add(
          ComputeBudgetProgram.setComputeUnitLimit({
            units: NFT_GACHA_TX_COMPUTE_UNITS,
          }),
          instruction,
        )
        const simulation = await connection.simulateTransaction(transaction)
        if (simulation.value.err) {
          throw new Error(
            `NFT ${index + 1} of ${deposits.length}: ${formatSimulationError(
              simulation.value.err,
              simulation.value.logs,
            )}`,
          )
        }
        transactions.push(transaction)
      }

      const signatures = await signAndSendWalletTransactionBatch(
        wallet,
        connection,
        transactions,
        latest,
      )
      const count = signatures.length
      toast({
        kind: 'success',
        message: `${count} NFT${count === 1 ? '' : 's'} deposited into ${TIER_META[tier].label}`,
        href: solscanTxUrl(signatures[count - 1], endpoint),
      })
      setSelectedWalletNftMints([])
      setSelectedWalletNftValues({})
      setDepositForm((current) => ({ ...current, mint: '', authorityAta: '' }))
      await refreshSnapshot(true)
      await refreshWalletNfts()
    } catch (err) {
      setError(isWalletCancel(err) ? 'Transaction was not signed.' : errorMessage(err))
      await refreshSnapshot(true).catch(() => {})
      await refreshWalletNfts().catch(() => {})
    } finally {
      setBusyAction(null)
    }
  }

  const onUpdatePrizePrice = (mint: PublicKey, priceSol: string) => {
    runInstructions(
      'Update reference price',
      async (signer) => {
        const { instruction } = await buildUpdatePrizePriceInstruction(
          program,
          signer,
          mint,
          parseSolToLamports(priceSol, 'Reference price'),
          configRef,
          actingAsOperator(signer),
        )
        return [instruction]
      },
      async () => setPriceEdit(null),
    )
  }

  // One transaction per chunk of MAX_PRICE_UPDATES_PER_TX selected mints —
  // one shared price in SOL mode, per-mint adjusted prices in percent mode —
  // signed sequentially: the wallet prompts once per chunk. Confirmed chunks
  // leave the selection, so after a mid-batch failure submitting again
  // resumes exactly where it stopped, and a percentage is never applied
  // twice to the same NFT.
  const onUpdatePrizePricesBatch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!publicKey || !wallet.sendTransaction) {
      openConnectModal()
      return
    }
    if (priceBatchSelection.size === 0) return

    setBusyAction('Batch price update')
    setError(null)
    try {
      // In percent mode each NFT's new price derives from its current
      // on-chain reference price. The cached snapshot can lag the chain (the
      // snapshot API serves minutes-old data), and a percentage applied to a
      // stale base would be written back as a stale-derived absolute price —
      // so the base prices come from a fresh fetch of the selected records.
      // A mint whose record no longer exists drops out of the batch.
      const prices = new Map<string, BN>()
      if (priceBatchMode === 'percent') {
        const bps = parsePercentToBps(priceBatchValue)
        const keys = [...priceBatchSelection]
        const records = await fetchPrizeRecords(
          keys.map((key) => new PublicKey(key)),
          program,
          configRef,
        )
        keys.forEach((key, index) => {
          const record = records[index]
          if (record) {
            prices.set(key, adjustLamportsByBps(record.referencePrice, bps))
          }
        })
      } else {
        const referencePrice = parseSolToLamports(priceBatchValue, 'Reference price')
        for (const key of priceBatchSelection) prices.set(key, referencePrice)
      }
      const chunks = chunkPriceUpdateMints([...prices.keys()])
      for (let index = 0; index < chunks.length; index++) {
        const chunk = chunks[index]
        setPriceBatchProgress(
          `Transaction ${index + 1} of ${chunks.length} — ${chunk.length} NFT${chunk.length === 1 ? '' : 's'}…`,
        )
        const instructions = await Promise.all(
          chunk.map(async (key) => {
            const { instruction } = await buildUpdatePrizePriceInstruction(
              program,
              publicKey,
              new PublicKey(key),
              prices.get(key) as BN,
              configRef,
              actingAsOperator(publicKey),
            )
            return instruction
          }),
        )
        const latest = await connection.getLatestBlockhash('confirmed')
        const transaction = new Transaction({
          feePayer: publicKey,
          blockhash: latest.blockhash,
          lastValidBlockHeight: latest.lastValidBlockHeight,
        }).add(
          ComputeBudgetProgram.setComputeUnitLimit({
            units: NFT_GACHA_TX_COMPUTE_UNITS,
          }),
          ...instructions,
        )

        const simulation = await connection.simulateTransaction(transaction)
        if (simulation.value.err) {
          throw new Error(
            formatSimulationError(simulation.value.err, simulation.value.logs),
          )
        }

        const signature = await signAndSendWalletTransaction(
          wallet,
          connection,
          transaction,
        )
        await confirmTransactionOrThrow(connection, transaction, {
          signature,
          ...latest,
        })
        setPriceBatchSelection((current) => {
          const next = new Set(current)
          chunk.forEach((key) => next.delete(key))
          return next
        })
        toast({
          kind: 'success',
          message: `Prices ${index + 1}/${chunks.length} confirmed`,
          href: solscanTxUrl(signature, endpoint),
        })
      }
      await refreshSnapshot(true)
    } catch (err) {
      setError(
        isWalletCancel(err)
          ? 'Transaction was not signed. Unsent NFTs are still selected — submit again to continue.'
          : `${errorMessage(err)} Unsent NFTs are still selected — submit again to continue.`,
      )
    } finally {
      setPriceBatchProgress(null)
      setBusyAction(null)
    }
  }

  const onMovePrizeTier = (mint: PublicKey, fromTier: TierId, newTier: TierId) => {
    runInstructions(
      'Move tier',
      async (signer) => {
        const bucketIndex = await fetchBucketIndex(mint, fromTier, program, configRef)
        const { instruction } = await buildMovePrizeInstruction(
          program,
          signer,
          mint,
          fromTier,
          newTier,
          configRef,
          actingAsOperator(signer),
          bucketIndex,
        )
        return [instruction]
      },
      async () => setTierEdit(null),
    )
  }

  const onRemoveFromBucket = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    runInstructions(
      'Remove NFT from bucket',
      async (signer) => {
        const mint = parsePublicKey(removeForm.mint, 'Mint')
        const prize = await fetchPrizeRecord(mint, program, configRef)
        if (!prize.inPool) {
          throw new Error('Mint is not currently in a bucket.')
        }
        const nftKind = await fetchNftTransferKind(connection, mint)
        const bucketIndex = await fetchBucketIndex(mint, prize.tier, program, configRef)
        const { instruction } = await buildWithdrawPrizeInstruction(
          program,
          signer,
          mint,
          prize.tier,
          undefined,
          nftKind,
          configRef,
          actingAsOperator(signer),
          bucketIndex,
        )
        return [instruction]
      },
      refreshWalletNfts,
    )
  }

  const onWithdrawTreasury = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    runInstructions('Withdraw treasury', async (signer) => {
      const { instruction } = await buildOperatorWithdrawTreasuryInstruction(
        program,
        signer,
        parsePublicKey(withdrawForm.destination, 'Destination'),
        parseSolToLamports(withdrawForm.amountSol, 'Withdraw amount'),
        configRef,
        actingAsOperator(signer),
      )
      return [instruction]
    })
  }

  const onTopUpTreasury = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    runInstructions('Top up treasury', async (payer) => {
      const lamports = parseSolToLamports(topUpForm.amountSol, 'Top-up amount')
      if (lamports.lte(new BN(0))) {
        throw new Error('Top-up amount must be greater than 0')
      }
      if (lamports.gt(new BN(Number.MAX_SAFE_INTEGER))) {
        throw new Error('Top-up amount is too large for a wallet transfer')
      }
      return [
        SystemProgram.transfer({
          fromPubkey: payer,
          toPubkey: treasuryPda(configRef),
          lamports: lamports.toNumber(),
        }),
      ]
    })
  }

  const selectWalletNft = (nft: WalletNft) => {
    if (!nft.eligible) return
    const mint = nft.mint.toBase58()
    const selected = selectedWalletNftMints.includes(mint)
    if (
      !selected &&
      selectedWalletNftMints.length >= MAX_DEPOSIT_TRANSACTION_BATCH_SIZE
    ) {
      setError(
        `A deposit batch can contain at most ${MAX_DEPOSIT_TRANSACTION_BATCH_SIZE} NFTs.`,
      )
      return
    }

    const next = selected
      ? selectedWalletNftMints.filter((candidate) => candidate !== mint)
      : [...selectedWalletNftMints, mint]
    const single =
      next.length === 1
        ? walletNfts.find((candidate) => candidate.mint.toBase58() === next[0])
        : null
    setSelectedWalletNftMints(next)
    setSelectedWalletNftValues((current) => {
      if (selected) {
        const nextValues = { ...current }
        delete nextValues[mint]
        return nextValues
      }
      return {
        ...current,
        [mint]: current[mint] ?? {
          referencePriceSol: depositForm.referencePriceSol,
          rarityRank: depositForm.rarityRank,
        },
      }
    })
    setError(null)
    setDepositEnrichment(null)
    setDepositEnrichmentError(null)
    setDepositForm((current) => ({
      ...current,
      mint: single?.mint.toBase58() ?? '',
      authorityAta: single?.tokenAccount.toBase58() ?? '',
    }))
  }

  const clearWalletNftSelection = () => {
    setSelectedWalletNftMints([])
    setSelectedWalletNftValues({})
    setDepositEnrichment(null)
    setDepositEnrichmentError(null)
    setDepositForm((current) => ({ ...current, mint: '', authorityAta: '' }))
  }

  const eligibleWalletNftCount = useMemo(
    () => walletNfts.filter((nft) => nft.eligible).length,
    [walletNfts],
  )
  const ineligibleWalletNftCount = walletNfts.length - eligibleWalletNftCount
  const selectedWalletNfts = useMemo(
    () =>
      selectedWalletNftMints
        .map((mint) => walletNfts.find((nft) => nft.mint.toBase58() === mint))
        .filter((nft): nft is WalletNft => !!nft?.eligible),
    [selectedWalletNftMints, walletNfts],
  )
  const walletNftCollections = useMemo<WalletNftCollectionGroup[]>(() => {
    const groups = new Map<string, WalletNftCollectionGroup>()
    for (const nft of walletNfts) {
      const existing = groups.get(nft.collection.id)
      if (existing) {
        existing.nfts.push(nft)
        if (nft.eligible) existing.eligibleCount += 1
        else existing.ineligibleCount += 1
        continue
      }
      groups.set(nft.collection.id, {
        ...nft.collection,
        nfts: [nft],
        eligibleCount: nft.eligible ? 1 : 0,
        ineligibleCount: nft.eligible ? 0 : 1,
      })
    }

    return Array.from(groups.values())
      .map((group) => ({
        ...group,
        nfts: group.nfts.sort((left, right) => {
          if (left.eligible !== right.eligible) return left.eligible ? -1 : 1
          return (left.metadata?.name ?? left.mint.toBase58()).localeCompare(
            right.metadata?.name ?? right.mint.toBase58(),
          )
        }),
      }))
      .sort((left, right) => left.name.localeCompare(right.name))
  }, [walletNfts])
  const visibleWalletNftCollections = useMemo(() => {
    const query = collectionSearch.trim().toLocaleLowerCase()
    if (!query) return walletNftCollections
    return walletNftCollections.filter(
      (group) =>
        group.name.toLocaleLowerCase().includes(query) ||
        group.address?.toLocaleLowerCase().includes(query),
    )
  }, [collectionSearch, walletNftCollections])

  const totalBucketNfts =
    snapshot?.buckets.reduce((sum, bucket) => sum + bucket.mints.length, 0) ?? 0
  const revenueLamports = config
    ? config.grossRevenueLamports
    : new BN(0)
  const isAdmin = !!config && !!publicKey && config.admin.equals(publicKey)

  // Mirrors settlement: a uniform roll picks a tier by `tier_odds`, an empty
  // tier cascades down toward common, and the prize is drawn uniformly from
  // the resolved bucket — so EV is effective-odds times the bucket's mean
  // reference price. Lamports as floats: fine at display precision.
  const packEv = useMemo(() => {
    if (!config || !snapshot) return null
    const stats = TIER_META.map((tier) => {
      const mints =
        snapshot.buckets.find((bucket) => bucket.tier === tier.id)?.mints ?? []
      let sum = 0
      let min = Infinity
      let max = 0
      let missing = 0
      const values: number[] = []
      for (const mint of mints) {
        const record = snapshot.records[mint.toBase58()]
        if (!record) {
          missing += 1
          continue
        }
        const value = Number(record.referencePrice.toString())
        values.push(value)
        sum += value
        min = Math.min(min, value)
        max = Math.max(max, value)
      }
      const priced = mints.length - missing
      return {
        count: mints.length,
        missing,
        avg: priced > 0 ? sum / priced : 0,
        min: priced > 0 ? min : 0,
        max,
        values,
      }
    })

    const lens = stats.map((s) => s.count)
    const effectiveOdds = [0, 0, 0, 0]
    let refundOddsBps = 0
    for (const rolled of TIER_META) {
      const odds = config.tierOdds[rolled.id] ?? 0
      let resolved = -1
      for (let t = rolled.id; t >= 0; t -= 1) {
        if (lens[t] > 0) {
          resolved = t
          break
        }
      }
      if (resolved >= 0) effectiveOdds[resolved] += odds
      else refundOddsBps += odds
    }

    const rows = TIER_META.map((tier) => ({
      ...tier,
      oddsBps: config.tierOdds[tier.id] ?? 0,
      effectiveOddsBps: effectiveOdds[tier.id],
      count: stats[tier.id].count,
      missing: stats[tier.id].missing,
      avgLamports: stats[tier.id].avg,
      minLamports: stats[tier.id].min,
      maxLamports: stats[tier.id].max,
      contributionLamports:
        (effectiveOdds[tier.id] / 10_000) * stats[tier.id].avg,
    }))
    const evLamports = rows.reduce((sum, row) => sum + row.contributionLamports, 0)
    const priceLamports = Number(config.priceLamports.toString())
    const buybackEvLamports = (evLamports * config.buybackBps) / 10_000
    // Draws are uniform within a bucket, so each priced item carries
    // effectiveOdds / count; unpriced items occupy a slot but can't win.
    const buybackWinOdds = TIER_META.reduce((acc, tier) => {
      const stat = stats[tier.id]
      if (stat.count === 0) return acc
      const perItemOdds = effectiveOdds[tier.id] / 10_000 / stat.count
      const winners = stat.values.filter(
        (value) => (value * config.buybackBps) / 10_000 > priceLamports,
      ).length
      return acc + perItemOdds * winners
    }, 0)
    return {
      rows,
      evLamports,
      rtp: priceLamports > 0 ? evLamports / priceLamports : 0,
      buybackEvLamports,
      buybackWinOdds,
      immediateBuybackCashMargin:
        priceLamports > 0 ? 1 - buybackEvLamports / priceLamports : 0,
      refundOddsBps,
      cascadeActive: rows.some((row) => row.effectiveOddsBps !== row.oddsBps),
      missingTotal: rows.reduce((sum, row) => sum + row.missing, 0),
      totalPrizes: lens.reduce((sum, len) => sum + len, 0),
      commonEmpty: lens[0] === 0,
    }
  }, [config, snapshot])
  const canViewPackEv = isAdmin || isOperator
  const canEditReferencePrices = canEditReferencePrice(isAdmin, isOperator)
  const canMoveTiers = canMovePrizeTier(isAdmin, isOperator)
  // Management cards are for the house side. Before a config exists there is
  // no admin to check against, so any connected wallet may initialize.
  const canManage = isAdmin || isOperator || !config
  const canInitialize = !!publicKey && !config
  const walletActionDisabled = needsWallet || !!busyAction
  const configuredActionDisabled = !config || walletActionDisabled
  // A stale absolute price must not survive a mode switch as a phantom
  // percentage (or vice versa), so switching modes clears the input.
  const selectPriceBatchMode = useCallback(
    (mode: 'sol' | 'percent') => {
      if (mode === priceBatchMode) return
      setPriceBatchMode(mode)
      setPriceBatchValue('')
    },
    [priceBatchMode],
  )
  // Live aggregate effect of the percentage over the selection, shown before
  // signing. An estimate from the cached snapshot — submitting re-fetches the
  // records and adjusts the live on-chain prices. Null while the input
  // doesn't parse yet.
  const priceBatchPreview = useMemo(() => {
    if (priceBatchMode !== 'percent' || !snapshot) return null
    let bps: number
    try {
      bps = parsePercentToBps(priceBatchValue)
    } catch {
      return null
    }
    let before = new BN(0)
    let after = new BN(0)
    let counted = 0
    let zeroPriced = 0
    for (const key of priceBatchSelection) {
      const record = snapshot.records[key]
      if (!record) continue
      counted += 1
      if (record.referencePrice.isZero()) zeroPriced += 1
      before = before.add(record.referencePrice)
      after = after.add(adjustLamportsByBps(record.referencePrice, bps))
    }
    return counted > 0 ? { before, after, counted, zeroPriced } : null
  }, [priceBatchMode, priceBatchSelection, priceBatchValue, snapshot])
  const depositControlsDisabled = configuredActionDisabled
  const depositBatchSize =
    selectedWalletNfts.length || (depositForm.mint.trim() ? 1 : 0)
  const depositBusy = busyAction === 'Deposit NFT' || busyAction === 'Deposit NFTs'
  const autoFillDisabled =
    depositControlsDisabled ||
    depositBatchSize !== 1 ||
    !depositForm.mint.trim() ||
    enrichingDeposit
  const depositSubmitDisabled = depositControlsDisabled || depositBatchSize === 0
  const removeControlsDisabled = configuredActionDisabled
  const removeSubmitDisabled = removeControlsDisabled || !removeForm.mint.trim()
  const topUpDisabled = configuredActionDisabled
  const packEvSection = canViewPackEv && packEv && config && (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SectionHeader
          icon={<TrendingUp className="size-5" aria-hidden="true" />}
          title="Pack EV"
          detail="Expected value per rip from live tier odds, bucket inventory, and reference prices."
        />
        <StatusPill>{isAdmin ? 'Admin' : 'Operator'}</StatusPill>
      </div>
      {packEv.totalPrizes === 0 ? (
        <div className="mt-4 rounded-md border border-border bg-muted p-4 text-sm text-muted-foreground">
          No prizes in the pool yet, so EV is 0. Deposit NFTs into the tier
          buckets to see the pack economics.
        </div>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3">
            <InventoryStat label="EV / rip">
              {formatSolBalance(packEv.evLamports)} SOL
            </InventoryStat>
            <InventoryStat label="Pack price">
              {lamportsToSol(config.priceLamports)} SOL
            </InventoryStat>
            <InventoryStat
              label="RTP"
              className={
                packEv.immediateBuybackCashMargin < 0
                  ? 'text-destructive'
                  : packEv.rtp > 1
                    ? 'text-accent'
                    : 'text-buy'
              }
            >
              {(packEv.rtp * 100).toFixed(1)}%
            </InventoryStat>
            <InventoryStat
              label="House margin"
              className={
                packEv.immediateBuybackCashMargin < 0
                  ? 'text-destructive'
                  : packEv.rtp > 1
                    ? 'text-accent'
                    : 'text-buy'
              }
            >
              {((1 - packEv.rtp) * 100).toFixed(1)}%
            </InventoryStat>
            <InventoryStat label="Instant buyback EV">
              {formatSolBalance(packEv.buybackEvLamports)} SOL
            </InventoryStat>
            <InventoryStat
              label="Immediate-buyback cash margin"
              className={
                packEv.immediateBuybackCashMargin < 0
                  ? 'text-destructive'
                  : 'text-buy'
              }
            >
              {(packEv.immediateBuybackCashMargin * 100).toFixed(1)}%
            </InventoryStat>
            <InventoryStat label="Buyback win chance">
              {(packEv.buybackWinOdds * 100).toFixed(1)}%
            </InventoryStat>
          </div>
          <div className="mt-4 overflow-auto rounded-md border border-border">
            <table className="w-full text-left text-sm sm:min-w-[560px]">
              <thead className="bg-card text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-bold">Tier</th>
                  <th className="px-3 py-2 text-right font-bold">Odds</th>
                  <th className="px-3 py-2 text-right font-bold">Effective</th>
                  <th className="px-3 py-2 text-right font-bold">Prizes</th>
                  <th className="px-3 py-2 text-right font-bold">Avg ref</th>
                  <th className="px-3 py-2 text-right font-bold">Ref range</th>
                  <th className="px-3 py-2 text-right font-bold">EV share</th>
                </tr>
              </thead>
              <tbody>
                {packEv.rows.map((row) => (
                  <tr key={row.id} className="border-t border-border">
                    <td className="px-3 py-2 font-bold text-foreground">
                      {row.label}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {bpsToPercent(row.oddsBps)}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-mono ${
                        row.effectiveOddsBps !== row.oddsBps ? 'text-accent' : ''
                      }`}
                    >
                      {bpsToPercent(row.effectiveOddsBps)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {fmtNum(row.count)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {row.count > 0 ? formatSolBalance(row.avgLamports) : '-'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-xs text-muted-foreground">
                      {row.count > 0
                        ? `${formatSolBalance(row.minLamports)} – ${formatSolBalance(row.maxLamports)}`
                        : '-'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {formatSolBalance(row.contributionLamports)} SOL
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 space-y-1.5 text-xs text-muted-foreground">
            {packEv.commonEmpty && (
              <p className="font-bold text-destructive">
                The common bucket is empty, so ripping is currently blocked
                on-chain — the numbers above are hypothetical until it is
                restocked.
              </p>
            )}
            {packEv.cascadeActive && !packEv.commonEmpty && (
              <p className="text-accent">
                Empty tiers cascade rolls down toward common: effective odds
                differ from configured odds until every bucket is stocked.
              </p>
            )}
            {packEv.missingTotal > 0 && (
              <p className="text-destructive">
                {fmtNum(packEv.missingTotal)}{' '}
                {packEv.missingTotal === 1 ? 'prize is' : 'prizes are'} missing
                a reference price and count as 0 in the EV.
              </p>
            )}
            <p>
              RTP is the expected reference value returned per pack. Instant
              buyback EV applies the {bpsToPercent(config.buybackBps)} buyback
              rate to the EV — the house nets at least pack price minus that
              per rip when players sell straight back. Buyback win chance is
              the share of rips whose instant buyback pays out more than the
              pack price. RTP above 100% is by design in the buyback model —
              RTP and house margin only turn red when the buyback haircut no
              longer covers the excess and the cash margin goes negative.
            </p>
          </div>
        </>
      )}
    </section>
  )

  // Tier-move control shared by the desktop State column and the mobile
  // layout (where that column is hidden): a ⇄ trigger that swaps into a
  // destination-tier select with confirm/cancel. Callers gate rendering on
  // `canMoveTiers` and the prize being in the pool.
  const renderTierMoveControl = (
    mint: PublicKey,
    metadata: NftMetadata | null,
    fromTier: TierId,
  ) => {
    const key = mint.toBase58()
    if (tierEdit?.mint !== key) {
      return (
        <button
          type="button"
          onClick={() =>
            setTierEdit({
              mint: key,
              value: String(TIER_META.find((item) => item.id !== fromTier)!.id),
            })
          }
          disabled={walletActionDisabled}
          aria-label={`Move ${metadata?.name ?? key} to another tier`}
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <ArrowRightLeft className="size-3.5" />
        </button>
      )
    }
    return (
      <span className="flex flex-wrap items-center gap-1">
        <select
          value={tierEdit.value}
          onChange={(event) => setTierEdit({ mint: key, value: event.target.value })}
          disabled={!!busyAction}
          aria-label={`New tier for ${metadata?.name ?? key}`}
          className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {TIER_META.filter((item) => item.id !== fromTier).map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => onMovePrizeTier(mint, fromTier, Number(tierEdit.value) as TierId)}
          disabled={!!busyAction}
          aria-busy={busyAction === 'Move tier'}
          aria-label={`Move ${metadata?.name ?? key} to the selected tier`}
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-buy transition hover:bg-buy/10 focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busyAction === 'Move tier' ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <CheckCircle2 className="size-4" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setTierEdit(null)}
          disabled={!!busyAction}
          aria-label="Cancel tier move"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <X className="size-4" />
        </button>
      </span>
    )
  }

  const bucketInventorySection = (
    <section className="rounded-lg border border-border bg-card p-4">
      <SectionHeader
        icon={<Boxes className="size-5" aria-hidden="true" />}
        title="Bucket Inventory"
        detail="Current on-chain bucket contents by tier."
      />
      {canEditReferencePrices && priceBatchSelection.size > 0 && (
        <form
          onSubmit={onUpdatePrizePricesBatch}
          className="mt-4 flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted p-3"
        >
          <p className="text-sm font-bold text-foreground">
            {fmtNum(priceBatchSelection.size)} selected
          </p>
          <div
            role="group"
            aria-label="Batch price mode"
            className="flex h-10 items-center gap-0.5 rounded-md border border-input bg-background p-1 shadow-sm"
          >
            {(
              [
                { mode: 'sol', label: 'SOL' },
                { mode: 'percent', label: '%' },
              ] as const
            ).map(({ mode, label }) => (
              <button
                key={mode}
                type="button"
                onClick={() => selectPriceBatchMode(mode)}
                disabled={!!busyAction}
                aria-pressed={priceBatchMode === mode}
                className={[
                  'h-full min-w-11 rounded px-2.5 text-xs font-bold uppercase transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60',
                  priceBatchMode === mode
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                ].join(' ')}
              >
                {label}
              </button>
            ))}
          </div>
          <label htmlFor="price-batch-value" className="sr-only">
            {priceBatchMode === 'percent'
              ? 'Percentage change for the selected NFT reference prices'
              : 'New reference price in SOL for the selected NFTs'}
          </label>
          <input
            id="price-batch-value"
            value={priceBatchValue}
            onChange={(event) => setPriceBatchValue(event.target.value)}
            inputMode={priceBatchMode === 'percent' ? 'text' : 'decimal'}
            placeholder={priceBatchMode === 'percent' ? '+10' : '0.05'}
            disabled={!!busyAction}
            className="h-10 w-28 rounded-md border border-input bg-background px-2 font-mono text-sm text-foreground shadow-sm transition placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
          />
          <span className="text-xs text-muted-foreground">
            {priceBatchMode === 'percent' ? '%' : 'SOL'}
          </span>
          <button
            type="submit"
            disabled={walletActionDisabled || !priceBatchValue.trim()}
            aria-busy={busyAction === 'Batch price update'}
            className={BUTTON_PRIMARY}
          >
            {busyAction === 'Batch price update' ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Pencil className="size-4" />
            )}
            {priceBatchMode === 'percent' ? 'Apply change' : 'Set price'}
          </button>
          <button
            type="button"
            onClick={() => setPriceBatchSelection(new Set())}
            disabled={!!busyAction}
            className={BUTTON_SECONDARY}
          >
            Clear
          </button>
          {priceBatchPreview && (
            <p className="w-full text-xs text-muted-foreground">
              ≈ {lamportsToSol(priceBatchPreview.before)} →{' '}
              {lamportsToSol(priceBatchPreview.after)} SOL across{' '}
              {fmtNum(priceBatchPreview.counted)} NFT
              {priceBatchPreview.counted === 1 ? '' : 's'}
              {priceBatchPreview.zeroPriced > 0 &&
                ` · ${fmtNum(priceBatchPreview.zeroPriced)} unchanged (price is 0)`}
            </p>
          )}
          {priceBatchProgress && (
            <p className="w-full text-xs text-muted-foreground" role="status">
              {priceBatchProgress}
            </p>
          )}
        </form>
      )}
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        {snapshot?.buckets.map((bucket) => {
          const tier = TIER_META[bucket.tier]
          const selectableKeys =
            bucket.exists && bucket.valid
              ? bucket.mints
                  .map((mint) => mint.toBase58())
                  .filter((key) => snapshot.records[key])
              : []
          const allSelected =
            selectableKeys.length > 0 &&
            selectableKeys.every((key) => priceBatchSelection.has(key))
          return (
            <div key={bucket.tier} className="space-y-3">
              <div className="flex items-center justify-between gap-3 border-b border-border pb-2">
                <div>
                  <p className="text-sm font-bold text-foreground">{tier.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {bucket.exists
                      ? `${fmtNum(bucket.mints.length)} mints decoded`
                      : 'Bucket not initialized'}
                  </p>
                </div>
                <span className="font-mono text-xs text-muted-foreground">
                  cap {fmtNum(bucket.cap)}
                </span>
              </div>
              {!bucket.exists ? (
                <div className="rounded-md border border-border bg-muted p-4 text-sm text-muted-foreground">
                  Initialize this bucket to start depositing {tier.label.toLowerCase()}{' '}
                  NFTs.
                </div>
              ) : !bucket.valid ? (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
                  {bucket.error ?? 'Invalid bucket data.'}
                </div>
              ) : bucket.mints.length === 0 ? (
                <div className="rounded-md border border-border bg-muted p-4 text-sm text-muted-foreground">
                  No NFTs deposited in this tier yet.
                </div>
              ) : (
                <div className="max-h-96 overflow-auto rounded-md border border-border">
                  <table className="w-full table-fixed text-left text-sm sm:min-w-[560px] sm:table-auto">
                    <thead className="sticky top-0 bg-card text-xs uppercase text-muted-foreground">
                      <tr>
                        {canEditReferencePrices && (
                          <th className="w-9 px-2 py-2 sm:w-10 sm:px-3">
                            <input
                              type="checkbox"
                              checked={allSelected}
                              onChange={() =>
                                setPriceBatchSelection((current) => {
                                  const next = new Set(current)
                                  selectableKeys.forEach((key) =>
                                    allSelected ? next.delete(key) : next.add(key),
                                  )
                                  return next
                                })
                              }
                              disabled={
                                walletActionDisabled || selectableKeys.length === 0
                              }
                              aria-label={`Select all ${tier.label} NFTs for a batch price update`}
                              className="size-4 accent-primary disabled:cursor-not-allowed"
                            />
                          </th>
                        )}
                        <th
                          className={`${
                            canEditReferencePrices ? 'w-[53%]' : 'w-[62%]'
                          } px-2 py-2 font-bold sm:w-auto sm:px-3`}
                        >
                          NFT
                        </th>
                        <th className="w-[38%] px-2 py-2 text-right font-bold sm:w-auto sm:px-3 sm:text-left">
                          Reference
                        </th>
                        <th className="hidden px-3 py-2 font-bold sm:table-cell">
                          Rank
                        </th>
                        <th className="hidden px-3 py-2 font-bold sm:table-cell">
                          State
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {bucket.mints.map((mint) => {
                        const key = mint.toBase58()
                        const record = snapshot.records[key]
                        const metadata = snapshot.metadata[key] ?? null
                        return (
                          <tr key={key} className="border-t border-border">
                            {canEditReferencePrices && (
                              <td className="px-2 py-2 sm:px-3">
                                {record && (
                                  <input
                                    type="checkbox"
                                    checked={priceBatchSelection.has(key)}
                                    onChange={() =>
                                      setPriceBatchSelection((current) => {
                                        const next = new Set(current)
                                        if (!next.delete(key)) next.add(key)
                                        return next
                                      })
                                    }
                                    disabled={walletActionDisabled}
                                    aria-label={`Select ${
                                      metadata?.name ?? key
                                    } for a batch price update`}
                                    className="size-4 accent-primary disabled:cursor-not-allowed"
                                  />
                                )}
                              </td>
                            )}
                            <td className="px-2 py-2 sm:px-3">
                              <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                                <NftThumbnail
                                  metadata={metadata}
                                  mint={mint}
                                  className="size-10 sm:size-12"
                                />
                                <div className="min-w-0">
                                  <p className="truncate font-bold text-foreground">
                                    {metadata?.name ?? 'Unnamed NFT'}
                                  </p>
                                  <div className="hidden sm:block">
                                    <AddressActions
                                      address={mint}
                                      endpoint={endpoint}
                                      copied={copied === key}
                                      onCopy={copyAddress}
                                    />
                                  </div>
                                  {canMoveTiers && record?.inPool && (
                                    <div className="mt-1 sm:hidden">
                                      {renderTierMoveControl(mint, metadata, bucket.tier)}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-2 py-2 text-right font-mono text-xs text-foreground sm:px-3 sm:text-left sm:text-sm">
                              {!record ? (
                                '-'
                              ) : canEditReferencePrices && priceEdit?.mint === key ? (
                                <span className="flex items-center justify-end gap-1 sm:justify-start">
                                  <input
                                    value={priceEdit.value}
                                    onChange={(event) =>
                                      setPriceEdit({ mint: key, value: event.target.value })
                                    }
                                    onKeyDown={(event) => {
                                      if (event.key === 'Enter') {
                                        event.preventDefault()
                                        onUpdatePrizePrice(mint, priceEdit.value)
                                      }
                                      if (event.key === 'Escape') setPriceEdit(null)
                                    }}
                                    inputMode="decimal"
                                    autoFocus
                                    disabled={!!busyAction}
                                    aria-label={`New reference price in SOL for ${
                                      metadata?.name ?? key
                                    }`}
                                    className="h-8 w-24 rounded-md border border-input bg-background px-2 font-mono text-xs text-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => onUpdatePrizePrice(mint, priceEdit.value)}
                                    disabled={!!busyAction}
                                    aria-busy={busyAction === 'Update reference price'}
                                    aria-label={`Save reference price for ${
                                      metadata?.name ?? key
                                    }`}
                                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-buy transition hover:bg-buy/10 focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
                                  >
                                    {busyAction === 'Update reference price' ? (
                                      <Loader2 className="size-4 animate-spin" />
                                    ) : (
                                      <CheckCircle2 className="size-4" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPriceEdit(null)}
                                    disabled={!!busyAction}
                                    aria-label="Cancel reference price edit"
                                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
                                  >
                                    <X className="size-4" />
                                  </button>
                                </span>
                              ) : (
                                <span className="flex items-center justify-end gap-1 sm:justify-start">
                                  {lamportsToSol(record.referencePrice)} SOL
                                  {canEditReferencePrices && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPriceEdit({
                                          mint: key,
                                          value: lamportsToSol(record.referencePrice),
                                        })
                                      }
                                      disabled={walletActionDisabled}
                                      aria-label={`Edit reference price for ${
                                        metadata?.name ?? key
                                      }`}
                                      className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                      <Pencil className="size-3.5" />
                                    </button>
                                  )}
                                </span>
                              )}
                            </td>
                            <td className="hidden px-3 py-2 font-mono text-foreground sm:table-cell">
                              {record ? fmtNum(record.rarityRank) : '-'}
                            </td>
                            <td className="hidden px-3 py-2 sm:table-cell">
                              <span className="flex items-center gap-1">
                                {tierEdit?.mint !== key && (
                                  <span
                                    className={[
                                      'rounded px-2 py-0.5 text-[11px] font-bold uppercase',
                                      record?.inPool
                                        ? 'bg-buy/15 text-buy'
                                        : 'bg-muted text-muted-foreground',
                                    ].join(' ')}
                                  >
                                    {record ? (record.inPool ? 'In pool' : 'Out') : 'No record'}
                                  </span>
                                )}
                                {canMoveTiers &&
                                  record?.inPool &&
                                  renderTierMoveControl(mint, metadata, bucket.tier)}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )

  return (
    <main className="flex min-h-[calc(100svh-3.5rem)]">
      <aside className="hidden w-72 shrink-0 flex-col border-r border-border bg-card lg:flex">
        <div className="border-b border-border p-3">
          <div className="flex items-center gap-3">
            <div className="relative size-12 overflow-hidden rounded-lg bg-muted p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/logo-black.svg"
                alt=""
                className="h-full w-full object-contain dark:hidden"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/logo-gold.svg"
                alt=""
                className="hidden h-full w-full object-contain dark:block"
              />
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-foreground">Beyoracle Gacha</p>
              <p className="truncate text-xs text-muted-foreground">
                Inventory operations
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-3 p-3">
          {TENANTS.length > 1 && (
            <div className="rounded-md border border-border bg-secondary p-3">
              <div className="mb-2 flex items-center justify-between gap-3">
                <p className="text-xs font-bold uppercase text-muted-foreground">
                  Configuration
                </p>
                <StatusPill tone={config ? 'buy' : 'muted'}>
                  {config?.name || `Pack ${tenant.nonce}`}
                </StatusPill>
              </div>
              <label className="sr-only" htmlFor="tenant-select">
                Configuration
              </label>
              <select
                id="tenant-select"
                className={SELECT_CLASS}
                value={tenantIndex}
                disabled={!!busyAction}
                onChange={(event) => selectTenant(Number(event.target.value))}
              >
                {TENANTS.map((item, index) => (
                  <option key={item.ref.config.toBase58()} value={index}>
                    Pack {item.nonce} · {shortAddr(item.ref.config.toBase58())}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="rounded-md border border-border bg-secondary p-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-bold uppercase text-muted-foreground">
                RPC
              </p>
              <StatusPill tone={publicKey ? 'buy' : 'muted'}>
                {publicKey ? 'Connected' : 'No wallet'}
              </StatusPill>
            </div>
            <p className="mt-2 truncate font-mono text-xs text-foreground">
              {clusterLabel(endpoint)}
            </p>
            <button
              type="button"
              onClick={() => refreshSnapshot(true)}
              disabled={loading}
              className={`${BUTTON_SECONDARY} mt-3 w-full`}
            >
              <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <section className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-border px-4 py-3">
          <div className="flex min-w-0 max-w-full items-center gap-3">
            <div className="size-12 shrink-0" aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/logo-black.svg"
                alt=""
                className="h-full w-full object-contain dark:hidden"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/logo-gold.svg"
                alt=""
                className="hidden h-full w-full object-contain dark:block"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground">Gacha Inventory</span>
                <Database className="size-4 text-accent" aria-hidden="true" />
              </div>
              <p className="max-w-xl truncate text-xs text-muted-foreground">
                On-chain randomness mapped to on-chain bucket inventory.
              </p>
            </div>
          </div>

          <InventoryStat
            label="Config"
            className={config ? 'text-buy' : 'text-destructive'}
          >
            {config ? 'Initialized' : 'Missing'}
          </InventoryStat>
          <InventoryStat label="Treasury SOL">
            {formatSolBalance(snapshot?.treasuryLamports ?? 0)}
          </InventoryStat>
          <InventoryStat label="Revenue">{lamportsToSol(revenueLamports)} SOL</InventoryStat>
          {config && canViewPackEv && (
            <InventoryStat
              label="Profit"
              className={config.profitLamports.isNeg() ? 'text-destructive' : 'text-buy'}
            >
              {lamportsToSol(config.profitLamports)} SOL
            </InventoryStat>
          )}
          <InventoryStat label="Bucket NFTs">{fmtNum(totalBucketNfts)}</InventoryStat>
          <InventoryStat label="Total Rips">
            {config ? BigInt(config.ripNonce.toString()).toLocaleString('en-US') : '—'}
          </InventoryStat>
          {canViewPackEv && (
            <InventoryStat label="Unique users">
              {snapshot?.uniqueUsers != null ? fmtNum(snapshot.uniqueUsers) : '—'}
            </InventoryStat>
          )}
        </section>

        <section className="grid gap-2 border-b border-border bg-card/50 px-4 py-2.5 text-xs md:grid-cols-[1fr_auto_auto_auto] md:items-center">
          <p className="max-w-3xl leading-relaxed text-muted-foreground">
            Fair pack openings need verifiable randomness and auditable
            inventory. Beyoracle keeps both on-chain, so each drawn number maps
            transparently to one stored NFT.
          </p>
          <span className="inline-flex min-h-8 items-center gap-1.5 rounded border border-border bg-secondary px-2 font-bold text-foreground">
            <ShieldCheck className="size-3.5 text-buy" aria-hidden="true" />
            On-chain VRF
          </span>
          <span className="inline-flex min-h-8 items-center gap-1.5 rounded border border-border bg-secondary px-2 font-bold text-foreground">
            <Boxes className="size-3.5 text-primary" aria-hidden="true" />
            On-chain inventory
          </span>
          <a
            href={solscanAddressUrl(NFT_GACHA_PROGRAM_ID, endpoint)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-8 items-center gap-1.5 rounded border border-border bg-secondary px-2 font-bold text-foreground transition hover:border-muted-foreground/40 focus-visible:ring-2 focus-visible:ring-ring/50"
            aria-label={`Open program ${NFT_GACHA_PROGRAM_ID.toBase58()} on Solscan`}
          >
            <FileCode2 className="size-3.5 text-accent" aria-hidden="true" />
            Program
            <span className="font-mono font-normal text-muted-foreground">
              {shortAddr(NFT_GACHA_PROGRAM_ID.toBase58())}
            </span>
            <ExternalLink
              className="size-3 text-muted-foreground"
              aria-hidden="true"
            />
          </a>
        </section>

        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2 lg:hidden">
          {TENANTS.length > 1 && (
            <>
              <label className="sr-only" htmlFor="tenant-select-mobile">
                Configuration
              </label>
              <select
                id="tenant-select-mobile"
                className={SELECT_CLASS}
                value={tenantIndex}
                disabled={!!busyAction}
                onChange={(event) => selectTenant(Number(event.target.value))}
              >
                {TENANTS.map((item, index) => (
                  <option key={item.ref.config.toBase58()} value={index}>
                    Pack {item.nonce} · {shortAddr(item.ref.config.toBase58())}
                  </option>
                ))}
              </select>
            </>
          )}
          <div className="min-w-0 flex-1 rounded border border-border bg-secondary px-2 py-1.5 text-xs">
            <span className="text-muted-foreground">RPC </span>
            <span className="font-mono text-foreground">
              {clusterLabel(endpoint)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => refreshSnapshot(true)}
            disabled={loading}
            className={BUTTON_SECONDARY}
          >
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="flex flex-col gap-4 p-3 md:p-4">

      {error && (
        <div className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div className="space-y-2">
            <p className="font-bold text-destructive">Action failed</p>
            <p className="text-muted-foreground">{error}</p>
            <button
              type="button"
              onClick={() => {
                setError(null)
                refreshSnapshot(true)
              }}
              className={BUTTON_SECONDARY}
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {loading && !snapshot ? (
        <div className="grid gap-4 md:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="h-32 animate-pulse rounded-lg border border-border bg-card"
            />
          ))}
        </div>
      ) : (
        <>
          {packEvSection}
          {bucketInventorySection}

          {canManage && (
          <section className="grid items-start gap-4 lg:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-4">
              {!config && (
              <form
                onSubmit={onInitialize}
                className="min-w-0 rounded-lg border border-border bg-card p-4"
              >
                <SectionHeader
                  icon={<Database className="size-5" aria-hidden="true" />}
                  title="Initialize"
                  detail="Creates config and records the admin, odds, pricing, and VRF queue. Grant depositors and price oracles afterward with Add operator."
                />
                {snapshot?.configError && (
                  <p className="mt-4 rounded-md border border-border bg-muted p-3 text-xs text-muted-foreground">
                    Config fetch returned: {snapshot.configError}
                  </p>
                )}
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <Field
                    id="init-nonce"
                    label="Config nonce"
                    value={initializeForm.nonce}
                    inputMode="numeric"
                    onChange={(value) =>
                      setInitializeForm((current) => ({ ...current, nonce: value }))
                    }
                    hint="Must derive the configured config PDA with the connected operator."
                  />
                  <Field
                    id="init-name"
                    label="Pack name"
                    value={initializeForm.name}
                    maxLength={32}
                    onChange={(value) =>
                      setInitializeForm((current) => ({ ...current, name: value }))
                    }
                    hint="Shown as the pack title in the gacha. Up to 32 characters."
                  />
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold uppercase text-foreground">
                      Default VRF queue
                    </p>
                    <div className="flex min-h-10 items-center rounded-md border border-border bg-background px-3">
                      <AddressActions
                        address={DEFAULT_VRF_QUEUE}
                        endpoint={endpoint}
                        copied={copied === DEFAULT_VRF_QUEUE.toBase58()}
                        onCopy={copyAddress}
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Uses the SDK default randomness queue.
                    </p>
                  </div>
                  <Field
                    id="init-price"
                    label="Pack price SOL"
                    value={initializeForm.priceSol}
                    inputMode="decimal"
                    onChange={(value) =>
                      setInitializeForm((current) => ({ ...current, priceSol: value }))
                    }
                  />
                  <Field
                    id="init-buyback"
                    label="Buyback bps"
                    value={initializeForm.buybackBps}
                    inputMode="numeric"
                    onChange={(value) =>
                      setInitializeForm((current) => ({
                        ...current,
                        buybackBps: value,
                      }))
                    }
                  />
                  <Field
                    id="init-buyback-window"
                    label="Buyback window hours"
                    value={initializeForm.buybackWindowHours}
                    inputMode="decimal"
                    hint="How long after delivery a prize can be sold back."
                    onChange={(value) =>
                      setInitializeForm((current) => ({
                        ...current,
                        buybackWindowHours: value,
                      }))
                    }
                  />
                  <Field
                    id="init-reserve"
                    label="Treasury reserve SOL"
                    value={initializeForm.treasuryReserveSol}
                    inputMode="decimal"
                    onChange={(value) =>
                      setInitializeForm((current) => ({
                        ...current,
                        treasuryReserveSol: value,
                      }))
                    }
                  />
                  <Field
                    id="init-tip"
                    label="Hydra tip SOL"
                    value={initializeForm.hydraPriorityTipSol}
                    inputMode="decimal"
                    onChange={(value) =>
                      setInitializeForm((current) => ({
                        ...current,
                        hydraPriorityTipSol: value,
                      }))
                    }
                  />
                </div>
                <fieldset className="mt-4">
                  <legend className="text-xs font-bold uppercase text-foreground">
                    Tier odds bps
                  </legend>
                  <div className="mt-2 grid gap-3 sm:grid-cols-4">
                    {TIER_META.map((tier) => (
                      <Field
                        key={tier.id}
                        id={`init-odds-${tier.id}`}
                        label={tier.label}
                        value={initializeForm.odds[tier.id]}
                        inputMode="numeric"
                        onChange={(value) =>
                          setInitializeForm((current) => {
                            const odds = [...current.odds]
                            odds[tier.id] = value
                            return { ...current, odds }
                          })
                        }
                      />
                    ))}
                  </div>
                </fieldset>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={!canInitialize || !!busyAction}
                    aria-busy={busyAction === 'Initialize'}
                    className={BUTTON_PRIMARY}
                  >
                    {busyAction === 'Initialize' ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Send className="size-4" />
                    )}
                    Initialize
                  </button>
                  {!publicKey && (
                    <button
                      type="button"
                      onClick={openConnectModal}
                      className={BUTTON_SECONDARY}
                    >
                      Connect wallet
                    </button>
                  )}
                </div>
              </form>
              )}

              <form onSubmit={onDeposit} className="rounded-lg border border-border bg-card p-4">
                <SectionHeader
                  icon={<WalletCards className="size-5" aria-hidden="true" />}
                  title="Deposit NFTs"
                  detail={`Select up to ${MAX_DEPOSIT_TRANSACTION_BATCH_SIZE} supported NFTs. Each NFT uses a separate transaction, and every transaction deposits into the same bucket.`}
                />
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {selectedWalletNfts.length > 0 ? (
                    <div className="space-y-1.5">
                      <p className="text-xs font-bold uppercase text-foreground">
                        Selected NFTs
                      </p>
                      <div className="flex min-h-10 items-center justify-between gap-3 rounded-md border border-primary/40 bg-primary/5 px-3">
                        <span className="text-sm font-bold text-foreground">
                          {selectedWalletNfts.length} of{' '}
                          {MAX_DEPOSIT_TRANSACTION_BATCH_SIZE} selected
                        </span>
                        <button
                          type="button"
                          onClick={clearWalletNftSelection}
                          disabled={depositControlsDisabled}
                          className="text-xs font-bold text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          Clear selection
                        </button>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Choose or remove NFTs from the collection list below.
                      </p>
                    </div>
                  ) : (
                    <Field
                      id="deposit-mint"
                      label="Mint"
                      value={depositForm.mint}
                      disabled={depositControlsDisabled}
                      onChange={(value) => {
                        setSelectedWalletNftMints([])
                        setSelectedWalletNftValues({})
                        setDepositEnrichment(null)
                        setDepositEnrichmentError(null)
                        setDepositForm((current) => ({
                          ...current,
                          mint: value,
                          authorityAta: '',
                        }))
                      }}
                    />
                  )}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="deposit-tier"
                      className="block text-xs font-bold uppercase text-foreground"
                    >
                      Tier{depositBatchSize > 1 ? ' for all selected NFTs' : ''}
                    </label>
                    <select
                      id="deposit-tier"
                      value={depositForm.tier}
                      onChange={(event) =>
                        setDepositForm((current) => ({
                          ...current,
                          tier: event.target.value,
                        }))
                      }
                      className={SELECT_CLASS}
                      disabled={depositControlsDisabled}
                    >
                      {TIER_META.map((tier) => (
                        <option key={tier.id} value={tier.id}>
                          {tier.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {selectedWalletNfts.length === 0 && (
                    <>
                      <Field
                        id="deposit-reference"
                        label="Reference price SOL"
                        value={depositForm.referencePriceSol}
                        inputMode="decimal"
                        disabled={depositControlsDisabled}
                        onChange={(value) =>
                          setDepositForm((current) => ({
                            ...current,
                            referencePriceSol: value,
                          }))
                        }
                      />
                      <Field
                        id="deposit-rank"
                        label="Rarity rank"
                        value={depositForm.rarityRank}
                        inputMode="numeric"
                        disabled={depositControlsDisabled}
                        onChange={(value) =>
                          setDepositForm((current) => ({
                            ...current,
                            rarityRank: value,
                          }))
                        }
                      />
                    </>
                  )}
                </div>
                {selectedWalletNfts.length > 0 && (
                  <div className="mt-4 space-y-2">
                    <div>
                      <p className="text-xs font-bold uppercase text-foreground">
                        Per-NFT deposit details
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Reference price and rarity rank are applied separately to
                        each NFT.
                      </p>
                    </div>
                    {selectedWalletNfts.map((nft, index) => {
                      const mint = nft.mint.toBase58()
                      const values = selectedWalletNftValues[mint] ?? {
                        referencePriceSol: depositForm.referencePriceSol,
                        rarityRank: depositForm.rarityRank,
                      }
                      return (
                        <div
                          key={mint}
                          className="grid gap-3 rounded-md border border-border bg-muted/20 p-3 md:grid-cols-[minmax(0,1fr)_minmax(10rem,0.45fr)_minmax(10rem,0.45fr)] md:items-end"
                        >
                          <div className="flex min-w-0 items-center gap-3 self-center">
                            <NftThumbnail
                              metadata={nft.metadata}
                              mint={nft.mint}
                              className="size-10"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-foreground">
                                {index + 1}. {nft.metadata?.name ?? 'Unnamed NFT'}
                              </p>
                              <p className="font-mono text-xs text-muted-foreground">
                                {shortAddr(mint)}
                              </p>
                            </div>
                          </div>
                          <Field
                            id={`deposit-reference-${mint}`}
                            label="Reference price SOL"
                            value={values.referencePriceSol}
                            inputMode="decimal"
                            disabled={depositControlsDisabled}
                            onChange={(value) =>
                              setSelectedWalletNftValues((current) => ({
                                ...current,
                                [mint]: {
                                  ...(current[mint] ?? values),
                                  referencePriceSol: value,
                                },
                              }))
                            }
                          />
                          <Field
                            id={`deposit-rank-${mint}`}
                            label="Rarity rank"
                            value={values.rarityRank}
                            inputMode="numeric"
                            disabled={depositControlsDisabled}
                            onChange={(value) =>
                              setSelectedWalletNftValues((current) => ({
                                ...current,
                                [mint]: {
                                  ...(current[mint] ?? values),
                                  rarityRank: value,
                                },
                              }))
                            }
                          />
                        </div>
                      )
                    })}
                  </div>
                )}
                {depositBatchSize > 0 && publicKey && (
                  <div className="mt-4 rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
                    <span className="font-bold text-foreground">
                      Transaction summary:
                    </span>{' '}
                    {depositBatchSize} separate transaction
                    {depositBatchSize === 1 ? '' : 's'} ·{' '}
                    {TIER_META[Number(depositForm.tier) as TierId].label} bucket ·
                    {selectedWalletNfts.length > 0
                      ? ' individual prices and rarity ranks ·'
                      : ''}{' '}
                    fee payer {shortAddr(publicKey.toBase58())} ·{' '}
                    {clusterLabel(endpoint)} ·{' '}
                    {wallet.signAllTransactions
                      ? 'batch signing supported'
                      : 'wallet approvals may appear one at a time'}
                  </div>
                )}
                {(depositEnrichment || depositEnrichmentError) && (
                  <div
                    className={[
                      'mt-4 flex items-start gap-3 rounded-md border p-3 text-sm',
                      depositEnrichmentError
                        ? 'border-destructive/30 bg-destructive/10'
                        : 'border-buy/30 bg-buy/10',
                    ].join(' ')}
                  >
                    {depositEnrichmentError ? (
                      <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-buy" />
                    )}
                    <div className="min-w-0 space-y-1">
                      <p
                        className={
                          depositEnrichmentError
                            ? 'text-destructive'
                            : 'text-foreground'
                        }
                      >
                        {depositEnrichmentError ?? depositEnrichment?.message}
                      </p>
                      {depositEnrichment?.rarityUrl && (
                        <a
                          href={depositEnrichment.rarityUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
                        >
                          View rarity page
                          <ExternalLink className="size-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onAutoFillDeposit}
                    disabled={autoFillDisabled}
                    aria-busy={enrichingDeposit}
                    className={BUTTON_SECONDARY}
                  >
                    {enrichingDeposit ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Database className="size-4" />
                    )}
                    Auto-fill
                  </button>
                  <button
                    type="submit"
                    disabled={depositSubmitDisabled}
                    aria-busy={depositBusy}
                    className={BUTTON_PRIMARY}
                  >
                    {depositBusy ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Send className="size-4" />
                    )}
                    {depositBatchSize > 1
                      ? `Deposit ${depositBatchSize} NFTs`
                      : 'Deposit NFT'}
                  </button>
                  <button
                    type="button"
                    onClick={refreshWalletNfts}
                    disabled={!publicKey || loadingNfts}
                    className={BUTTON_SECONDARY}
                  >
                    <RefreshCw className={`size-4 ${loadingNfts ? 'animate-spin' : ''}`} />
                    Refresh wallet NFTs
                  </button>
                </div>
                <div className="mt-4 border-t border-border pt-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase text-muted-foreground">
                        Wallet NFT collections
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Open collections to select up to{' '}
                        {MAX_DEPOSIT_TRANSACTION_BATCH_SIZE} NFTs or review why an NFT
                        is ineligible.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {selectedWalletNfts.length > 0 && (
                        <StatusPill tone="buy">
                          {selectedWalletNfts.length}/
                          {MAX_DEPOSIT_TRANSACTION_BATCH_SIZE} selected
                        </StatusPill>
                      )}
                      <StatusPill tone="buy">
                        {fmtNum(eligibleWalletNftCount)} eligible
                      </StatusPill>
                      <StatusPill
                        tone={ineligibleWalletNftCount > 0 ? 'danger' : 'muted'}
                      >
                        {fmtNum(ineligibleWalletNftCount)} ineligible
                      </StatusPill>
                    </div>
                  </div>
                  {!publicKey ? (
                    <div className="rounded-md border border-border bg-muted p-4 text-sm text-muted-foreground">
                      Connect a wallet to list deposit candidates.
                    </div>
                  ) : loadingNfts ? (
                    <div className="space-y-2">
                      {Array.from({ length: 3 }).map((_, index) => (
                        <div
                          key={index}
                          className="h-12 animate-pulse rounded-md bg-muted"
                        />
                      ))}
                    </div>
                  ) : walletNfts.length === 0 ? (
                    <div className="rounded-md border border-border bg-muted p-4 text-sm text-muted-foreground">
                      No one-of-one classic or programmable NFT candidates were found
                      in this wallet.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          type="search"
                          aria-label="Search NFT collections"
                          placeholder="Search collections"
                          value={collectionSearch}
                          onChange={(event) => {
                            setCollectionSearch(event.target.value)
                            setExpandedCollectionId(null)
                          }}
                          className={INPUT_CLASS}
                        />
                        {collectionSearch && (
                          <button
                            type="button"
                            onClick={() => {
                              setCollectionSearch('')
                              setExpandedCollectionId(null)
                            }}
                            className={BUTTON_SECONDARY}
                          >
                            <X className="size-4" aria-hidden="true" />
                            Clear
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {fmtNum(visibleWalletNftCollections.length)} of{' '}
                        {fmtNum(walletNftCollections.length)} collections
                      </p>
                      {visibleWalletNftCollections.length === 0 ? (
                        <div className="rounded-md border border-border bg-muted p-4 text-sm text-muted-foreground">
                          No collections match “{collectionSearch}”.
                        </div>
                      ) : (
                        <div className="max-h-[36rem] space-y-2 overflow-auto pr-1">
                          {visibleWalletNftCollections.map((group) => {
                            const expanded = expandedCollectionId === group.id
                            const firstNft = group.nfts[0]
                            return (
                              <div
                                key={group.id}
                                className="overflow-hidden rounded-md border border-border bg-background"
                              >
                                <button
                                  type="button"
                                  aria-expanded={expanded}
                                  onClick={() =>
                                    setExpandedCollectionId((current) =>
                                      current === group.id ? null : group.id,
                                    )
                                  }
                                  className="flex min-h-16 w-full items-center justify-between gap-3 px-3 py-2 text-left transition hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50"
                                >
                                  <span className="flex min-w-0 items-center gap-3">
                                    <NftThumbnail
                                      metadata={group.metadata ?? firstNft.metadata}
                                      mint={firstNft.mint}
                                    />
                                    <span className="min-w-0">
                                      <span className="block truncate font-bold text-foreground">
                                        {group.name}
                                      </span>
                                      <span className="block text-xs text-muted-foreground">
                                        {fmtNum(group.nfts.length)} NFT
                                        {group.nfts.length === 1 ? '' : 's'}
                                        {group.address
                                          ? ` · ${shortAddr(group.address)}`
                                          : ''}
                                      </span>
                                    </span>
                                  </span>
                                  <span className="flex shrink-0 items-center gap-2">
                                    {group.eligibleCount > 0 && (
                                      <StatusPill tone="buy">
                                        {fmtNum(group.eligibleCount)} eligible
                                      </StatusPill>
                                    )}
                                    {group.ineligibleCount > 0 && (
                                      <StatusPill tone="danger">
                                        {fmtNum(group.ineligibleCount)} ineligible
                                      </StatusPill>
                                    )}
                                    <ChevronDown
                                      className={`size-4 text-muted-foreground transition ${
                                        expanded ? 'rotate-180' : ''
                                      }`}
                                      aria-hidden="true"
                                    />
                                  </span>
                                </button>
                                {expanded && (
                                  <div className="space-y-2 border-t border-border bg-muted/20 p-2">
                                    {group.nfts.map((nft) => {
                                      const selected =
                                        selectedWalletNftMints.includes(
                                          nft.mint.toBase58(),
                                        )
                                      const selectionFull =
                                        selectedWalletNfts.length >=
                                        MAX_DEPOSIT_TRANSACTION_BATCH_SIZE
                                      const content = (
                                        <>
                                          <span className="flex min-w-0 items-center gap-3">
                                            <NftThumbnail
                                              metadata={nft.metadata}
                                              mint={nft.mint}
                                            />
                                            <span className="min-w-0">
                                              <span className="block truncate font-bold text-foreground">
                                                {nft.metadata?.name ?? 'Unnamed NFT'}
                                              </span>
                                              <span className="block font-mono text-xs text-muted-foreground">
                                                {shortAddr(nft.mint.toBase58())}
                                              </span>
                                              {!nft.eligible && (
                                                <span className="mt-1 block text-xs text-destructive">
                                                  {nft.ineligibilityReason?.replace(
                                                    `${nft.mint.toBase58()} `,
                                                    '',
                                                  ) ?? 'This NFT cannot be deposited.'}
                                                </span>
                                              )}
                                            </span>
                                          </span>
                                          <span className="shrink-0 text-right">
                                            <span className="block text-xs text-muted-foreground">
                                              Token{' '}
                                              {shortAddr(nft.tokenAccount.toBase58())}
                                            </span>
                                            {nft.eligible ? (
                                              <span className="block text-xs font-bold uppercase text-primary">
                                                {selected
                                                  ? `Selected ${
                                                      selectedWalletNftMints.indexOf(
                                                        nft.mint.toBase58(),
                                                      ) + 1
                                                    }/${MAX_DEPOSIT_TRANSACTION_BATCH_SIZE}`
                                                  : nft.kind === 'classic'
                                                    ? 'Classic NFT'
                                                    : 'Programmable NFT'}
                                              </span>
                                            ) : (
                                              <StatusPill tone="danger">
                                                Ineligible
                                              </StatusPill>
                                            )}
                                          </span>
                                        </>
                                      )

                                      return nft.eligible ? (
                                        <button
                                          key={nft.tokenAccount.toBase58()}
                                          type="button"
                                          onClick={() => selectWalletNft(nft)}
                                          disabled={
                                            depositControlsDisabled ||
                                            (selectionFull && !selected)
                                          }
                                          aria-pressed={selected}
                                          aria-label={`${selected ? 'Deselect' : 'Select'} ${
                                            nft.metadata?.name ?? nft.mint.toBase58()
                                          } for deposit`}
                                          className={`flex min-h-16 w-full items-center justify-between gap-3 rounded-md border px-3 py-2 text-left text-sm transition focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60 ${
                                            selected
                                              ? 'border-primary bg-primary/5'
                                              : 'border-border bg-background hover:border-primary/50'
                                          }`}
                                        >
                                          {content}
                                        </button>
                                      ) : (
                                        <div
                                          key={nft.tokenAccount.toBase58()}
                                          className="flex min-h-16 w-full items-center justify-between gap-3 rounded-md border border-destructive/25 bg-destructive/5 px-3 py-2 text-left text-sm"
                                        >
                                          {content}
                                        </div>
                                      )
                                    })}
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </form>

              <form
                onSubmit={onRemoveFromBucket}
                className="rounded-lg border border-border bg-card p-4"
              >
                <SectionHeader
                  icon={<Boxes className="size-5" aria-hidden="true" />}
                  title="Remove NFT from Bucket"
                  detail="Withdraws one in-pool NFT from its bucket and returns it to the signer's ATA."
                />
                <div className="mt-4 space-y-4">
                  <Field
                    id="remove-mint"
                    label="Mint"
                    value={removeForm.mint}
                    hint="Uses the mint's prize record to pick the bucket tier."
                    disabled={removeControlsDisabled}
                    onChange={(value) => setRemoveForm({ mint: value })}
                  />
                  <button
                    type="submit"
                    disabled={removeSubmitDisabled}
                    aria-busy={busyAction === 'Remove NFT from bucket'}
                    className={BUTTON_DANGER}
                  >
                    {busyAction === 'Remove NFT from bucket' ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <WalletCards className="size-4" />
                    )}
                    Remove from bucket
                  </button>
                </div>
              </form>

              <form
                onSubmit={onAwardFreeSpins}
                className="min-w-0 rounded-lg border border-border bg-card p-4"
              >
                <SectionHeader
                  icon={<Gift className="size-5" aria-hidden="true" />}
                  title="Free Spins"
                  detail="Set a wallet's free-spin balance — each spin waives the full pack price on a future rip. Creates the user's referral profile on the fly if they've never been on-chain."
                />
                <div className="mt-4 space-y-4">
                  <Field
                    id="free-spin-user"
                    label="User pubkey"
                    value={freeSpinForm.user}
                    disabled={needsWallet || !config || !!busyAction}
                    hint="Base58 wallet address that receives the spins."
                    onChange={(value) =>
                      setFreeSpinForm((current) => ({ ...current, user: value }))
                    }
                  />
                  <Field
                    id="free-spin-count"
                    label="Spins"
                    value={freeSpinForm.count}
                    inputMode="numeric"
                    disabled={needsWallet || !config || !!busyAction}
                    hint="The user's new free-spin balance — replaces the current one, 0 revokes unused spins."
                    onChange={(value) =>
                      setFreeSpinForm((current) => ({ ...current, count: value }))
                    }
                  />
                  <button
                    type="submit"
                    disabled={
                      needsWallet ||
                      !config ||
                      !freeSpinForm.user.trim() ||
                      !!busyAction
                    }
                    aria-busy={busyAction === 'Award free spins'}
                    className={BUTTON_PRIMARY}
                  >
                    {busyAction === 'Award free spins' ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Gift className="size-4" />
                    )}
                    Award free spins
                  </button>
                </div>
              </form>

              <div className="min-w-0 rounded-lg border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <SectionHeader
                    icon={<Gift className="size-5" aria-hidden="true" />}
                    title="Outstanding liability"
                    detail="Free spins granted on-chain but not yet redeemed."
                  />
                  <InfoTip
                    id="free-spin-liability-tip"
                    label="How outstanding liability is calculated"
                  >
                    Sums the unredeemed free-spin balance stored on every
                    referral profile of this pack, straight from chain at each
                    snapshot. Est. redemption cost multiplies those spins by
                    the current EV per rip (tier odds times each bucket&apos;s
                    average reference price) — a redeemed free spin delivers a
                    prize at full reference value with no matching revenue.
                  </InfoTip>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
                  <InventoryStat label="Free spins">
                    {snapshot?.freeSpinLiability
                      ? BigInt(
                          snapshot.freeSpinLiability.freeSpins.toString(),
                        ).toLocaleString('en-US')
                      : '—'}
                  </InventoryStat>
                  <InventoryStat label="Holders">
                    {snapshot?.freeSpinLiability
                      ? fmtNum(snapshot.freeSpinLiability.holders)
                      : '—'}
                  </InventoryStat>
                  <InventoryStat label="Est. redemption cost">
                    {snapshot?.freeSpinLiability && packEv && packEv.totalPrizes > 0
                      ? // Number() approximates past 2^53 instead of throwing
                        // like BN.toNumber(); fine for a float EV estimate.
                        `${formatSolBalance(
                          Number(snapshot.freeSpinLiability.freeSpins.toString()) *
                            packEv.evLamports,
                        )} SOL`
                      : '—'}
                  </InventoryStat>
                </div>
                {!snapshot?.freeSpinLiability && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Unavailable — the snapshot could not scan referral profiles
                    on this RPC. Refresh once the provider allows
                    getProgramAccounts.
                  </p>
                )}
              </div>

              <form
                onSubmit={onAwardFreeSpinsBatch}
                className="min-w-0 rounded-lg border border-border bg-card p-4"
              >
                <SectionHeader
                  icon={<Gift className="size-5" aria-hidden="true" />}
                  title="Batch Free Spins"
                  detail="Paste rows of wallet address and spin count from a spreadsheet to set many balances in one go. Duplicate wallets keep their last row."
                />
                <div className="mt-4 space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="free-spin-batch"
                      className="block text-xs font-bold uppercase text-foreground"
                    >
                      CSV rows
                    </label>
                    <textarea
                      id="free-spin-batch"
                      value={freeSpinBatch}
                      onChange={(event) => setFreeSpinBatch(event.target.value)}
                      spellCheck={false}
                      disabled={needsWallet || !config || !!busyAction}
                      rows={6}
                      placeholder={
                        '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM,3\n7Vre5Fr8xrJVZdxnqG3rZUtRUL86Fg96nrCmHFwJt6HG,1'
                      }
                      className={`${INPUT_CLASS} min-h-32 font-mono text-xs leading-5`}
                    />
                    {freeSpinBatchParsed.awards.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        {freeSpinBatchParsed.awards.length} wallet
                        {freeSpinBatchParsed.awards.length === 1 ? '' : 's'} ·{' '}
                        {freeSpinBatchParsed.totalSpins} spins ·{' '}
                        {chunkFreeSpinAwards(freeSpinBatchParsed.awards).length}{' '}
                        transaction
                        {chunkFreeSpinAwards(freeSpinBatchParsed.awards).length === 1
                          ? ''
                          : 's'}{' '}
                        · up to ~
                        {lamportsToSol(
                          freeSpinBatchParsed.awards.length *
                            REFERRAL_PROFILE_RENT_LAMPORTS,
                        )}{' '}
                        SOL profile rent
                      </p>
                    )}
                    {freeSpinBatchParsed.errors.length > 0 && (
                      <ul className="space-y-0.5 text-xs text-destructive">
                        {freeSpinBatchParsed.errors.map((problem) => (
                          <li key={problem}>{problem}</li>
                        ))}
                      </ul>
                    )}
                    {freeSpinBatchProgress && (
                      <p className="text-xs text-muted-foreground">
                        {freeSpinBatchProgress}
                      </p>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={
                      needsWallet ||
                      !config ||
                      freeSpinBatchParsed.awards.length === 0 ||
                      freeSpinBatchParsed.errors.length > 0 ||
                      !!busyAction
                    }
                    aria-busy={busyAction === 'Batch free spins'}
                    className={BUTTON_PRIMARY}
                  >
                    {busyAction === 'Batch free spins' ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Gift className="size-4" />
                    )}
                    Award batch
                  </button>
                </div>
              </form>
            </div>

            <div className="flex min-w-0 flex-col gap-4">
              <form
                onSubmit={onUpdateConfig}
                className="rounded-lg border border-border bg-card p-4"
              >
                <SectionHeader
                  icon={<ShieldCheck className="size-5" aria-hidden="true" />}
                  title="Config Controls"
                  detail="On-chain setup controls. Changed fields save together."
                />
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <Field
                    id="config-name"
                    label="Pack name"
                    value={configForm.name}
                    maxLength={32}
                    onChange={(value) =>
                      setConfigForm((current) => ({ ...current, name: value }))
                    }
                    hint="Shown as the pack title in the gacha."
                    disabled={configuredActionDisabled}
                  />
                  <Field
                    id="config-price"
                    label="Pack price SOL"
                    value={configForm.priceSol}
                    inputMode="decimal"
                    onChange={(value) =>
                      setConfigForm((current) => ({ ...current, priceSol: value }))
                    }
                    disabled={configuredActionDisabled}
                  />
                  <Field
                    id="config-reserve"
                    label="Treasury reserve SOL"
                    value={configForm.treasuryReserveSol}
                    inputMode="decimal"
                    onChange={(value) =>
                      setConfigForm((current) => ({
                        ...current,
                        treasuryReserveSol: value,
                      }))
                    }
                    disabled={configuredActionDisabled}
                  />
                  <Field
                    id="config-tip"
                    label="Hydra tip SOL"
                    value={configForm.hydraPriorityTipSol}
                    inputMode="decimal"
                    onChange={(value) =>
                      setConfigForm((current) => ({
                        ...current,
                        hydraPriorityTipSol: value,
                      }))
                    }
                    disabled={configuredActionDisabled}
                  />
                  <Field
                    id="config-buyback"
                    label="Buyback bps"
                    value={configForm.buybackBps}
                    inputMode="numeric"
                    onChange={(value) =>
                      setConfigForm((current) => ({ ...current, buybackBps: value }))
                    }
                    disabled={configuredActionDisabled}
                  />
                  <Field
                    id="config-buyback-window"
                    label="Buyback window hours"
                    value={configForm.buybackWindowHours}
                    inputMode="decimal"
                    hint="How long after delivery a prize can be sold back."
                    onChange={(value) =>
                      setConfigForm((current) => ({
                        ...current,
                        buybackWindowHours: value,
                      }))
                    }
                    disabled={configuredActionDisabled}
                  />
                </div>
                <fieldset className="mt-4">
                  <legend className="text-xs font-bold uppercase text-foreground">
                    Tier odds bps
                  </legend>
                  <div className="mt-2 grid gap-3 sm:grid-cols-4">
                    {TIER_META.map((tier) => (
                      <Field
                        key={tier.id}
                        id={`config-odds-${tier.id}`}
                        label={tier.label}
                        value={configForm.odds[tier.id]}
                        inputMode="numeric"
                        disabled={configuredActionDisabled}
                        onChange={(value) =>
                          setConfigForm((current) => {
                            const odds = [...current.odds]
                            odds[tier.id] = value
                            return { ...current, odds }
                          })
                        }
                      />
                    ))}
                  </div>
                </fieldset>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={configuredActionDisabled}
                    className={BUTTON_PRIMARY}
                  >
                    Save config
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetPaused(!config?.paused)}
                    disabled={configuredActionDisabled}
                    className={config?.paused ? BUTTON_PRIMARY : BUTTON_DANGER}
                  >
                    {config?.paused ? (
                      <PlayCircle className="size-4" />
                    ) : (
                      <PauseCircle className="size-4" />
                    )}
                    {config?.paused ? 'Resume' : 'Pause'}
                  </button>
                  <label className="flex min-h-10 items-center gap-2 rounded-md border border-border bg-background px-3 text-sm">
                    <input
                      type="checkbox"
                      checked={configForm.buybackPaused}
                      onChange={(event) =>
                        setConfigForm((current) => ({
                          ...current,
                          buybackPaused: event.target.checked,
                        }))
                      }
                      disabled={configuredActionDisabled}
                      className="size-4 rounded border-input bg-background text-primary focus-visible:ring-2 focus-visible:ring-ring/50"
                    />
                    Buyback paused
                  </label>
                  <button
                    type="button"
                    onClick={onSetBuyback}
                    disabled={configuredActionDisabled}
                    className={BUTTON_SECONDARY}
                  >
                    Save buyback
                  </button>
                </div>
              </form>

              <div className="rounded-lg border border-border bg-card p-4">
                <SectionHeader
                  icon={<Send className="size-5" aria-hidden="true" />}
                  title="Treasury"
                  detail="Fund the treasury PDA or withdraw spendable lamports above reserve."
                />
                <form onSubmit={onTopUpTreasury} className="mt-4 space-y-4">
                  <Field
                    id="topup-amount"
                    label="Top-up amount SOL"
                    value={topUpForm.amountSol}
                    inputMode="decimal"
                    hint="Transfers SOL from the connected wallet to the treasury PDA."
                    disabled={topUpDisabled}
                    onChange={(value) =>
                      setTopUpForm((current) => ({ ...current, amountSol: value }))
                    }
                  />
                  <button
                    type="submit"
                    disabled={topUpDisabled}
                    aria-busy={busyAction === 'Top up treasury'}
                    className={BUTTON_PRIMARY}
                  >
                    {busyAction === 'Top up treasury' ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Send className="size-4" />
                    )}
                    Top up treasury
                  </button>
                </form>
                <form
                  onSubmit={onWithdrawTreasury}
                  className="mt-4 space-y-4 border-t border-border pt-4"
                >
                  <Field
                    id="withdraw-destination"
                    label="Destination"
                    value={withdrawForm.destination}
                    disabled={configuredActionDisabled}
                    onChange={(value) =>
                      setWithdrawForm((current) => ({
                        ...current,
                        destination: value,
                      }))
                    }
                  />
                  <Field
                    id="withdraw-amount"
                    label="Amount SOL"
                    value={withdrawForm.amountSol}
                    inputMode="decimal"
                    disabled={configuredActionDisabled}
                    onChange={(value) =>
                      setWithdrawForm((current) => ({ ...current, amountSol: value }))
                    }
                  />
                  <button
                    type="submit"
                    disabled={configuredActionDisabled}
                    className={BUTTON_DANGER}
                  >
                    Withdraw treasury
                  </button>
                </form>
              </div>

              <div className="rounded-lg border border-border bg-card p-4">
                <SectionHeader
                  icon={<Boxes className="size-5" aria-hidden="true" />}
                  title="Buckets"
                  detail="Initialize each tier, then grow it until cap reaches target."
                />
                <div className="mt-4 space-y-4">
                  {snapshot?.buckets.map((bucket) => {
                    const tier = TIER_META[bucket.tier]
                    const target = BUCKET_TARGET_CAPS[bucket.tier]
                    const canGrow = bucket.valid && bucket.cap < target
                    return (
                      <div
                        key={bucket.tier}
                        className="grid gap-3 border-b border-border pb-4 last:border-0 last:pb-0 md:grid-cols-[1fr_auto]"
                      >
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-foreground">
                              {tier.label}
                            </p>
                            <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-bold uppercase text-muted-foreground">
                              {bucket.exists
                                ? bucket.valid
                                  ? `${fmtNum(bucket.len)} / ${fmtNum(bucket.cap)}`
                                  : 'Invalid'
                                : 'Missing'}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              Target {fmtNum(target)}
                            </span>
                          </div>
                          <AddressActions
                            address={bucket.address}
                            endpoint={endpoint}
                            copied={copied === bucket.address.toBase58()}
                            onCopy={copyAddress}
                          />
                          {bucket.error && (
                            <p className="text-xs text-destructive">{bucket.error}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {!bucket.exists ? (
                            <button
                              type="button"
                              onClick={() => onInitBucket(bucket.tier)}
                              disabled={configuredActionDisabled}
                              className={BUTTON_PRIMARY}
                            >
                              Init
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onGrowBucket(bucket.tier)}
                              disabled={walletActionDisabled || !canGrow}
                              className={BUTTON_SECONDARY}
                            >
                              Grow one step
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              <form
                onSubmit={onAddOperator}
                className="min-w-0 rounded-lg border border-border bg-card p-4"
              >
                <SectionHeader
                  icon={<WalletCards className="size-5" aria-hidden="true" />}
                  title="Operators"
                  detail="Grant or revoke a wallet's on-chain operator permissions."
                />
                <div className="mt-4 space-y-4">
                  <Field
                    id="operator-key"
                    label="Operator pubkey"
                    value={operatorForm.operator}
                    disabled={configuredActionDisabled}
                    hint="Base58 wallet address to grant or revoke."
                    onChange={(value) => setOperatorForm({ operator: value })}
                  />
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={
                        configuredActionDisabled || !operatorForm.operator.trim()
                      }
                      aria-busy={busyAction === 'Add operator'}
                      className={BUTTON_PRIMARY}
                    >
                      {busyAction === 'Add operator' ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Send className="size-4" />
                      )}
                      Add operator
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onRemoveOperator({
                          preventDefault: () => {},
                        } as FormEvent<HTMLFormElement>)
                      }
                      disabled={
                        configuredActionDisabled || !operatorForm.operator.trim()
                      }
                      aria-busy={busyAction === 'Remove operator'}
                      className={BUTTON_DANGER}
                    >
                      {busyAction === 'Remove operator' ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <WalletCards className="size-4" />
                      )}
                      Remove operator
                    </button>
                  </div>
                </div>
              </form>

              <div className="min-w-0 rounded-lg border border-border bg-card p-4">
                <SectionHeader
                  icon={<ShieldCheck className="size-5" aria-hidden="true" />}
                  title="Programs"
                  detail="Executable account checks and setup PDAs."
                />
                <div className="mt-4 space-y-4">
                  {snapshot?.programs.map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-foreground">
                            {item.label}
                          </p>
                          <span
                            className={[
                              'rounded px-2 py-0.5 text-[11px] font-bold uppercase',
                              item.executable
                                ? 'bg-buy/15 text-buy'
                                : 'bg-muted text-muted-foreground',
                            ].join(' ')}
                          >
                            {item.executable ? 'Executable' : item.exists ? 'Account' : 'Missing'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatSolBalance(item.lamports)} SOL rent
                        </p>
                      </div>
                      <AddressActions
                        address={item.address}
                        endpoint={endpoint}
                        copied={copied === item.address.toBase58()}
                        onCopy={copyAddress}
                      />
                    </div>
                  ))}
                  {[
                    configRef.config,
                    treasuryPda(configRef),
                    vaultAuthorityPda(configRef),
                  ].map((address, index) => (
                    <div
                      key={address.toBase58()}
                      className="flex items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0"
                    >
                      <p className="text-sm font-bold text-foreground">
                        {['Config PDA', 'Treasury PDA', 'Vault Authority PDA'][index]}
                      </p>
                      <AddressActions
                        address={address}
                        endpoint={endpoint}
                        copied={copied === address.toBase58()}
                        onCopy={copyAddress}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
          )}

        </>
      )}
        </div>

      {busyAction && (
        <div className="fixed bottom-12 right-4 z-50 flex items-center gap-2 rounded-lg border border-border bg-popover px-4 py-3 text-sm shadow-lg">
          <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
          <span className="font-bold text-foreground">{busyAction}</span>
        </div>
      )}

      <div className="sr-only" aria-live="polite">
        {connectedAddress ? `Connected wallet ${connectedAddress}` : 'Wallet disconnected'}
      </div>
      </div>
    </main>
  )
}
