import { Buffer } from 'buffer'
import {
  BN,
  Program,
  utils,
  type Idl,
  type Provider,
} from '@anchor-lang/core'
import type { WalletContextState } from '@solana/wallet-adapter-react'
import {
  Connection,
  ComputeBudgetProgram,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SYSVAR_INSTRUCTIONS_PUBKEY,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  type AccountInfo,
  type AccountMeta,
  type BlockhashWithExpiryBlockHeight,
  type BlockheightBasedTransactionConfirmationStrategy,
  type VersionedTransactionResponse,
} from '@solana/web3.js'
import rawIdl from '@/lib/nft-gacha/idl.json'
import type { NftGacha } from '@/lib/nft-gacha/types'
import { SOL_RPC_ENDPOINT } from '@/lib/collections'

export const NFT_GACHA_IDL = rawIdl as unknown as NftGacha
export const NFT_GACHA_PROGRAM_ID = new PublicKey(NFT_GACHA_IDL.address)
const REFERRAL_PROFILE_DISCRIMINATOR = utils.bytes.bs58.encode(
  Buffer.from(
    rawIdl.accounts.find((account) => account.name === 'ReferralProfile')
      ?.discriminator ?? [],
  ),
)
export const HYDRA_PROGRAM_ID = new PublicKey(
  'Hydra17i1feui9deaxu6d1TzSQMRNHeBRkDR1Awy7zea',
)
export const VRF_PROGRAM_ID = new PublicKey(
  'Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz',
)
export const DEFAULT_VRF_QUEUE = new PublicKey(
  'Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh',
)
/** How long a delivered prize stays eligible for buyback: 2 days. */
export const DEFAULT_BUYBACK_WINDOW_HOURS = 48
export const SLOT_HASHES_PUBKEY = new PublicKey(
  'SysvarS1otHashes111111111111111111111111111',
)
export const TOKEN_PROGRAM_ID = utils.token.TOKEN_PROGRAM_ID
export const ASSOCIATED_TOKEN_PROGRAM_ID = utils.token.ASSOCIATED_PROGRAM_ID
export const TOKEN_METADATA_PROGRAM_ID = new PublicKey(
  'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s',
)
export const TOKEN_AUTH_RULES_PROGRAM_ID = new PublicKey(
  'auth9SigNpDKz4sJJ1DfCTuZrZNSAgh9sFD3rboVmgg',
)

export const TIER_COMMON = 0
export const TIER_RARE = 1
export const TIER_EPIC = 2
export const TIER_LEGENDARY = 3
export const BUCKET_TARGET_CAPS = [1024, 512, 256, 256] as const
export const BUCKET_INIT_CAP = 159
export const BUCKET_GROW_STEP = 160
export const REFERRAL_SPIN_POINTS = 100
export const REFERRAL_REFERRED_SPIN_POINTS = 25
/** Approximate one-time rent charged when the referral profile is created. */
export const REFERRAL_PROFILE_RENT_LAMPORTS = 2_000_000
export const NFT_GACHA_TX_COMPUTE_UNITS = 600_000
export const MAX_DEPOSIT_TRANSACTION_BATCH_SIZE = 10
/** Mirrors the program's `MAX_TURBO_ATTEMPTS`. */
export const MAX_TURBO_ATTEMPTS = 8

const SEED_CONFIG = Buffer.from('config')
const SEED_TREASURY = Buffer.from('treasury')
const SEED_VAULT = Buffer.from('vault')
const SEED_BUCKET = Buffer.from('inv')
const SEED_PRIZE = Buffer.from('prize')
const SEED_TICKET = Buffer.from('rip')
const SEED_TURBO_TICKET = Buffer.from('turbo')
const SEED_REFERRAL = Buffer.from('referral')
const SEED_OPERATOR = Buffer.from('operator')
const SEED_IDENTITY = Buffer.from('identity')
const SEED_HYDRA_CRANK = Buffer.from('crank')
const HYDRA_CREATE_CU_LIMIT = 700_000
const HYDRA_CRANKER_REWARD_LAMPORTS = 10_000
const TEMP_CRANKER_FUND_LAMPORTS = 20_000
const HYDRA_CRANK_REGION_LEN_OFFSET = 112
const HYDRA_CRANK_HEADER_SIZE = 120
const HYDRA_SERIALIZED_META_SIZE = 33
const HYDRA_META_SIGNER = 0b0000_0001
const HYDRA_META_WRITABLE = 0b0000_0010

export const nftGachaConnection = new Connection(SOL_RPC_ENDPOINT, 'confirmed')

export interface ProgrammableNftTransferKind {
  kind: 'programmable'
  ruleSet: PublicKey | null
  collection: PublicKey | null
  collectionVerified: boolean
}

export type NftTransferKind = 'classic' | ProgrammableNftTransferKind

export interface NftMintInfo {
  decimals: number
  supply: string
}

export interface ConfigAccount {
  admin: PublicKey
  vrfOracleQueue: PublicKey
  priceLamports: BN
  tierOdds: number[]
  buybackBps: number
  treasuryReserve: BN
  hydraPriorityTip: BN
  totalInventory: BN
  inFlight: BN
  pendingRefundLamports: BN
  ripNonce: BN
  grossRevenueLamports: BN
  refundLamports: BN
  buybackPayoutLamports: BN
  awardedReferenceLamports: BN
  recycledReferenceLamports: BN
  profitLamports: BN
  paused: boolean
  buybackPaused: boolean
  buybackWindowSeconds: BN
  configBump: number
  treasuryBump: number
  vaultBump: number
  name: string
}

export interface PrizeRecordAccount {
  mint: PublicKey
  depositedBy: PublicKey
  referencePrice: BN
  rarityRank: number
  tier: number
  inPool: boolean
  lastDelivered: BN
  bump: number
}

export interface GachaConfigRef {
  config: PublicKey
}

export interface RipTicketAccount {
  user: PublicKey
  nonce: BN
  paidLamports: BN
  status: unknown
  tier: number
  randomness: number[]
  selectedMint: PublicKey
  crank: PublicKey
  createdSlot: BN
  expirySlot: BN
  bump: number
}

export interface TurboAttempt {
  /** Sampled prize; the payout price source for instant buybacks. */
  mint: PublicKey
  crank: PublicKey
  tier: number
  kind: unknown
  resolved: boolean
}

export interface TurboResolution {
  attemptIndex: number
  attempt: TurboAttempt
}

export interface TurboResolutionInstruction {
  attemptIndex: number
  kind: 'deliver' | 'instantBuyback'
  prizeRecord: PublicKey
  mint: PublicKey | null
}

export interface TurboTicketAccount {
  user: PublicKey
  nonce: BN
  pricePerAttempt: BN
  attempts: number
  minDeliverTier: number
  status: unknown
  randomness: number[]
  pendingResolutions: number
  createdSlot: BN
  expirySlot: BN
  bump: number
  results: TurboAttempt[]
}

export type TurboStatusName = 'pending' | 'scheduled' | 'unknown'
export type TurboAttemptKindName =
  | 'undecided'
  | 'deliver'
  | 'instantBuyback'
  | 'unknown'

export interface TurboRipAccounts {
  payer: PublicKey
  config: PublicKey
  treasury: PublicKey
  ticket: PublicKey
  oracleQueue: PublicKey
  bucketCommon: PublicKey
  bucketRare: PublicKey
  bucketEpic: PublicKey
  bucketLegendary: PublicKey
  hydraProgram: PublicKey
  programIdentity: PublicKey
  vrfProgram: PublicKey
  slotHashes: PublicKey
  systemProgram: PublicKey
}

export interface TurboRipTxResult {
  signature: string
  explorerUrl: string
  ticket: PublicKey
  clientSeed: number[]
  attempts: number
  minDeliverTier: number
  priceLamports: BN
  paidLamports: BN
}

export interface TransactionSubmissionLifecycle<T> {
  onSubmitted?: (result: T) => void
}

export async function confirmSubmittedTransaction<T>(
  result: T,
  lifecycle: TransactionSubmissionLifecycle<T>,
  confirm: () => Promise<void>,
): Promise<T> {
  lifecycle.onSubmitted?.(result)
  await confirm()
  return result
}

export interface ReferralProfileAccount {
  config: PublicKey
  user: PublicKey
  referrer: PublicKey | null
  referrerProfile: PublicKey | null
  ownSpins: BN
  referredSpins: BN
  ownPoints: BN
  referralPoints: BN
  freeSpins: BN
  bump: number
}

export interface ReferralLeaderboardEntry {
  /** First profile account; see `profiles` for every tenant's account. */
  profile: PublicKey
  profiles: PublicKey[]
  user: PublicKey
  totalPoints: BN
  ownPoints: BN
  referralPoints: BN
  ownSpins: BN
  referredSpins: BN
}

export interface RipAccounts {
  payer: PublicKey
  config: PublicKey
  treasury: PublicKey
  ticket: PublicKey
  oracleQueue: PublicKey
  bucketCommon: PublicKey
  bucketRare: PublicKey
  bucketEpic: PublicKey
  bucketLegendary: PublicKey
  crank: PublicKey
  hydraProgram: PublicKey
  programIdentity: PublicKey
  vrfProgram: PublicKey
  slotHashes: PublicKey
  systemProgram: PublicKey
}

export interface InitReferralProfileAccounts {
  user: PublicKey
  config: PublicKey
  profile: PublicKey
  systemProgram: PublicKey
}

export interface AwardFreeSpinsAccounts {
  authority: PublicKey
  config: PublicKey
  operatorRecord: PublicKey | null
  user: PublicKey
  profile: PublicKey
  systemProgram: PublicKey
}

export interface BuybackAccounts {
  user: PublicKey
  config: PublicKey
  mint: PublicKey
  userAta: PublicKey
  vaultAuthority: PublicKey
  vaultAta: PublicKey
  prizeRecord: PublicKey
  bucket: PublicKey
  treasury: PublicKey
  tokenProgram: PublicKey
  associatedTokenProgram: PublicKey
  systemProgram: PublicKey
}

export interface DeliverAccounts {
  config: PublicKey
  ticket: PublicKey
  prizeRecord: PublicKey
  vaultAuthority: PublicKey
  vaultAta: PublicKey
  userAta: PublicKey
  user: PublicKey
  mint: PublicKey
  treasury: PublicKey
  tokenProgram: PublicKey
  associatedTokenProgram: PublicKey
  systemProgram: PublicKey
  instructions: PublicKey
}

export interface InitializeGachaArgs {
  vrfOracleQueue: PublicKey
  priceLamports: BN
  tierOdds: [number, number, number, number]
  buybackBps: number
  treasuryReserve: BN
  hydraPriorityTip: BN
  name: string
  buybackWindowSeconds: BN
}

export type ConfigUpdate =
  | { priceLamports: { value: BN } }
  | { tierOdds: { value: [number, number, number, number] } }
  | { treasuryReserve: { value: BN } }
  | { hydraPriorityTip: { value: BN } }
  | { buybackBps: { value: number } }
  | { name: { value: string } }
  | { buybackWindowSeconds: { value: BN } }

export interface InitializeConfigAccounts {
  creator: PublicKey
  config: PublicKey
  treasury: PublicKey
  vaultAuthority: PublicKey
  systemProgram: PublicKey
}

export interface AddOperatorAccounts {
  admin: PublicKey
  config: PublicKey
  operatorRecord: PublicKey
  systemProgram: PublicKey
}

export interface RemoveOperatorAccounts {
  admin: PublicKey
  config: PublicKey
  operatorRecord: PublicKey
}

export interface BucketAdminAccounts {
  admin: PublicKey
  config: PublicKey
  bucket: PublicKey
  systemProgram: PublicKey
}

export interface GrowBucketAccounts {
  authority: PublicKey
  config: PublicKey
  operatorRecord: PublicKey | null
  bucket: PublicKey
  systemProgram: PublicKey
}

export interface ScheduledRefundAccounts {
  config: PublicKey
  ticket: PublicKey
  treasury: PublicKey
  user: PublicKey
  systemProgram: PublicKey
}

export interface UpdateConfigAccounts {
  admin: PublicKey
  config: PublicKey
  operatorRecord: PublicKey | null
}

export interface UpdatePrizePriceAccounts {
  authority: PublicKey
  config: PublicKey
  operatorRecord: PublicKey | null
  prizeRecord: PublicKey
}

export interface MovePrizeAccounts {
  authority: PublicKey
  config: PublicKey
  operatorRecord: PublicKey | null
  prizeRecord: PublicKey
  sourceBucket: PublicKey
  destinationBucket: PublicKey
}

export interface WithdrawTreasuryAccounts {
  admin: PublicKey
  config: PublicKey
  treasury: PublicKey
  destination: PublicKey
  systemProgram: PublicKey
}

export interface OperatorWithdrawTreasuryAccounts {
  authority: PublicKey
  config: PublicKey
  operatorRecord: PublicKey | null
  treasury: PublicKey
  destination: PublicKey
  systemProgram: PublicKey
}

export interface DepositPrizeAccounts {
  authority: PublicKey
  config: PublicKey
  operatorRecord: PublicKey | null
  mint: PublicKey
  authorityAta: PublicKey
  vaultAuthority: PublicKey
  vaultAta: PublicKey
  prizeRecord: PublicKey
  bucket: PublicKey
  tokenProgram: PublicKey
  associatedTokenProgram: PublicKey
  systemProgram: PublicKey
}

export interface WithdrawPrizeAccounts {
  authority: PublicKey
  config: PublicKey
  operatorRecord: PublicKey | null
  mint: PublicKey
  vaultAuthority: PublicKey
  vaultAta: PublicKey
  destinationAta: PublicKey
  prizeRecord: PublicKey
  bucket: PublicKey
  treasury: PublicKey
  tokenProgram: PublicKey
  associatedTokenProgram: PublicKey
  systemProgram: PublicKey
}

export interface RipTxResult {
  signature: string
  explorerUrl: string
  ticket: PublicKey
  crank: PublicKey
  clientSeed: number[]
  /** The pack's list price — not what this rip charged (see paidLamports). */
  priceLamports: BN
  /** What the wallet was actually charged: 0 when a free spin was used. */
  paidLamports: BN
}

export type RipStatusName = 'pending' | 'scheduled' | 'delivered' | 'unknown'

type CompiledInstructionLike = {
  programIdIndex: number
  accountKeyIndexes?: number[]
  accounts?: number[]
}

type MessageWithCompiledInstructions = {
  staticAccountKeys?: PublicKey[]
  accountKeys?: PublicKey[]
  compiledInstructions?: CompiledInstructionLike[]
  instructions?: CompiledInstructionLike[]
}

function pda(seeds: Buffer[], programId = NFT_GACHA_PROGRAM_ID): PublicKey {
  return PublicKey.findProgramAddressSync(seeds, programId)[0]
}

function u64Seed(value: BN | bigint | number | string): Buffer {
  const bn =
    value instanceof BN
      ? value
      : typeof value === 'bigint'
        ? new BN(value.toString())
        : new BN(value)
  return bn.toArrayLike(Buffer, 'le', 8)
}

function asBn(value: BN | bigint | number | string): BN {
  return value instanceof BN ? value : new BN(value.toString())
}

function getClientSeed(): number[] {
  const bytes = new Uint8Array(32)
  globalThis.crypto.getRandomValues(bytes)
  return Array.from(bytes)
}

/**
 * Client-chosen ticket nonce. Random so concurrent rips (from this or any
 * other user) never contend on shared state: the program only requires the
 * (config, payer, nonce) ticket PDA to be unused.
 */
export function randomTicketNonce(): BN {
  const bytes = new Uint8Array(8)
  globalThis.crypto.getRandomValues(bytes)
  return new BN(bytes, 'le')
}

export function createNftGachaProgram(connection = nftGachaConnection) {
  const provider = { connection } as Provider
  return new Program<NftGacha>(NFT_GACHA_IDL as unknown as Idl, provider)
}

function readMetadataStringOffset(
  data: Uint8Array,
  offset: number,
): { offset: number } | null {
  if (offset + 4 > data.length) return null
  const length = Buffer.from(data.subarray(offset, offset + 4)).readUInt32LE(0)
  const end = offset + 4 + length
  if (end > data.length) return null
  return { offset: end }
}

function isProgrammableNftKind(
  nftKind: NftTransferKind,
): nftKind is Exclude<NftTransferKind, 'classic'> {
  return nftKind !== 'classic'
}

function ruleSetForNftTransferKind(
  nftKind: Exclude<NftTransferKind, 'classic'>,
): PublicKey | null {
  return nftKind.ruleSet
}

function decodeProgrammableMetadata(
  account: AccountInfo<Buffer> | null,
): ProgrammableNftTransferKind | null {
  if (!account || !account.owner.equals(TOKEN_METADATA_PROGRAM_ID)) return null
  const data = account.data
  let offset = 1 + 32 + 32
  for (let i = 0; i < 3; i += 1) {
    const value = readMetadataStringOffset(data, offset)
    if (!value) return null
    offset = value.offset
  }
  if (offset + 2 > data.length) return null
  offset += 2

  if (offset >= data.length) return null
  if (data[offset] === 1) {
    offset += 1
    if (offset + 4 > data.length) return null
    const creators = Buffer.from(data.subarray(offset, offset + 4)).readUInt32LE(0)
    offset += 4 + creators * (32 + 1 + 1)
  } else {
    offset += 1
  }

  offset += 2
  if (offset > data.length) return null
  if (offset < data.length && data[offset] === 1) offset += 2
  else offset += 1

  let tokenStandard: number | null = null
  if (offset < data.length && data[offset] === 1) {
    offset += 1
    tokenStandard = data[offset]
    offset += 1
  } else {
    offset += 1
  }

  let collectionVerified = false
  let collectionKey: PublicKey | null = null
  if (offset < data.length && data[offset] === 1) {
    offset += 1
    collectionVerified = data[offset] === 1
    offset += 1
    if (offset + 32 > data.length) return null
    collectionKey = new PublicKey(data.subarray(offset, offset + 32))
    offset += 32
  } else {
    offset += 1
  }

  if (offset < data.length && data[offset] === 1) offset += 18
  else offset += 1
  if (offset < data.length && data[offset] === 1) {
    offset += 1
    if (offset >= data.length) return null
    const variant = data[offset]
    offset += 1
    if (variant === 0) offset += 8
  } else {
    offset += 1
  }

  let ruleSet: PublicKey | null = null
  if (offset < data.length && data[offset] === 1) {
    offset += 1
    if (offset >= data.length) return null
    const variant = data[offset]
    offset += 1
    if (variant === 0 && offset < data.length && data[offset] === 1) {
      offset += 1
      if (offset + 32 > data.length) return null
      ruleSet = new PublicKey(data.subarray(offset, offset + 32))
    }
  }

  if (tokenStandard !== 4 && tokenStandard !== 5) return null
  return {
    kind: 'programmable',
    ruleSet,
    collection: collectionKey,
    collectionVerified,
  }
}

/** Decodes the stable fields from the 82-byte SPL Token Mint layout. */
export function decodeNftMintAccountData(data: Uint8Array): NftMintInfo | null {
  if (data.byteLength !== 82) return null
  const bytes = Buffer.from(data)
  if (bytes[45] !== 1) return null
  return {
    supply: bytes.readBigUInt64LE(36).toString(),
    decimals: bytes[44],
  }
}

function nftMintInfoFromRpcData(data: unknown): NftMintInfo | null {
  if (data instanceof Uint8Array) return decodeNftMintAccountData(data)
  if (!data || typeof data !== 'object' || !('parsed' in data)) return null
  const parsed = (data as {
    parsed?: { type?: unknown; info?: { decimals?: unknown; supply?: unknown } }
  }).parsed
  if (
    parsed?.type !== 'mint' ||
    typeof parsed.info?.decimals !== 'number' ||
    typeof parsed.info.supply !== 'string'
  ) {
    return null
  }
  return { decimals: parsed.info.decimals, supply: parsed.info.supply }
}

async function fetchNftMintInfo(
  connection: Connection,
  mint: PublicKey,
): Promise<NftMintInfo | null> {
  try {
    const parsedAccount = await connection.getParsedAccountInfo(mint, 'confirmed')
    if (parsedAccount.value?.owner.equals(TOKEN_PROGRAM_ID)) {
      const mintInfo = nftMintInfoFromRpcData(parsedAccount.value.data)
      if (mintInfo) return mintInfo
    }
  } catch {
    // Some RPC providers fail jsonParsed requests for otherwise valid SPL mints.
  }

  const rawAccount = await connection.getAccountInfo(mint, 'confirmed')
  if (rawAccount?.owner.equals(TOKEN_PROGRAM_ID)) {
    return decodeNftMintAccountData(rawAccount.data)
  }
  return null
}

/**
 * The cluster's public endpoint, used only as a last-resort read fallback
 * when the app RPC transiently loses sight of a mint.
 */
function publicClusterEndpoint(endpoint: string | undefined): string | null {
  if (!endpoint) return null
  if (endpoint.includes('devnet')) return 'https://api.devnet.solana.com'
  if (endpoint.includes('testnet')) return 'https://api.testnet.solana.com'
  return 'https://api.mainnet-beta.solana.com'
}

export async function fetchNftTransferKind(
  connection: Connection,
  mint: PublicKey,
): Promise<NftTransferKind> {
  // Whichever connection last answered successfully; the metadata lookup
  // below must use it too, or a dead primary RPC would misclassify a
  // programmable NFT as classic after the fallback found the mint.
  let active = connection
  let mintInfo = await fetchNftMintInfo(active, mint)
  if (!mintInfo) {
    // A mint the treasury escrowed cannot cease to exist, so a miss here is an
    // RPC artifact (the MagicBlock router has brief windows where base-layer
    // reads return null). Retry once, then ask the cluster's public endpoint.
    await sleep(400)
    mintInfo = await fetchNftMintInfo(active, mint)
  }
  if (!mintInfo) {
    const fallback = publicClusterEndpoint(connection.rpcEndpoint)
    if (fallback && fallback !== connection.rpcEndpoint) {
      try {
        const fallbackConnection = new Connection(fallback, 'confirmed')
        mintInfo = await fetchNftMintInfo(fallbackConnection, mint)
        if (mintInfo) active = fallbackConnection
      } catch {
        // The shared error below covers the fallback failing too.
      }
    }
  }

  if (!mintInfo) {
    throw new Error(
      `Couldn't verify ${mint.toBase58()} on the network right now. Please try again in a moment.`,
    )
  }
  if (mintInfo.decimals !== 0 || mintInfo.supply !== '1') {
    throw new Error(`${mint.toBase58()} must have decimals 0 and supply 1.`)
  }

  const metadata = await active.getAccountInfo(metadataPda(mint), 'confirmed')
  const nftKind = decodeProgrammableMetadata(metadata)
  if (nftKind) return nftKind
  return 'classic'
}

function clusterQuery(endpoint: string): string {
  if (endpoint.includes('devnet')) return '?cluster=devnet'
  if (endpoint.includes('testnet')) return '?cluster=testnet'
  return ''
}

export function solscanTxUrl(signature: string, endpoint = SOL_RPC_ENDPOINT): string {
  return `https://solscan.io/tx/${signature}${clusterQuery(endpoint)}`
}

export function solscanAddressUrl(
  address: PublicKey | string,
  endpoint = SOL_RPC_ENDPOINT,
): string {
  return `https://solscan.io/account/${
    typeof address === 'string' ? address : address.toBase58()
  }${clusterQuery(endpoint)}`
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

function anchorErrorMessage(logs?: string[] | null): string | null {
  if (!logs) return null

  for (let index = logs.length - 1; index >= 0; index -= 1) {
    const markerIndex = logs[index].indexOf('Error Message:')
    if (markerIndex === -1) continue

    const message = logs[index]
      .slice(markerIndex + 'Error Message:'.length)
      .trim()
    return message.endsWith('.') ? message.slice(0, -1) : message
  }

  return null
}

function customInstructionError(
  err: unknown,
): { instructionIndex: number; code: number } | null {
  if (!err || typeof err !== 'object' || !('InstructionError' in err)) {
    return null
  }

  const instructionError = err.InstructionError
  if (
    !Array.isArray(instructionError) ||
    instructionError.length !== 2 ||
    !Number.isInteger(instructionError[0])
  ) {
    return null
  }

  const detail = instructionError[1]
  if (
    !detail ||
    typeof detail !== 'object' ||
    !('Custom' in detail) ||
    !Number.isInteger(detail.Custom)
  ) {
    return null
  }

  return {
    instructionIndex: instructionError[0] as number,
    code: detail.Custom as number,
  }
}

function formatTransactionError(
  err: unknown,
  transaction: Transaction,
  logs?: string[] | null,
): string {
  const loggedMessage = anchorErrorMessage(logs)
  if (loggedMessage) return loggedMessage

  const customError = customInstructionError(err)
  const failedInstruction = customError
    ? transaction.instructions[customError.instructionIndex]
    : undefined
  if (
    customError &&
    failedInstruction?.programId.equals(NFT_GACHA_PROGRAM_ID)
  ) {
    const idlError = NFT_GACHA_IDL.errors.find(
      (candidate) => candidate.code === customError.code,
    )
    if (idlError) return idlError.msg
  }

  const detail = typeof err === 'string' ? err : JSON.stringify(err)
  return `Transaction failed${detail ? `: ${detail}` : ''}`
}

export async function confirmTransactionOrThrow(
  connection: Connection,
  transaction: Transaction,
  strategy: BlockheightBasedTransactionConfirmationStrategy,
): Promise<void> {
  const confirmation = await connection.confirmTransaction(strategy, 'confirmed')
  if (!confirmation.value.err) return

  const logs = await connection
    .getTransaction(strategy.signature, {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    })
    .then((response) => response?.meta?.logMessages)
    .catch(() => null)

  throw new Error(
    formatTransactionError(confirmation.value.err, transaction, logs),
  )
}

function computeBudgetInstruction(): TransactionInstruction {
  return ComputeBudgetProgram.setComputeUnitLimit({
    units: NFT_GACHA_TX_COMPUTE_UNITS,
  })
}

/**
 * Signs with the wallet and submits through our RPC endpoint. Wallets that
 * implement `signAndSendTransaction` (e.g. Phantom) otherwise broadcast
 * through their own RPC, which can reject devnet transactions outright.
 */
export async function signAndSendWalletTransaction(
  wallet: WalletContextState,
  connection: Connection,
  transaction: Transaction,
): Promise<string> {
  if (wallet.signTransaction) {
    const signed = await wallet.signTransaction(transaction)
    return connection.sendRawTransaction(signed.serialize())
  }
  if (!wallet.sendTransaction) {
    throw new Error('Wallet not connected')
  }
  return wallet.sendTransaction(transaction, connection)
}

/**
 * Batch-signs up to ten independent deposit transactions when supported, then
 * submits and confirms them one at a time so partial completion is explicit.
 */
export async function signAndSendWalletTransactionBatch(
  wallet: WalletContextState,
  connection: Connection,
  transactions: Transaction[],
  latest: BlockhashWithExpiryBlockHeight,
): Promise<string[]> {
  if (transactions.length === 0) {
    throw new Error('Select at least one NFT to deposit.')
  }
  if (transactions.length > MAX_DEPOSIT_TRANSACTION_BATCH_SIZE) {
    throw new Error(
      `A deposit batch can contain at most ${MAX_DEPOSIT_TRANSACTION_BATCH_SIZE} transactions.`,
    )
  }

  const signatures: string[] = []
  let confirmed = 0
  try {
    const signedTransactions = wallet.signAllTransactions
      ? await wallet.signAllTransactions(transactions)
      : null
    if (signedTransactions && signedTransactions.length !== transactions.length) {
      throw new Error('Wallet returned an incomplete signed transaction batch.')
    }

    for (let index = 0; index < transactions.length; index += 1) {
      const transaction = transactions[index]
      const signed = signedTransactions?.[index]
      const signature = signed
        ? await connection.sendRawTransaction(signed.serialize())
        : await signAndSendWalletTransaction(wallet, connection, transaction)
      signatures.push(signature)
      await confirmTransactionOrThrow(connection, transaction, {
        signature,
        ...latest,
      })
      confirmed += 1
    }
    return signatures
  } catch (error) {
    if (transactions.length === 1) throw error
    const detail = error instanceof Error ? error.message : String(error)
    throw new Error(
      `Bulk deposit stopped after ${confirmed} of ${transactions.length} transactions confirmed. ${detail}`,
    )
  }
}

async function sendWalletInstructions(
  wallet: WalletContextState,
  connection: Connection,
  instructions: TransactionInstruction[],
): Promise<{ signature: string; explorerUrl: string }> {
  if (!wallet.publicKey || !wallet.sendTransaction) {
    throw new Error('Wallet not connected')
  }

  const latest = await connection.getLatestBlockhash('confirmed')
  const transaction = new Transaction({
    feePayer: wallet.publicKey,
    blockhash: latest.blockhash,
    lastValidBlockHeight: latest.lastValidBlockHeight,
  }).add(computeBudgetInstruction(), ...instructions)

  const simulation = await connection.simulateTransaction(transaction)
  if (simulation.value.err) {
    throw new Error(formatSimulationError(simulation.value.err, simulation.value.logs))
  }

  const signature = await signAndSendWalletTransaction(wallet, connection, transaction)
  await confirmTransactionOrThrow(connection, transaction, {
    signature,
    ...latest,
  })
  return { signature, explorerUrl: solscanTxUrl(signature, connection.rpcEndpoint) }
}

async function sendSignedTransaction(
  transaction: Transaction,
  connection: Connection,
  latest: { blockhash: string; lastValidBlockHeight: number },
): Promise<{ signature: string; explorerUrl: string }> {
  const signature = await connection.sendRawTransaction(transaction.serialize())
  await confirmTransactionOrThrow(connection, transaction, {
    signature,
    ...latest,
  })
  return { signature, explorerUrl: solscanTxUrl(signature, connection.rpcEndpoint) }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function writeU64(value: bigint | number): Buffer {
  const bytes = Buffer.alloc(8)
  bytes.writeBigUInt64LE(BigInt(value))
  return bytes
}

function writeU32(value: number): Buffer {
  const bytes = Buffer.alloc(4)
  bytes.writeUInt32LE(value)
  return bytes
}

function writeU16(value: number): Buffer {
  const bytes = Buffer.alloc(2)
  bytes.writeUInt16LE(value)
  return bytes
}

export function configPda(
  creator: PublicKey,
  nonce: BN | bigint | number | string,
): PublicKey {
  return pda([SEED_CONFIG, creator.toBuffer(), u64Seed(nonce)])
}

export function operatorRecordPda(
  authority: PublicKey,
  ref: GachaConfigRef,
): PublicKey {
  return pda([SEED_OPERATOR, ref.config.toBuffer(), authority.toBuffer()])
}

export function resolveDefaultConfigPda(): PublicKey {
  const configured = process.env.NEXT_PUBLIC_GACHA_CONFIG?.trim() ?? ''
  if (!configured) {
    throw new Error(
      'NEXT_PUBLIC_GACHA_CONFIG is not set; a gacha config public key is required.',
    )
  }
  try {
    return new PublicKey(configured)
  } catch {
    throw new Error(`Invalid configured gacha config public key: ${configured}`)
  }
}

export function resolveDefaultConfigRef(): GachaConfigRef {
  return { config: resolveDefaultConfigPda() }
}

// NOTE: Next.js only inlines literal `process.env.NEXT_PUBLIC_*` member
// expressions into the client bundle, so each env var is read at its call
// site and passed in — never via dynamic `process.env[name]` access.
function parseConfiguredList(
  name: string,
  raw: string | undefined,
): string[] | null {
  const value = raw?.trim()
  if (!value) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch {
    throw new Error(`${name} is not valid JSON: ${value}`)
  }
  if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== 'string')) {
    throw new Error(`${name} must be a JSON array of strings.`)
  }
  return parsed as string[]
}

/** Every configured tenant, in nonce order. Falls back to the single default. */
export function resolveConfigRefs(): GachaConfigRef[] {
  const configured = parseConfiguredList(
    'NEXT_PUBLIC_GACHA_CONFIGS',
    process.env.NEXT_PUBLIC_GACHA_CONFIGS,
  )
  if (!configured?.length) return [resolveDefaultConfigRef()]
  return configured.map((value) => {
    try {
      return { config: new PublicKey(value) }
    } catch {
      throw new Error(`Invalid configured gacha config public key: ${value}`)
    }
  })
}

export interface GachaTenant {
  nonce: string
  ref: GachaConfigRef
}

export function resolveTenants(): GachaTenant[] {
  const refs = resolveConfigRefs()
  const nonces =
    parseConfiguredList(
      'NEXT_PUBLIC_GACHA_NONCES',
      process.env.NEXT_PUBLIC_GACHA_NONCES,
    ) ?? [process.env.NEXT_PUBLIC_GACHA_NONCE?.trim() || '0']
  return refs.map((ref, index) => ({
    nonce: nonces[index] ?? String(index),
    ref,
  }))
}

/**
 * Resolves a client-requested config to one of the configured tenants.
 * Absent → the first tenant; unknown → null (callers reject the request).
 */
export function resolveConfigRefFromRequest(
  requestedConfig: string | null | undefined,
): GachaConfigRef | null {
  const refs = resolveConfigRefs()
  if (!requestedConfig) return refs[0]
  return refs.find((ref) => ref.config.toBase58() === requestedConfig) ?? null
}

export function matchesGachaConfigRequest(
  requestedConfig: string | null | undefined,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): boolean {
  return requestedConfig ? requestedConfig === ref.config.toBase58() : true
}

export function treasuryPda(ref: GachaConfigRef): PublicKey {
  return pda([SEED_TREASURY, ref.config.toBuffer()])
}

export function vaultAuthorityPda(ref: GachaConfigRef): PublicKey {
  return pda([SEED_VAULT, ref.config.toBuffer()])
}

export function bucketPda(tier: number, ref: GachaConfigRef): PublicKey {
  return pda([SEED_BUCKET, ref.config.toBuffer(), Buffer.from([tier])])
}

export function prizeRecordPda(mint: PublicKey, ref: GachaConfigRef): PublicKey {
  return pda([SEED_PRIZE, ref.config.toBuffer(), mint.toBuffer()])
}

export function ticketPda(
  user: PublicKey,
  nonce: BN | bigint | number | string,
  ref: GachaConfigRef,
): PublicKey {
  return pda([SEED_TICKET, ref.config.toBuffer(), user.toBuffer(), u64Seed(nonce)])
}

export function referralProfilePda(user: PublicKey, ref: GachaConfigRef): PublicKey {
  return pda([SEED_REFERRAL, ref.config.toBuffer(), user.toBuffer()])
}

export function hydraCrankPda(ticket: PublicKey): PublicKey {
  return pda([SEED_HYDRA_CRANK, ticket.toBuffer()], HYDRA_PROGRAM_ID)
}

export function programIdentityPda(): PublicKey {
  return pda([SEED_IDENTITY])
}

export function associatedTokenAddress(owner: PublicKey, mint: PublicKey): PublicKey {
  return utils.token.associatedAddress({ owner, mint })
}

export function metadataPda(mint: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from('metadata'), TOKEN_METADATA_PROGRAM_ID.toBuffer(), mint.toBuffer()],
    TOKEN_METADATA_PROGRAM_ID,
  )[0]
}

export function masterEditionPda(mint: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from('metadata'),
      TOKEN_METADATA_PROGRAM_ID.toBuffer(),
      mint.toBuffer(),
      Buffer.from('edition'),
    ],
    TOKEN_METADATA_PROGRAM_ID,
  )[0]
}

export function tokenRecordPda(mint: PublicKey, token: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from('metadata'),
      TOKEN_METADATA_PROGRAM_ID.toBuffer(),
      mint.toBuffer(),
      Buffer.from('token_record'),
      token.toBuffer(),
    ],
    TOKEN_METADATA_PROGRAM_ID,
  )[0]
}

export function deriveProgrammableNftTransferAccounts(
  mint: PublicKey,
  sourceToken: PublicKey,
  destinationToken: PublicKey,
  ruleSet: PublicKey | null = null,
): AccountMeta[] {
  const accounts: AccountMeta[] = [
    { pubkey: TOKEN_METADATA_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: metadataPda(mint), isSigner: false, isWritable: true },
    { pubkey: masterEditionPda(mint), isSigner: false, isWritable: false },
    { pubkey: tokenRecordPda(mint, sourceToken), isSigner: false, isWritable: true },
    {
      pubkey: tokenRecordPda(mint, destinationToken),
      isSigner: false,
      isWritable: true,
    },
    { pubkey: SYSVAR_INSTRUCTIONS_PUBKEY, isSigner: false, isWritable: false },
  ]
  if (ruleSet) {
    accounts.push(
      { pubkey: TOKEN_AUTH_RULES_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: ruleSet, isSigner: false, isWritable: false },
    )
  }
  return accounts
}

/**
 * The admission remaining-accounts for a deposit/buyback. A programmable NFT
 * needs its full pNFT transfer accounts; a classic NFT just needs its metadata
 * PDA so the program can confirm the mint is not programmable.
 */
function deriveAdmissionAccounts(
  mint: PublicKey,
  sourceToken: PublicKey,
  destinationToken: PublicKey,
  nftKind: NftTransferKind,
): AccountMeta[] {
  return isProgrammableNftKind(nftKind)
    ? deriveProgrammableNftTransferAccounts(
        mint,
        sourceToken,
        destinationToken,
        ruleSetForNftTransferKind(nftKind),
      )
    : [{ pubkey: metadataPda(mint), isSigner: false, isWritable: false }]
}

export function deriveInitializeConfigAccounts(
  creator: PublicKey,
  nonce: BN | bigint | number | string,
): InitializeConfigAccounts {
  const config = configPda(creator, nonce)
  const ref = { config }
  return {
    creator,
    config,
    treasury: treasuryPda(ref),
    vaultAuthority: vaultAuthorityPda(ref),
    systemProgram: SystemProgram.programId,
  }
}

export function deriveAddOperatorAccounts(
  admin: PublicKey,
  operator: PublicKey,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): AddOperatorAccounts {
  return {
    admin,
    config: ref.config,
    operatorRecord: operatorRecordPda(operator, ref),
    systemProgram: SystemProgram.programId,
  }
}

export function deriveRemoveOperatorAccounts(
  admin: PublicKey,
  operator: PublicKey,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): RemoveOperatorAccounts {
  return {
    admin,
    config: ref.config,
    operatorRecord: operatorRecordPda(operator, ref),
  }
}

/**
 * Resolves the optional `operatorRecord` account. The admin acts with no record
 * (`null`); any other authority must present the record proving their grant.
 */
function resolveOperatorRecord(
  authority: PublicKey,
  ref: GachaConfigRef,
  asOperator: boolean,
): PublicKey | null {
  return asOperator ? operatorRecordPda(authority, ref) : null
}

export function deriveGrowBucketAccounts(
  authority: PublicKey,
  tier: number,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  asOperator = false,
): GrowBucketAccounts {
  return {
    authority,
    config: ref.config,
    operatorRecord: resolveOperatorRecord(authority, ref, asOperator),
    bucket: bucketPda(tier, ref),
    systemProgram: SystemProgram.programId,
  }
}

export function deriveBucketAdminAccounts(
  admin: PublicKey,
  tier: number,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): BucketAdminAccounts {
  return {
    admin,
    config: ref.config,
    bucket: bucketPda(tier, ref),
    systemProgram: SystemProgram.programId,
  }
}

export function deriveScheduledRefundAccounts(
  ticket: PublicKey,
  ticketAccount: RipTicketAccount,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): ScheduledRefundAccounts {
  return {
    config: ref.config,
    ticket,
    treasury: treasuryPda(ref),
    user: ticketAccount.user,
    systemProgram: SystemProgram.programId,
  }
}

export function deriveUpdateConfigAccounts(
  admin: PublicKey,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  asOperator = false,
): UpdateConfigAccounts {
  return {
    admin,
    config: ref.config,
    operatorRecord: resolveOperatorRecord(admin, ref, asOperator),
  }
}

export function deriveUpdatePrizePriceAccounts(
  authority: PublicKey,
  mint: PublicKey,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  asOperator = false,
): UpdatePrizePriceAccounts {
  return {
    authority,
    config: ref.config,
    operatorRecord: resolveOperatorRecord(authority, ref, asOperator),
    prizeRecord: prizeRecordPda(mint, ref),
  }
}

export function deriveMovePrizeAccounts(
  authority: PublicKey,
  mint: PublicKey,
  fromTier: number,
  newTier: number,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  asOperator = false,
): MovePrizeAccounts {
  return {
    authority,
    config: ref.config,
    operatorRecord: resolveOperatorRecord(authority, ref, asOperator),
    prizeRecord: prizeRecordPda(mint, ref),
    sourceBucket: bucketPda(fromTier, ref),
    destinationBucket: bucketPda(newTier, ref),
  }
}

export function deriveWithdrawTreasuryAccounts(
  admin: PublicKey,
  destination: PublicKey,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): WithdrawTreasuryAccounts {
  return {
    admin,
    config: ref.config,
    treasury: treasuryPda(ref),
    destination,
    systemProgram: SystemProgram.programId,
  }
}

export function deriveOperatorWithdrawTreasuryAccounts(
  authority: PublicKey,
  destination: PublicKey,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  asOperator = false,
): OperatorWithdrawTreasuryAccounts {
  return {
    authority,
    config: ref.config,
    operatorRecord: resolveOperatorRecord(authority, ref, asOperator),
    treasury: treasuryPda(ref),
    destination,
    systemProgram: SystemProgram.programId,
  }
}

export function deriveInitReferralProfileAccounts(
  user: PublicKey,
  ref: GachaConfigRef,
): InitReferralProfileAccounts {
  return {
    user,
    config: ref.config,
    profile: referralProfilePda(user, ref),
    systemProgram: SystemProgram.programId,
  }
}

export function deriveAwardFreeSpinsAccounts(
  authority: PublicKey,
  user: PublicKey,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  asOperator = false,
): AwardFreeSpinsAccounts {
  return {
    authority,
    config: ref.config,
    operatorRecord: resolveOperatorRecord(authority, ref, asOperator),
    user,
    profile: referralProfilePda(user, ref),
    systemProgram: SystemProgram.programId,
  }
}

export function ripStatusName(status: unknown): RipStatusName {
  if (!status || typeof status !== 'object') return 'unknown'
  if ('pending' in status) return 'pending'
  if ('scheduled' in status) return 'scheduled'
  if ('delivered' in status) return 'delivered'
  return 'unknown'
}

function transactionAccountKeys(tx: VersionedTransactionResponse): PublicKey[] {
  const message = tx.transaction.message as MessageWithCompiledInstructions
  return [
    ...(message.staticAccountKeys ?? message.accountKeys ?? []),
    ...(tx.meta?.loadedAddresses?.writable ?? []),
    ...(tx.meta?.loadedAddresses?.readonly ?? []),
  ]
}

function transactionInstructions(
  tx: VersionedTransactionResponse,
): CompiledInstructionLike[] {
  const message = tx.transaction.message as MessageWithCompiledInstructions
  return message.compiledInstructions ?? message.instructions ?? []
}

function instructionAccounts(ix: CompiledInstructionLike): number[] {
  return ix.accountKeyIndexes ?? ix.accounts ?? []
}

export function deliveredRipTicketFromTransaction(
  ticket: PublicKey,
  tx: VersionedTransactionResponse | null,
  expected: {
    user?: PublicKey
    config?: PublicKey
  } = {},
): RipTicketAccount | null {
  if (!tx || tx.meta?.err) return null
  if (
    !tx.meta?.logMessages?.some((log) => log.includes('Instruction: Deliver'))
  ) {
    return null
  }

  const keys = transactionAccountKeys(tx)
  for (const ix of transactionInstructions(tx)) {
    const accounts = instructionAccounts(ix)
    if (!keys[ix.programIdIndex]?.equals(NFT_GACHA_PROGRAM_ID)) continue
    if (!keys[accounts[1]]?.equals(ticket)) continue

    const config = keys[accounts[0]]
    const user = keys[accounts[6]]
    const mint = keys[accounts[7]]
    if (!config || !user || !mint) return null
    if (expected.config && !config.equals(expected.config)) continue
    if (expected.user && !user.equals(expected.user)) continue

    return {
      user,
      nonce: new BN(0),
      paidLamports: new BN(0),
      status: { delivered: {} },
      tier: 0,
      randomness: Array.from({ length: 32 }, () => 0),
      selectedMint: mint,
      crank: SystemProgram.programId,
      createdSlot: new BN(0),
      expirySlot: new BN(0),
      bump: 0,
    }
  }

  return null
}

export async function waitForRipDeliveryBySignature(
  ticket: PublicKey,
  signature: string,
  {
    user,
    config,
    connection = nftGachaConnection,
    timeoutMs = 15_000,
    pollMs = 400,
    wait = (durationMs: number) =>
      new Promise<void>((resolve) => setTimeout(resolve, durationMs)),
    now = Date.now,
  }: {
    user: PublicKey
    config: PublicKey
    connection?: Connection
    timeoutMs?: number
    pollMs?: number
    wait?: (durationMs: number) => Promise<void>
    now?: () => number
  },
): Promise<RipTicketAccount | null> {
  const deadline = now() + timeoutMs

  while (now() < deadline) {
    try {
      const tx = await connection.getTransaction(signature, {
        commitment: 'confirmed',
        maxSupportedTransactionVersion: 0,
      })
      if (tx) {
        return deliveredRipTicketFromTransaction(ticket, tx, { user, config })
      }
    } catch {
      // A confirmed log can precede transaction availability on some RPCs.
    }
    await wait(pollMs)
  }

  return null
}

async function fetchDeliveredRipTicket(
  ticket: PublicKey,
  connection: Connection,
): Promise<RipTicketAccount | null> {
  const signatures = await connection.getSignaturesForAddress(
    ticket,
    { limit: 8 },
    'confirmed',
  )

  for (const info of signatures) {
    if (info.err) continue
    const tx = await connection.getTransaction(info.signature, {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    })
    const delivered = deliveredRipTicketFromTransaction(ticket, tx)
    if (delivered) return delivered
  }

  return null
}

export async function hasRipDeliveryTransaction(
  ticket: PublicKey,
  connection = nftGachaConnection,
): Promise<boolean> {
  return !!(await fetchDeliveredRipTicket(ticket, connection))
}

export async function fetchConfig(
  program = createNftGachaProgram(),
  configKey: PublicKey = resolveDefaultConfigPda(),
): Promise<ConfigAccount> {
  return (await program.account.config.fetch(configKey)) as ConfigAccount
}

/**
 * Number of prizes currently sitting in a tier's bucket; 0 when the bucket
 * does not exist. One cheap account read, used for availability display —
 * never on the rip path itself (`rip` re-checks on-chain).
 */
export async function fetchBucketLen(
  tier: number,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  connection: Connection = nftGachaConnection,
): Promise<number> {
  const account = await connection.getAccountInfo(bucketPda(tier, ref), 'confirmed')
  if (!account || account.data.length < 17) return 0
  return account.data.readUInt32LE(13)
}

export async function fetchPrizeRecord(
  mint: PublicKey,
  program = createNftGachaProgram(),
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): Promise<PrizeRecordAccount> {
  return (await program.account.prizeRecord.fetch(
    prizeRecordPda(mint, ref),
  )) as PrizeRecordAccount
}

/** Current prize records for `mints`, index-aligned; `null` where none exists. */
export async function fetchPrizeRecords(
  mints: PublicKey[],
  program = createNftGachaProgram(),
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): Promise<(PrizeRecordAccount | null)[]> {
  if (mints.length === 0) return []
  return (await program.account.prizeRecord.fetchMultiple(
    mints.map((mint) => prizeRecordPda(mint, ref)),
  )) as (PrizeRecordAccount | null)[]
}

/**
 * Index of `mint` in its tier's inventory bucket, or `null` if it isn't there.
 *
 * Buckets are byte-addressed rather than Anchor accounts, so there's no
 * generated decoder: the layout is an 8-byte discriminator, `tier` (u8), `cap`
 * and `len` (u32 LE), then `len` 64-byte `(mint, ruleSet)` entries.
 *
 * Feeding this to `withdrawPrize` turns the program's O(n) lookup into O(1).
 * The result may go stale the moment a rip settles, which is why it is only a
 * hint on-chain — a wrong index costs a scan, never a failed withdrawal.
 */
export async function fetchBucketIndex(
  mint: PublicKey,
  tier: number,
  program = createNftGachaProgram(),
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): Promise<number | null> {
  const account = await program.provider.connection.getAccountInfo(
    bucketPda(tier, ref),
  )
  if (!account) return null
  const ENTRIES_OFFSET = 17
  const ENTRY_SIZE = 64
  const len = account.data.readUInt32LE(13)
  const needle = mint.toBuffer()
  for (let i = 0; i < len; i++) {
    const at = ENTRIES_OFFSET + i * ENTRY_SIZE
    if (account.data.subarray(at, at + 32).equals(needle)) return i
  }
  return null
}

export async function fetchRipTicket(
  ticket: PublicKey,
  program = createNftGachaProgram(),
): Promise<RipTicketAccount | null> {
  return (await program.account.ripTicket.fetchNullable(ticket)) as
    | RipTicketAccount
    | null
}

export async function fetchReferralProfile(
  user: PublicKey,
  program = createNftGachaProgram(),
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): Promise<ReferralProfileAccount | null> {
  return (await program.account.referralProfile.fetchNullable(
    referralProfilePda(user, ref),
  )) as ReferralProfileAccount | null
}

/**
 * Counts every wallet that has touched this config: a `ReferralProfile` is
 * created on a user's first spin, so one profile means one unique user. The
 * zero-length `dataSlice` makes the RPC return only pubkeys, keeping the
 * call cheap at any user count.
 */
export async function countReferralProfiles(
  connection: Connection,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): Promise<number> {
  const accounts = await connection.getProgramAccounts(NFT_GACHA_PROGRAM_ID, {
    commitment: 'confirmed',
    dataSlice: { offset: 0, length: 0 },
    filters: [
      { memcmp: { offset: 0, bytes: REFERRAL_PROFILE_DISCRIMINATOR } },
      { memcmp: { offset: 8, bytes: ref.config.toBase58() } },
    ],
  })
  return accounts.length
}

export interface FreeSpinLiability {
  /** Granted free spins not yet redeemed, summed across every profile. */
  freeSpins: BN
  /** Wallets currently holding at least one unredeemed free spin. */
  holders: number
}

/**
 * Sums every unredeemed `free_spins` balance for this config. Grants are
 * admin-set balances on `ReferralProfile`, so the whole outstanding
 * liability lives on-chain — no history scan needed.
 */
export async function fetchFreeSpinLiability(
  program: Program<NftGacha>,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): Promise<FreeSpinLiability> {
  const accounts = await program.account.referralProfile.all([
    { memcmp: { offset: 8, bytes: ref.config.toBase58() } },
  ])
  let freeSpins = new BN(0)
  let holders = 0
  for (const { account } of accounts) {
    const profile = account as ReferralProfileAccount
    if (profile.freeSpins.isZero()) continue
    freeSpins = freeSpins.add(profile.freeSpins)
    holders += 1
  }
  return { freeSpins, holders }
}

async function scanReferralProfiles(
  program: Program<NftGacha>,
  ref: GachaConfigRef,
): Promise<ReferralLeaderboardEntry[]> {
  const accounts = await program.account.referralProfile.all([
    { memcmp: { offset: 8, bytes: ref.config.toBase58() } },
  ])
  return accounts.map(
    ({ publicKey, account }: { publicKey: PublicKey; account: unknown }) => {
      const profile = account as ReferralProfileAccount
      return {
        profile: publicKey,
        profiles: [publicKey],
        user: profile.user,
        totalPoints: profile.ownPoints.add(profile.referralPoints),
        ownPoints: profile.ownPoints,
        referralPoints: profile.referralPoints,
        ownSpins: profile.ownSpins,
        referredSpins: profile.referredSpins,
      }
    },
  )
}

function compareLeaderboardEntries(
  a: ReferralLeaderboardEntry,
  b: ReferralLeaderboardEntry,
): number {
  return (
    b.totalPoints.cmp(a.totalPoints) ||
    b.referralPoints.cmp(a.referralPoints) ||
    b.ownPoints.cmp(a.ownPoints) ||
    a.user.toBase58().localeCompare(b.user.toBase58())
  )
}

/** Sums per-tenant profile rows into one entry per user. Pure; unit-tested. */
export function mergeReferralLeaderboards(
  entries: ReferralLeaderboardEntry[],
): ReferralLeaderboardEntry[] {
  const byUser = new Map<string, ReferralLeaderboardEntry>()
  for (const entry of entries) {
    const key = entry.user.toBase58()
    const current = byUser.get(key)
    if (!current) {
      byUser.set(key, { ...entry, profiles: [...entry.profiles] })
      continue
    }
    current.profiles.push(...entry.profiles)
    current.totalPoints = current.totalPoints.add(entry.totalPoints)
    current.ownPoints = current.ownPoints.add(entry.ownPoints)
    current.referralPoints = current.referralPoints.add(entry.referralPoints)
    current.ownSpins = current.ownSpins.add(entry.ownSpins)
    current.referredSpins = current.referredSpins.add(entry.referredSpins)
  }
  return [...byUser.values()].sort(compareLeaderboardEntries)
}

export async function fetchReferralLeaderboard(
  program = createNftGachaProgram(),
  limit = 20,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): Promise<ReferralLeaderboardEntry[]> {
  const entries = await scanReferralProfiles(program, ref)
  return entries.sort(compareLeaderboardEntries).slice(0, limit)
}

export async function fetchAggregatedReferralLeaderboard(
  program = createNftGachaProgram(),
  limit: number | null = 20,
  refs: GachaConfigRef[] = resolveConfigRefs(),
): Promise<ReferralLeaderboardEntry[]> {
  const perConfig = await Promise.all(
    refs.map((ref) => scanReferralProfiles(program, ref)),
  )
  const merged = mergeReferralLeaderboards(perConfig.flat())
  return limit === null ? merged : merged.slice(0, limit)
}

export async function fetchReferralProfiles(
  user: PublicKey,
  program = createNftGachaProgram(),
  refs: GachaConfigRef[] = resolveConfigRefs(),
): Promise<(ReferralProfileAccount | null)[]> {
  const addresses = refs.map((ref) => referralProfilePda(user, ref))
  return (await program.account.referralProfile.fetchMultiple(addresses)) as (
    | ReferralProfileAccount
    | null
  )[]
}

async function userHoldsPrize(
  connection: Connection,
  user: PublicKey,
  mint: PublicKey,
): Promise<boolean> {
  try {
    const balance = await connection.getTokenAccountBalance(
      associatedTokenAddress(user, mint),
      'confirmed',
    )
    return balance.value.amount === '1'
  } catch {
    return false
  }
}

async function prizeReadyForBuyback(
  program: Program<NftGacha>,
  connection: Connection,
  user: PublicKey,
  mint: PublicKey,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): Promise<boolean> {
  const [prize, hasPrize] = await Promise.all([
    fetchPrizeRecord(mint, program, ref).catch(() => null),
    userHoldsPrize(connection, user, mint),
  ])
  return !!prize && !prize.inPool && hasPrize
}

async function waitForPrizeReadyForBuyback(
  program: Program<NftGacha>,
  connection: Connection,
  user: PublicKey,
  mint: PublicKey,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  timeoutMs = 15_000,
  pollMs = 1_000,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await prizeReadyForBuyback(program, connection, user, mint, ref)) return true
    await sleep(pollMs)
  }
  return prizeReadyForBuyback(program, connection, user, mint, ref)
}

export function deriveRipAccounts(
  payer: PublicKey,
  config: Pick<ConfigAccount, 'vrfOracleQueue'>,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  ticketNonce: BN = randomTicketNonce(),
): RipAccounts {
  const ticket = ticketPda(payer, ticketNonce, ref)
  return {
    payer,
    config: ref.config,
    treasury: treasuryPda(ref),
    ticket,
    oracleQueue: config.vrfOracleQueue,
    bucketCommon: bucketPda(TIER_COMMON, ref),
    bucketRare: bucketPda(TIER_RARE, ref),
    bucketEpic: bucketPda(TIER_EPIC, ref),
    bucketLegendary: bucketPda(TIER_LEGENDARY, ref),
    crank: hydraCrankPda(ticket),
    hydraProgram: HYDRA_PROGRAM_ID,
    programIdentity: programIdentityPda(),
    vrfProgram: VRF_PROGRAM_ID,
    slotHashes: SLOT_HASHES_PUBKEY,
    systemProgram: SystemProgram.programId,
  }
}

export function deriveRipReferralAccounts(
  user: PublicKey,
  profile: ReferralProfileAccount | null,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  newProfileReferrer?: PublicKey | null,
): AccountMeta[] {
  if (profile && profile.user.equals(user) && profile.config.equals(ref.config)) {
    const accounts: AccountMeta[] = [
      {
        pubkey: referralProfilePda(user, ref),
        isSigner: false,
        isWritable: true,
      },
    ]
    const referrerProfile =
      profile.referrerProfile ??
      (profile.referrer ? referralProfilePda(profile.referrer, ref) : null)
    if (referrerProfile) {
      accounts.push({
        pubkey: referrerProfile,
        isSigner: false,
        isWritable: true,
      })
    }
    return accounts
  }

  // `undefined` means no profile will exist when `rip` executes. `null` means
  // an init instruction without a referrer precedes it in the same transaction.
  if (newProfileReferrer === undefined) return []

  const accounts: AccountMeta[] = [
    {
      pubkey: referralProfilePda(user, ref),
      isSigner: false,
      isWritable: true,
    },
  ]
  if (newProfileReferrer) {
    accounts.push({
      pubkey: referralProfilePda(newProfileReferrer, ref),
      isSigner: false,
      isWritable: true,
    })
  }
  return accounts
}

export function deriveBuybackAccounts(
  user: PublicKey,
  mint: PublicKey,
  tier: number,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): BuybackAccounts {
  const vaultAuthority = vaultAuthorityPda(ref)
  return {
    user,
    config: ref.config,
    mint,
    userAta: associatedTokenAddress(user, mint),
    vaultAuthority,
    vaultAta: associatedTokenAddress(vaultAuthority, mint),
    prizeRecord: prizeRecordPda(mint, ref),
    bucket: bucketPda(tier, ref),
    treasury: treasuryPda(ref),
    tokenProgram: TOKEN_PROGRAM_ID,
    associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
    systemProgram: SystemProgram.programId,
  }
}

export function deriveDeliverAccounts(
  ticket: PublicKey,
  ticketAccount: Pick<RipTicketAccount, 'user' | 'selectedMint'>,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): DeliverAccounts {
  const mint = ticketAccount.selectedMint
  const vaultAuthority = vaultAuthorityPda(ref)
  return {
    config: ref.config,
    ticket,
    prizeRecord: prizeRecordPda(mint, ref),
    vaultAuthority,
    vaultAta: associatedTokenAddress(vaultAuthority, mint),
    userAta: associatedTokenAddress(ticketAccount.user, mint),
    user: ticketAccount.user,
    mint,
    treasury: treasuryPda(ref),
    tokenProgram: TOKEN_PROGRAM_ID,
    associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
    systemProgram: SystemProgram.programId,
    instructions: SYSVAR_INSTRUCTIONS_PUBKEY,
  }
}

export function deriveDepositPrizeAccounts(
  authority: PublicKey,
  mint: PublicKey,
  tier: number,
  authorityAta = associatedTokenAddress(authority, mint),
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  asOperator = false,
): DepositPrizeAccounts {
  const vaultAuthority = vaultAuthorityPda(ref)
  return {
    authority,
    config: ref.config,
    operatorRecord: resolveOperatorRecord(authority, ref, asOperator),
    mint,
    authorityAta,
    vaultAuthority,
    vaultAta: associatedTokenAddress(vaultAuthority, mint),
    prizeRecord: prizeRecordPda(mint, ref),
    bucket: bucketPda(tier, ref),
    tokenProgram: TOKEN_PROGRAM_ID,
    associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
    systemProgram: SystemProgram.programId,
  }
}

export function deriveWithdrawPrizeAccounts(
  authority: PublicKey,
  mint: PublicKey,
  tier: number,
  destinationAta = associatedTokenAddress(authority, mint),
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  asOperator = false,
): WithdrawPrizeAccounts {
  const vaultAuthority = vaultAuthorityPda(ref)
  return {
    authority,
    config: ref.config,
    operatorRecord: resolveOperatorRecord(authority, ref, asOperator),
    mint,
    vaultAuthority,
    vaultAta: associatedTokenAddress(vaultAuthority, mint),
    destinationAta,
    prizeRecord: prizeRecordPda(mint, ref),
    bucket: bucketPda(tier, ref),
    treasury: treasuryPda(ref),
    tokenProgram: TOKEN_PROGRAM_ID,
    associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
    systemProgram: SystemProgram.programId,
  }
}

export async function buildInitializeConfigInstruction(
  program: Program<NftGacha>,
  creator: PublicKey,
  nonce: BN | bigint | number | string,
  args: InitializeGachaArgs,
): Promise<{
  instruction: TransactionInstruction
  accounts: InitializeConfigAccounts
  config: PublicKey
}> {
  const accounts = deriveInitializeConfigAccounts(creator, nonce)
  // The generated IDL types don't carry `initializeConfig`'s arg shape through `methods`.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const instruction = await (program.methods as any)
    .initializeConfig(asBn(nonce), args)
    .accountsStrict(accounts)
    .instruction()
  return { instruction, accounts, config: accounts.config }
}

export async function buildInitBucketInstruction(
  program: Program<NftGacha>,
  admin: PublicKey,
  tier: number,
  ref?: GachaConfigRef,
): Promise<{ instruction: TransactionInstruction; accounts: BucketAdminAccounts }> {
  const accounts = deriveBucketAdminAccounts(admin, tier, ref)
  const instruction = await program.methods
    .initBucket(tier)
    .accountsStrict(accounts)
    .instruction()
  return { instruction, accounts }
}

export async function buildGrowBucketInstruction(
  program: Program<NftGacha>,
  authority: PublicKey,
  tier: number,
  ref?: GachaConfigRef,
  asOperator = false,
): Promise<{ instruction: TransactionInstruction; accounts: GrowBucketAccounts }> {
  const accounts = deriveGrowBucketAccounts(authority, tier, ref, asOperator)
  const instruction = await program.methods
    .growBucket(tier)
    .accountsStrict(accounts)
    .instruction()
  return { instruction, accounts }
}

export async function buildAddOperatorInstruction(
  program: Program<NftGacha>,
  admin: PublicKey,
  operator: PublicKey,
  ref?: GachaConfigRef,
): Promise<{ instruction: TransactionInstruction; accounts: AddOperatorAccounts }> {
  const accounts = deriveAddOperatorAccounts(admin, operator, ref)
  const instruction = await program.methods
    .addOperator(operator)
    .accountsStrict(accounts)
    .instruction()
  return { instruction, accounts }
}

export async function buildRemoveOperatorInstruction(
  program: Program<NftGacha>,
  admin: PublicKey,
  operator: PublicKey,
  ref?: GachaConfigRef,
): Promise<{ instruction: TransactionInstruction; accounts: RemoveOperatorAccounts }> {
  const accounts = deriveRemoveOperatorAccounts(admin, operator, ref)
  const instruction = await program.methods
    .removeOperator()
    .accountsStrict(accounts)
    .instruction()
  return { instruction, accounts }
}

export async function buildSetPausedInstruction(
  program: Program<NftGacha>,
  authority: PublicKey,
  paused: boolean,
  ref?: GachaConfigRef,
  asOperator = false,
): Promise<{ instruction: TransactionInstruction; accounts: UpdateConfigAccounts }> {
  const accounts = deriveUpdateConfigAccounts(authority, ref, asOperator)
  const instruction = await program.methods
    .setPaused(paused)
    .accountsStrict(accounts)
    .instruction()
  return { instruction, accounts }
}

export async function buildSetBuybackInstruction(
  program: Program<NftGacha>,
  authority: PublicKey,
  buybackBps: number,
  buybackPaused: boolean,
  ref?: GachaConfigRef,
  asOperator = false,
): Promise<{ instruction: TransactionInstruction; accounts: UpdateConfigAccounts }> {
  const accounts = deriveUpdateConfigAccounts(authority, ref, asOperator)
  const instruction = await program.methods
    .setBuyback(buybackBps, buybackPaused)
    .accountsStrict(accounts)
    .instruction()
  return { instruction, accounts }
}

export async function buildUpdateConfigInstruction(
  program: Program<NftGacha>,
  admin: PublicKey,
  updates: ConfigUpdate[],
  ref?: GachaConfigRef,
  asOperator = false,
): Promise<{ instruction: TransactionInstruction; accounts: UpdateConfigAccounts }> {
  const accounts = deriveUpdateConfigAccounts(admin, ref, asOperator)
  const instruction = await program.methods
    .updateConfig(updates)
    .accountsStrict(accounts)
    .instruction()
  return { instruction, accounts }
}

export async function buildUpdatePrizePriceInstruction(
  program: Program<NftGacha>,
  authority: PublicKey,
  mint: PublicKey,
  referencePrice: BN,
  ref?: GachaConfigRef,
  asOperator = false,
): Promise<{
  instruction: TransactionInstruction
  accounts: UpdatePrizePriceAccounts
}> {
  const accounts = deriveUpdatePrizePriceAccounts(authority, mint, ref, asOperator)
  const instruction = await program.methods
    .updatePrizePrice(referencePrice)
    .accountsStrict(accounts)
    .instruction()
  return { instruction, accounts }
}

/**
 * Re-tier a pooled prize in place: the NFT stays in the vault, only the
 * bucket entry and the prize record's tier move.
 */
export async function buildMovePrizeInstruction(
  program: Program<NftGacha>,
  authority: PublicKey,
  mint: PublicKey,
  fromTier: number,
  newTier: number,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  asOperator = false,
  /** Untrusted hint; see {@link fetchBucketIndex}. `null` makes the program scan. */
  bucketIndex: number | null = null,
): Promise<{ instruction: TransactionInstruction; accounts: MovePrizeAccounts }> {
  const accounts = deriveMovePrizeAccounts(
    authority,
    mint,
    fromTier,
    newTier,
    ref,
    asOperator,
  )
  const instruction = await program.methods
    .movePrize(newTier, bucketIndex)
    .accountsStrict(accounts)
    .instruction()
  return { instruction, accounts }
}

export async function buildWithdrawTreasuryInstruction(
  program: Program<NftGacha>,
  admin: PublicKey,
  destination: PublicKey,
  lamports: BN,
  ref?: GachaConfigRef,
): Promise<{
  instruction: TransactionInstruction
  accounts: WithdrawTreasuryAccounts
}> {
  const accounts = deriveWithdrawTreasuryAccounts(admin, destination, ref)
  const instruction = await program.methods
    .withdrawTreasury(lamports)
    .accountsStrict(accounts)
    .instruction()
  return { instruction, accounts }
}

export async function buildOperatorWithdrawTreasuryInstruction(
  program: Program<NftGacha>,
  authority: PublicKey,
  destination: PublicKey,
  lamports: BN,
  ref?: GachaConfigRef,
  asOperator = false,
): Promise<{
  instruction: TransactionInstruction
  accounts: OperatorWithdrawTreasuryAccounts
}> {
  const accounts = deriveOperatorWithdrawTreasuryAccounts(
    authority,
    destination,
    ref,
    asOperator,
  )
  const instruction = await program.methods
    .operatorWithdrawTreasury(lamports)
    .accountsStrict(accounts)
    .instruction()
  return { instruction, accounts }
}

export async function buildInitReferralProfileInstruction(
  program: Program<NftGacha>,
  user: PublicKey,
  referrer?: PublicKey | null,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): Promise<{
  instruction: TransactionInstruction
  accounts: InitReferralProfileAccounts
}> {
  const accounts = deriveInitReferralProfileAccounts(user, ref)
  const builder = program.methods
    .initReferralProfile(referrer ?? null)
    .accountsStrict(accounts)
  if (referrer) {
    builder.remainingAccounts([
      {
        pubkey: referralProfilePda(referrer, ref),
        isSigner: false,
        isWritable: false,
      },
    ])
  }
  const instruction = await builder.instruction()
  return { instruction, accounts }
}

async function prepareReferralProfileSetup(
  program: Program<NftGacha>,
  user: PublicKey,
  referrer: PublicKey | null | undefined,
  ref: GachaConfigRef,
): Promise<{
  profile: ReferralProfileAccount | null
  instruction: TransactionInstruction | null
  rentLamports: number
}> {
  const profile = await fetchReferralProfile(user, program, ref)
  if (profile) return { profile, instruction: null, rentLamports: 0 }

  const { instruction } = await buildInitReferralProfileInstruction(
    program,
    user,
    referrer,
    ref,
  )
  return {
    profile: null,
    instruction,
    rentLamports: REFERRAL_PROFILE_RENT_LAMPORTS,
  }
}

/**
 * How many `award_free_spins` instructions fit one legacy transaction next to
 * the compute-budget instruction: measured 1,192 bytes at 10 awards with an
 * operator signer (the larger mode) against the 1,232-byte packet limit; an
 * 11th award overflows. Pinned by a serialization test in program.test.ts.
 */
export const MAX_FREE_SPIN_AWARDS_PER_TX = 10

/**
 * How many `update_prize_price` instructions fit one legacy transaction next
 * to the compute-budget instruction: measured 1,205 bytes at 17 updates with
 * an operator signer (the larger mode) against the 1,232-byte packet limit;
 * an 18th update overflows. Pinned by a serialization test in program.test.ts.
 */
export const MAX_PRICE_UPDATES_PER_TX = 17

export interface PreparedRipTransaction {
  instructions: TransactionInstruction[]
  accounts: RipAccounts
  referralProfile: ReferralProfileAccount | null
  createsReferralProfile: boolean
  referralProfileRentLamports: number
}

/**
 * Builds the referral-aware instruction sequence used by every user rip.
 *
 * Keeping profile discovery, optional initialization, and Rip remaining
 * accounts together prevents scripts from accidentally bypassing points.
 */
export async function prepareRipTransaction(
  program: Program<NftGacha>,
  payer: PublicKey,
  config: ConfigAccount,
  clientSeed: number[],
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  referrer?: PublicKey | null,
): Promise<PreparedRipTransaction> {
  const referralSetup = await prepareReferralProfileSetup(
    program,
    payer,
    referrer,
    ref,
  )
  const { instruction, accounts } = await buildRipInstruction(
    program,
    payer,
    config,
    clientSeed,
    referralSetup.profile,
    ref,
    referralSetup.instruction ? (referrer ?? null) : undefined,
  )

  return {
    instructions: [
      ...(referralSetup.instruction ? [referralSetup.instruction] : []),
      instruction,
    ],
    accounts,
    referralProfile: referralSetup.profile,
    createsReferralProfile: referralSetup.instruction !== null,
    referralProfileRentLamports: referralSetup.rentLamports,
  }
}

export async function buildAwardFreeSpinsInstruction(
  program: Program<NftGacha>,
  authority: PublicKey,
  user: PublicKey,
  count: BN,
  ref?: GachaConfigRef,
  asOperator = false,
): Promise<{
  instruction: TransactionInstruction
  accounts: AwardFreeSpinsAccounts
}> {
  const accounts = deriveAwardFreeSpinsAccounts(authority, user, ref, asOperator)
  const instruction = await program.methods
    .awardFreeSpins(count)
    .accountsStrict(accounts)
    .instruction()
  return { instruction, accounts }
}

export async function buildRipInstruction(
  program: Program<NftGacha>,
  payer: PublicKey,
  config: ConfigAccount,
  clientSeed: number[],
  referralProfile?: ReferralProfileAccount | null,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  newProfileReferrer?: PublicKey | null,
  ticketNonce: BN = randomTicketNonce(),
): Promise<{ instruction: TransactionInstruction; accounts: RipAccounts }> {
  if (clientSeed.length !== 32) {
    throw new Error('client_seed must be 32 bytes')
  }

  const accounts = deriveRipAccounts(payer, config, ref, ticketNonce)
  const builder = program.methods
    .rip(clientSeed, ticketNonce)
    .accountsStrict(accounts)
  builder.remainingAccounts(
    deriveRipReferralAccounts(
      payer,
      referralProfile ?? null,
      ref,
      newProfileReferrer,
    ),
  )
  const instruction = await builder.instruction()
  return { instruction, accounts }
}

export async function buildBuybackInstructionForTier(
  program: Program<NftGacha>,
  user: PublicKey,
  mint: PublicKey,
  tier: number,
  nftKind: NftTransferKind = 'classic',
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): Promise<{ instruction: TransactionInstruction; accounts: BuybackAccounts }> {
  const accounts = deriveBuybackAccounts(user, mint, tier, ref)
  const builder = program.methods
    .buyback()
    .accountsStrict(accounts)
    .remainingAccounts(
      deriveAdmissionAccounts(mint, accounts.userAta, accounts.vaultAta, nftKind),
    )
  const instruction = await builder.instruction()
  return { instruction, accounts }
}

export function buildHydraTriggerInstruction(
  crank: PublicKey,
  cranker: PublicKey,
): TransactionInstruction {
  return new TransactionInstruction({
    programId: HYDRA_PROGRAM_ID,
    keys: [
      { pubkey: crank, isSigner: false, isWritable: true },
      { pubkey: cranker, isSigner: true, isWritable: true },
      { pubkey: SYSVAR_INSTRUCTIONS_PUBKEY, isSigner: false, isWritable: false },
    ],
    data: Buffer.from([1]),
  })
}

export function buildHydraCreateInstruction(
  payer: PublicKey,
  ticket: PublicKey,
  crank: PublicKey,
  scheduledInstruction: TransactionInstruction,
  startSlot: bigint | number,
): TransactionInstruction {
  const data = Buffer.concat([
    Buffer.from([0]),
    ticket.toBuffer(),
    Buffer.alloc(32),
    writeU64(startSlot),
    writeU64(0),
    writeU64(1),
    writeU64(0),
    writeU32(HYDRA_CREATE_CU_LIMIT),
    Buffer.from([scheduledInstruction.keys.length]),
    writeU16(scheduledInstruction.data.length),
    scheduledInstruction.programId.toBuffer(),
    ...scheduledInstruction.keys.map((meta) =>
      Buffer.concat([
        Buffer.from([meta.isWritable ? HYDRA_META_WRITABLE : 0]),
        meta.pubkey.toBuffer(),
      ]),
    ),
    Buffer.from(scheduledInstruction.data),
  ])

  return new TransactionInstruction({
    programId: HYDRA_PROGRAM_ID,
    keys: [
      { pubkey: payer, isSigner: true, isWritable: true },
      { pubkey: crank, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  })
}

export function scheduledInstructionFromHydraCrankData(
  data: Buffer | Uint8Array,
): TransactionInstruction {
  const bytes = Buffer.from(data)
  if (bytes.length < HYDRA_CRANK_HEADER_SIZE) {
    throw new Error('Malformed Hydra crank account.')
  }

  const regionLen = bytes.readUInt16LE(HYDRA_CRANK_REGION_LEN_OFFSET)
  const regionStart = HYDRA_CRANK_HEADER_SIZE
  const regionEnd = regionStart + regionLen
  if (regionLen < 2 || bytes.length < regionEnd) {
    throw new Error('Malformed Hydra crank account.')
  }

  const region = bytes.subarray(regionStart, regionEnd)
  const accountCount = region.readUInt16LE(0)
  const metasEnd = 2 + accountCount * HYDRA_SERIALIZED_META_SIZE
  const programIdEnd = metasEnd + 32
  const dataLenEnd = programIdEnd + 2
  if (region.length < dataLenEnd) {
    throw new Error('Malformed Hydra crank account.')
  }

  const keys = Array.from({ length: accountCount }, (_, index) => {
    const offset = 2 + index * HYDRA_SERIALIZED_META_SIZE
    const flags = region[offset]
    return {
      pubkey: new PublicKey(region.subarray(offset + 1, offset + 33)),
      isSigner: (flags & HYDRA_META_SIGNER) !== 0,
      isWritable: (flags & HYDRA_META_WRITABLE) !== 0,
    }
  })
  const programId = new PublicKey(region.subarray(metasEnd, programIdEnd))
  const instructionDataLen = region.readUInt16LE(programIdEnd)
  const instructionDataStart = dataLenEnd
  const instructionDataEnd = instructionDataStart + instructionDataLen
  if (region.length < instructionDataEnd) {
    throw new Error('Malformed Hydra crank account.')
  }

  return new TransactionInstruction({
    programId,
    keys,
    data: region.subarray(instructionDataStart, instructionDataEnd),
  })
}

export async function buildDeliverInstruction(
  program: Program<NftGacha>,
  ticket: PublicKey,
  ticketAccount: Pick<RipTicketAccount, 'user' | 'selectedMint'>,
  nftKind: NftTransferKind = 'classic',
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): Promise<{ instruction: TransactionInstruction; accounts: DeliverAccounts }> {
  const mint = ticketAccount.selectedMint
  const accounts = deriveDeliverAccounts(ticket, ticketAccount, ref)
  const builder = program.methods
    .deliver()
    .accountsStrict(accounts)
  if (isProgrammableNftKind(nftKind)) {
    builder.remainingAccounts(
      deriveProgrammableNftTransferAccounts(
        mint,
        accounts.vaultAta,
        accounts.userAta,
        ruleSetForNftTransferKind(nftKind),
      ),
    )
  }
  const instruction = await builder.instruction()
  return { instruction, accounts }
}

export async function buildBuybackInstruction(
  program: Program<NftGacha>,
  user: PublicKey,
  mint: PublicKey,
  nftKind: NftTransferKind = 'classic',
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): Promise<{ instruction: TransactionInstruction; accounts: BuybackAccounts }> {
  const prize = await fetchPrizeRecord(mint, program, ref)
  return buildBuybackInstructionForTier(
    program,
    user,
    mint,
    prize.tier,
    nftKind,
    ref,
  )
}

export async function buildDepositPrizeInstruction(
  program: Program<NftGacha>,
  authority: PublicKey,
  mint: PublicKey,
  tier: number,
  referencePrice: BN,
  rarityRank: number,
  authorityAta?: PublicKey,
  nftKind: NftTransferKind = 'classic',
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  asOperator = false,
): Promise<{ instruction: TransactionInstruction; accounts: DepositPrizeAccounts }> {
  const accounts = deriveDepositPrizeAccounts(
    authority,
    mint,
    tier,
    authorityAta,
    ref,
    asOperator,
  )
  const builder = program.methods
    .depositPrize(tier, referencePrice, rarityRank)
    .accountsStrict(accounts)
    .remainingAccounts(
      deriveAdmissionAccounts(mint, accounts.authorityAta, accounts.vaultAta, nftKind),
    )
  const instruction = await builder.instruction()
  return { instruction, accounts }
}

export async function buildWithdrawPrizeInstruction(
  program: Program<NftGacha>,
  authority: PublicKey,
  mint: PublicKey,
  tier: number,
  destinationAta?: PublicKey,
  nftKind: NftTransferKind = 'classic',
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  asOperator = false,
  /** Untrusted hint; see {@link fetchBucketIndex}. `null` makes the program scan. */
  bucketIndex: number | null = null,
): Promise<{ instruction: TransactionInstruction; accounts: WithdrawPrizeAccounts }> {
  const accounts = deriveWithdrawPrizeAccounts(
    authority,
    mint,
    tier,
    destinationAta,
    ref,
    asOperator,
  )
  const builder = program.methods
    .withdrawPrize(bucketIndex)
    .accountsStrict(accounts)
  if (isProgrammableNftKind(nftKind)) {
    builder.remainingAccounts(
      deriveProgrammableNftTransferAccounts(
        mint,
        accounts.vaultAta,
        accounts.destinationAta,
        ruleSetForNftTransferKind(nftKind),
      ),
    )
  }
  const instruction = await builder.instruction()
  return { instruction, accounts }
}

export async function buildRecoverScheduledRefundInstruction(
  program: Program<NftGacha>,
  ticket: PublicKey,
  ticketAccount: RipTicketAccount,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): Promise<{
  instruction: TransactionInstruction
  accounts: ScheduledRefundAccounts
}> {
  if (
    !ticketAccount.status ||
    typeof ticketAccount.status !== 'object' ||
    !('scheduled' in ticketAccount.status)
  ) {
    throw new Error('Only a scheduled ticket can use this refund path.')
  }
  if (!ticket.equals(ticketPda(ticketAccount.user, ticketAccount.nonce, ref))) {
    throw new Error('Rip ticket does not belong to the active gacha config.')
  }
  const accounts = deriveScheduledRefundAccounts(ticket, ticketAccount, ref)
  const instruction = await program.methods
    .refund()
    .accountsStrict(accounts)
    .remainingAccounts([
      {
        pubkey: prizeRecordPda(ticketAccount.selectedMint, ref),
        isSigner: false,
        isWritable: true,
      },
      { pubkey: ticketAccount.crank, isSigner: false, isWritable: true },
      { pubkey: HYDRA_PROGRAM_ID, isSigner: false, isWritable: false },
    ])
    .instruction()
  return { instruction, accounts }
}

// Non-price lamports a rip costs the payer — ticket rent (~0.0021 SOL), the
// VRF request fee, and the transaction fee, measured at ~0.0026 SOL end to
// end — padded with headroom for priority fees.
const RIP_FEE_BUFFER_LAMPORTS = 4_000_000

function formatSolAmount(lamports: BN): string {
  return (Number(lamports.toString()) / LAMPORTS_PER_SOL).toLocaleString(
    'en-US',
    { maximumFractionDigits: 4 },
  )
}

export async function sendRipTransaction(
  wallet: WalletContextState,
  connection = nftGachaConnection,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  referrer?: PublicKey | null,
  lifecycle: TransactionSubmissionLifecycle<RipTxResult> = {},
): Promise<RipTxResult> {
  if (!wallet.publicKey || !wallet.sendTransaction) {
    throw new Error('Wallet not connected')
  }

  const program = createNftGachaProgram(connection)
  const config = await fetchConfig(program, ref.config)
  if (config.paused) throw new Error('Gacha is paused')
  if (config.totalInventory.lte(config.inFlight)) {
    throw new Error('Gacha inventory is empty')
  }

  const clientSeed = getClientSeed()
  const prepared = await prepareRipTransaction(
    program,
    wallet.publicKey,
    config,
    clientSeed,
    ref,
    referrer,
  )

  const hasFreeSpin =
    !!prepared.referralProfile &&
    prepared.referralProfile.freeSpins.gt(new BN(0))
  const paidLamports = hasFreeSpin ? new BN(0) : config.priceLamports
  const balance = new BN(
    await connection.getBalance(wallet.publicKey, 'confirmed'),
  )
  const setupAndFeeLamports = new BN(
    RIP_FEE_BUFFER_LAMPORTS + prepared.referralProfileRentLamports,
  )
  if (balance.lt(paidLamports.add(setupAndFeeLamports))) {
    const fees = formatSolAmount(setupAndFeeLamports)
    const held = formatSolAmount(balance)
    const oneTimeSetup = prepared.createsReferralProfile
      ? `, including ${formatSolAmount(new BN(prepared.referralProfileRentLamports))} SOL of one-time account creation cost`
      : ''
    throw new Error(
      hasFreeSpin
        ? `Not enough SOL to use your free spin: it needs ~${fees} SOL for network and account costs${oneTimeSetup}, but your wallet holds ${held} SOL.`
        : `Not enough SOL to rip: a pack costs ${formatSolAmount(config.priceLamports)} SOL plus ~${fees} SOL in network and account costs${oneTimeSetup}, but your wallet holds ${held} SOL.`,
    )
  }

  const latest = await connection.getLatestBlockhash('confirmed')
  const transaction = new Transaction({
    feePayer: wallet.publicKey,
    blockhash: latest.blockhash,
    lastValidBlockHeight: latest.lastValidBlockHeight,
  }).add(
    computeBudgetInstruction(),
    ...prepared.instructions,
  )

  const signature = await signAndSendWalletTransaction(wallet, connection, transaction)
  const result: RipTxResult = {
    signature,
    explorerUrl: solscanTxUrl(signature, connection.rpcEndpoint),
    ticket: prepared.accounts.ticket,
    crank: prepared.accounts.crank,
    clientSeed,
    priceLamports: config.priceLamports,
    paidLamports,
  }
  return confirmSubmittedTransaction(result, lifecycle, () =>
    confirmTransactionOrThrow(connection, transaction, {
      signature,
      ...latest,
    }),
  )
}

/** Each init references 3-4 unique keys; 6 stay well inside the 1232-byte packet. */
export const MAX_PROFILE_INITS_PER_TX = 6

/**
 * Initializes the user's referral profile on every initialized tenant that
 * lacks one; `null` when none is missing. Referrers link per tenant and only
 * where the referrer already has a profile (the program rejects the rest).
 * Returns the last confirmed transaction when several are needed.
 */
export async function sendInitReferralProfilesTransaction(
  wallet: WalletContextState,
  connection = nftGachaConnection,
  referrerFor?: (config: PublicKey) => PublicKey | null,
  refs: GachaConfigRef[] = resolveConfigRefs(),
): Promise<{ signature: string; explorerUrl: string } | null> {
  if (!wallet.publicKey) throw new Error('Wallet not connected')
  const user = wallet.publicKey

  const balance = await connection.getBalance(wallet.publicKey, 'confirmed')
  const requiredLamports = REFERRAL_PROFILE_RENT_LAMPORTS + 20_000
  if (balance < requiredLamports) {
    throw new Error(
      `Not enough SOL to create your referral profile: it needs about ${formatSolAmount(new BN(requiredLamports))} SOL for rent and network fees, but your wallet holds ${formatSolAmount(new BN(balance))} SOL.`,
    )
  }

  const program = createNftGachaProgram(connection)
  const [profiles, configs] = await Promise.all([
    fetchReferralProfiles(user, program, refs),
    program.account.config.fetchMultiple(refs.map((ref) => ref.config)),
  ])
  // A tenant can be configured before its config account exists on-chain;
  // an init against it would fail the whole transaction.
  const missing = refs.filter((_, index) => configs[index] && !profiles[index])
  if (!missing.length) return null

  const requiredForAll =
    missing.length * REFERRAL_PROFILE_RENT_LAMPORTS +
    20_000 * Math.ceil(missing.length / MAX_PROFILE_INITS_PER_TX)
  if (balance < requiredForAll) {
    throw new Error(
      `Not enough SOL to create your referral profile: creating ${missing.length} profile${missing.length === 1 ? '' : 's'} needs about ${formatSolAmount(new BN(requiredForAll))} SOL for rent and network fees, but your wallet holds ${formatSolAmount(new BN(balance))} SOL.`,
    )
  }

  const instructions = await Promise.all(
    missing.map(async (ref) => {
      let referrer = referrerFor?.(ref.config) ?? null
      if (referrer && !(await fetchReferralProfile(referrer, program, ref))) {
        referrer = null
      }
      const { instruction } = await buildInitReferralProfileInstruction(
        program,
        user,
        referrer,
        ref,
      )
      return instruction
    }),
  )

  let result: { signature: string; explorerUrl: string } | null = null
  for (let start = 0; start < instructions.length; start += MAX_PROFILE_INITS_PER_TX) {
    result = await sendWalletInstructions(
      wallet,
      connection,
      instructions.slice(start, start + MAX_PROFILE_INITS_PER_TX),
    )
  }
  return result
}

async function sendStuckPrizeBuybackTransaction(
  wallet: WalletContextState,
  connection: Connection,
  program: Program<NftGacha>,
  ticket: PublicKey,
  ticketAccount: RipTicketAccount,
  mint: PublicKey,
  nftKind: NftTransferKind,
  ref: GachaConfigRef,
): Promise<{ signature: string; explorerUrl: string }> {
  if (!wallet.publicKey || !wallet.signAllTransactions) {
    throw new Error(
      'This wallet cannot batch-sign the stuck prize recovery. Try again with a wallet that supports signing multiple transactions, or wait for prize delivery.',
    )
  }

  const user = wallet.publicKey
  const tempCranker = Keypair.generate()
  const { instruction: deliverInstruction } = await buildDeliverInstruction(
    program,
    ticket,
    ticketAccount,
    nftKind,
    ref,
  )
  const { instruction: buybackInstruction } = await buildBuybackInstruction(
    program,
    user,
    mint,
    nftKind,
    ref,
  )
  let crankAccount = await connection.getAccountInfo(
    ticketAccount.crank,
    'confirmed',
  )
  if (crankAccount && !crankAccount.owner.equals(HYDRA_PROGRAM_ID)) {
    throw new Error('Prize delivery crank is not controlled by Hydra.')
  }

  const latest = await connection.getLatestBlockhash('confirmed')
  const tempCrankerRent = await connection.getMinimumBalanceForRentExemption(0)
  const fundingTx = new Transaction({
    feePayer: user,
    blockhash: latest.blockhash,
    lastValidBlockHeight: latest.lastValidBlockHeight,
  })

  if (!crankAccount) {
    const startSlot = await connection.getSlot('confirmed')
    fundingTx.add(
      buildHydraCreateInstruction(
        user,
        ticket,
        ticketAccount.crank,
        deliverInstruction,
        startSlot,
      ),
      SystemProgram.transfer({
        fromPubkey: user,
        toPubkey: ticketAccount.crank,
        lamports: HYDRA_CRANKER_REWARD_LAMPORTS,
      }),
    )
  }

  fundingTx.add(
    SystemProgram.transfer({
      fromPubkey: user,
      toPubkey: tempCranker.publicKey,
      lamports: tempCrankerRent + TEMP_CRANKER_FUND_LAMPORTS,
    }),
  )

  const buybackTx = new Transaction({
    feePayer: user,
    blockhash: latest.blockhash,
    lastValidBlockHeight: latest.lastValidBlockHeight,
  }).add(computeBudgetInstruction(), buybackInstruction)
  const [signedFundingTx, signedBuybackTx] = await wallet.signAllTransactions([
    fundingTx,
    buybackTx,
  ])

  await sendSignedTransaction(signedFundingTx, connection, latest)
  if (!(await prizeReadyForBuyback(program, connection, user, mint, ref))) {
    crankAccount = await connection.getAccountInfo(ticketAccount.crank, 'confirmed')
    if (!crankAccount) {
      throw new Error('Prize delivery crank was not created. Try buyback again.')
    }
    if (!crankAccount.owner.equals(HYDRA_PROGRAM_ID)) {
      throw new Error('Prize delivery crank is not controlled by Hydra.')
    }

    const crankerLatest = await connection.getLatestBlockhash('confirmed')
    const crankerTx = new Transaction({
      feePayer: tempCranker.publicKey,
      blockhash: crankerLatest.blockhash,
      lastValidBlockHeight: crankerLatest.lastValidBlockHeight,
    }).add(
      computeBudgetInstruction(),
      buildHydraTriggerInstruction(ticketAccount.crank, tempCranker.publicKey),
      scheduledInstructionFromHydraCrankData(crankAccount.data),
    )
    crankerTx.sign(tempCranker)

    try {
      await sendSignedTransaction(crankerTx, connection, crankerLatest)
    } catch (error) {
      if (
        !(await waitForPrizeReadyForBuyback(
          program,
          connection,
          user,
          mint,
          ref,
          5_000,
        ))
      ) {
        throw error
      }
    }
  }

  if (
    !(await waitForPrizeReadyForBuyback(
      program,
      connection,
      user,
      mint,
      ref,
      5_000,
    ))
  ) {
    throw new Error('Prize delivery did not complete. Try buyback again in a moment.')
  }

  const currentBlockHeight = await connection.getBlockHeight('confirmed')
  if (currentBlockHeight > latest.lastValidBlockHeight) {
    throw new Error('Buyback signature expired during prize delivery. Try buyback again.')
  }

  return sendSignedTransaction(signedBuybackTx, connection, latest)
}

export async function sendBuybackTransaction(
  wallet: WalletContextState,
  mint: PublicKey,
  connection = nftGachaConnection,
  ticket?: PublicKey,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): Promise<{ signature: string; explorerUrl: string }> {
  if (!wallet.publicKey || !wallet.sendTransaction) {
    throw new Error('Wallet not connected')
  }

  const program = createNftGachaProgram(connection)
  const nftKind = await fetchNftTransferKind(connection, mint)
  if (ticket) {
    const ticketAccount = await fetchRipTicket(ticket, program)
    const status = ripStatusName(ticketAccount?.status)
    if (
      ticketAccount &&
      !ticket.equals(ticketPda(ticketAccount.user, ticketAccount.nonce, ref))
    ) {
      throw new Error('Rip ticket does not belong to the active gacha config.')
    }
    if (ticketAccount && !ticketAccount.user.equals(wallet.publicKey)) {
      throw new Error('Connected wallet does not own this rip ticket.')
    }
    if (ticketAccount && !ticketAccount.selectedMint.equals(mint)) {
      throw new Error('Rip ticket selected a different prize.')
    }
    if (ticketAccount && status === 'pending') {
      throw new Error('Prize selection is still pending.')
    }
    if (ticketAccount && status === 'scheduled') {
      const delivered = await waitForPrizeReadyForBuyback(
        program,
        connection,
        wallet.publicKey,
        mint,
        ref,
      )
      if (!delivered) {
        return sendStuckPrizeBuybackTransaction(
          wallet,
          connection,
          program,
          ticket,
          ticketAccount,
          mint,
          nftKind,
          ref,
        )
      }
    }
  }
  const { instruction } = await buildBuybackInstruction(
    program,
    wallet.publicKey,
    mint,
    nftKind,
    ref,
  )
  return sendWalletInstructions(wallet, connection, [instruction])
}

export async function waitForRipSelection(
  ticket: PublicKey,
  {
    connection = nftGachaConnection,
    timeoutMs = 90_000,
    pollMs = 1_500,
    signal,
  }: {
    connection?: Connection
    timeoutMs?: number
    pollMs?: number
    signal?: AbortSignal
  } = {},
): Promise<RipTicketAccount> {
  const program = createNftGachaProgram(connection)
  const deadline = Date.now() + timeoutMs
  let lastHistoryCheck = 0

  while (Date.now() < deadline) {
    if (signal?.aborted) throw new Error('Rip selection wait cancelled')
    const account = await fetchRipTicket(ticket, program)
    if (signal?.aborted) throw new Error('Rip selection wait cancelled')
    const status = ripStatusName(account?.status)
    if (
      account &&
      (status === 'scheduled' || status === 'delivered') &&
      !account.selectedMint.equals(SystemProgram.programId)
    ) {
      return account
    }
    if (!account && Date.now() - lastHistoryCheck >= 3_000) {
      lastHistoryCheck = Date.now()
      const delivered = await fetchDeliveredRipTicket(ticket, connection)
      if (signal?.aborted) throw new Error('Rip selection wait cancelled')
      if (delivered) return delivered
    }
    await new Promise((resolve) => setTimeout(resolve, pollMs))
  }

  throw new Error('Timed out waiting for VRF selection')
}

// --- turbo mode --------------------------------------------------------------
//
// One `turbo_rip` bundles up to MAX_TURBO_ATTEMPTS attempts settled by a single
// VRF callback. Every attempt's outcome (mint, tier, deliver vs instant
// buyback) is written to the ticket at settle; delivery and payouts then run
// automatically through per-attempt Hydra cranks, so the client only has to
// observe the settled ticket — it never builds resolution transactions.

export function turboTicketPda(
  user: PublicKey,
  nonce: BN | bigint | number | string,
  ref: GachaConfigRef,
): PublicKey {
  return pda([
    SEED_TURBO_TICKET,
    ref.config.toBuffer(),
    user.toBuffer(),
    u64Seed(nonce),
  ])
}

export function turboStatusName(status: unknown): TurboStatusName {
  if (!status || typeof status !== 'object') return 'unknown'
  if ('pending' in status) return 'pending'
  if ('scheduled' in status) return 'scheduled'
  return 'unknown'
}

export function turboAttemptKindName(kind: unknown): TurboAttemptKindName {
  if (!kind || typeof kind !== 'object') return 'unknown'
  if ('undecided' in kind) return 'undecided'
  if ('deliver' in kind) return 'deliver'
  if ('instantBuyback' in kind) return 'instantBuyback'
  return 'unknown'
}

export async function fetchTurboTicket(
  ticket: PublicKey,
  program = createNftGachaProgram(),
): Promise<TurboTicketAccount | null> {
  return (await program.account.turboTicket.fetchNullable(
    ticket,
  )) as TurboTicketAccount | null
}

export function deriveTurboRipAccounts(
  payer: PublicKey,
  config: Pick<ConfigAccount, 'vrfOracleQueue'>,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  ticketNonce: BN = randomTicketNonce(),
): TurboRipAccounts {
  // Same account set as `rip` minus the crank: turbo cranks are derived and
  // created inside the VRF callback, one per attempt.
  return {
    payer,
    config: ref.config,
    treasury: treasuryPda(ref),
    ticket: turboTicketPda(payer, ticketNonce, ref),
    oracleQueue: config.vrfOracleQueue,
    bucketCommon: bucketPda(TIER_COMMON, ref),
    bucketRare: bucketPda(TIER_RARE, ref),
    bucketEpic: bucketPda(TIER_EPIC, ref),
    bucketLegendary: bucketPda(TIER_LEGENDARY, ref),
    hydraProgram: HYDRA_PROGRAM_ID,
    programIdentity: programIdentityPda(),
    vrfProgram: VRF_PROGRAM_ID,
    slotHashes: SLOT_HASHES_PUBKEY,
    systemProgram: SystemProgram.programId,
  }
}

export async function buildTurboRipInstruction(
  program: Program<NftGacha>,
  payer: PublicKey,
  config: ConfigAccount,
  clientSeed: number[],
  attempts: number,
  minDeliverTier: number,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  referralProfile?: ReferralProfileAccount | null,
  newProfileReferrer?: PublicKey | null,
  ticketNonce: BN = randomTicketNonce(),
): Promise<{ instruction: TransactionInstruction; accounts: TurboRipAccounts }> {
  if (clientSeed.length !== 32) {
    throw new Error('client_seed must be 32 bytes')
  }
  if (!Number.isInteger(attempts) || attempts < 1 || attempts > MAX_TURBO_ATTEMPTS) {
    throw new Error(`attempts must be between 1 and ${MAX_TURBO_ATTEMPTS}`)
  }
  if (!Number.isInteger(minDeliverTier) || minDeliverTier < TIER_COMMON || minDeliverTier > TIER_LEGENDARY) {
    throw new Error('min_deliver_tier must be a tier between 0 and 3')
  }

  const accounts = deriveTurboRipAccounts(payer, config, ref, ticketNonce)
  const instruction = await program.methods
    .turboRip(clientSeed, attempts, minDeliverTier, ticketNonce)
    .accountsStrict(accounts)
    // Same optional referral layout as `rip`: [0] payer profile, [1] referrer.
    .remainingAccounts(
      deriveRipReferralAccounts(
        payer,
        referralProfile ?? null,
        ref,
        newProfileReferrer,
      ),
    )
    .instruction()
  return { instruction, accounts }
}

export async function sendTurboRipTransaction(
  wallet: WalletContextState,
  connection = nftGachaConnection,
  ref: GachaConfigRef = resolveDefaultConfigRef(),
  attempts = 1,
  minDeliverTier = TIER_COMMON,
  referrer?: PublicKey | null,
  lifecycle: TransactionSubmissionLifecycle<TurboRipTxResult> = {},
): Promise<TurboRipTxResult> {
  if (!wallet.publicKey || !wallet.sendTransaction) {
    throw new Error('Wallet not connected')
  }

  const program = createNftGachaProgram(connection)
  const config = await fetchConfig(program, ref.config)
  if (config.paused) throw new Error('Gacha is paused')
  if (minDeliverTier > TIER_COMMON) {
    if (config.buybackPaused) {
      throw new Error('Instant buyback is paused; turbo keep thresholds are unavailable.')
    }
    if (config.buybackBps <= 0) {
      throw new Error('Instant buyback is disabled; turbo keep thresholds are unavailable.')
    }
  }
  // Turbo reserves one inventory item per attempt up front.
  if (config.totalInventory.lt(config.inFlight.add(new BN(attempts)))) {
    throw new Error('Not enough gacha inventory for that many spins')
  }

  const clientSeed = getClientSeed()
  const referralSetup = await prepareReferralProfileSetup(
    program,
    wallet.publicKey,
    referrer,
    ref,
  )
  // Every turbo attempt is paid at full price — free spins are rip-only.
  const paidLamports = config.priceLamports.mul(new BN(attempts))
  const balance = new BN(
    await connection.getBalance(wallet.publicKey, 'confirmed'),
  )
  const setupAndFeeLamports = new BN(
    RIP_FEE_BUFFER_LAMPORTS + referralSetup.rentLamports,
  )
  if (balance.lt(paidLamports.add(setupAndFeeLamports))) {
    const fees = formatSolAmount(setupAndFeeLamports)
    const held = formatSolAmount(balance)
    const oneTimeSetup = referralSetup.instruction
      ? `, including ${formatSolAmount(new BN(referralSetup.rentLamports))} SOL of one-time account creation cost`
      : ''
    throw new Error(
      `Not enough SOL for ${attempts} spins: they cost ${formatSolAmount(paidLamports)} SOL plus ~${fees} SOL in network and account costs${oneTimeSetup}, but your wallet holds ${held} SOL.`,
    )
  }

  const { instruction, accounts } = await buildTurboRipInstruction(
    program,
    wallet.publicKey,
    config,
    clientSeed,
    attempts,
    minDeliverTier,
    ref,
    referralSetup.profile,
    referralSetup.instruction ? (referrer ?? null) : undefined,
  )
  const latest = await connection.getLatestBlockhash('confirmed')
  const transaction = new Transaction({
    feePayer: wallet.publicKey,
    blockhash: latest.blockhash,
    lastValidBlockHeight: latest.lastValidBlockHeight,
  }).add(
    computeBudgetInstruction(),
    ...(referralSetup.instruction ? [referralSetup.instruction] : []),
    instruction,
  )

  const signature = await signAndSendWalletTransaction(wallet, connection, transaction)
  const result: TurboRipTxResult = {
    signature,
    explorerUrl: solscanTxUrl(signature, connection.rpcEndpoint),
    ticket: accounts.ticket,
    clientSeed,
    attempts,
    minDeliverTier,
    priceLamports: config.priceLamports,
    paidLamports,
  }
  return confirmSubmittedTransaction(result, lifecycle, () =>
    confirmTransactionOrThrow(connection, transaction, {
      signature,
      ...latest,
    }),
  )
}

function instructionDiscriminator(name: string): Buffer {
  const idl = NFT_GACHA_IDL as unknown as {
    instructions: { name: string; discriminator: number[] }[]
  }
  const found = idl.instructions.find((ix) => ix.name === name)
  if (!found) throw new Error(`Unknown instruction: ${name}`)
  return Buffer.from(found.discriminator)
}

function compiledInstructionData(ix: CompiledInstructionLike): Buffer | null {
  const data = (ix as { data?: unknown }).data
  if (typeof data === 'string') return Buffer.from(utils.bytes.bs58.decode(data))
  if (data instanceof Uint8Array) return Buffer.from(data)
  return null
}

export function turboResolutionInstructionFromTransaction(
  ticket: PublicKey,
  tx: VersionedTransactionResponse | null,
  expected: {
    user: PublicKey
    config: PublicKey
    attempts: number
  },
): TurboResolutionInstruction | null {
  if (!tx || tx.meta?.err) return null

  const deliverDisc = instructionDiscriminator('turbo_deliver')
  const payoutDisc = instructionDiscriminator('turbo_payout')
  const keys = transactionAccountKeys(tx)

  for (const ix of transactionInstructions(tx)) {
    if (!keys[ix.programIdIndex]?.equals(NFT_GACHA_PROGRAM_ID)) continue
    const accounts = instructionAccounts(ix)
    if (!keys[accounts[0]]?.equals(expected.config)) continue
    if (!keys[accounts[1]]?.equals(ticket)) continue

    const data = compiledInstructionData(ix)
    if (!data || data.length < 9) continue
    const kind = data.subarray(0, 8).equals(deliverDisc)
      ? ('deliver' as const)
      : data.subarray(0, 8).equals(payoutDisc)
        ? ('instantBuyback' as const)
        : null
    if (!kind) continue

    const attemptIndex = data[8]
    if (attemptIndex >= expected.attempts) continue
    const userIndex = kind === 'deliver' ? 6 : 4
    if (!keys[accounts[userIndex]]?.equals(expected.user)) continue
    const prizeRecord = keys[accounts[2]]
    const mint = kind === 'deliver' ? keys[accounts[7]] : null
    if (!prizeRecord || (kind === 'deliver' && !mint)) continue

    return { attemptIndex, kind, prizeRecord, mint }
  }

  return null
}

export async function waitForTurboResolutionBySignature(
  ticket: PublicKey,
  signature: string,
  {
    user,
    config,
    attempts,
    connection = nftGachaConnection,
    timeoutMs = 15_000,
    pollMs = 400,
    wait = (durationMs: number) =>
      new Promise<void>((resolve) => setTimeout(resolve, durationMs)),
    now = Date.now,
    loadPrizeRecord,
  }: {
    user: PublicKey
    config: PublicKey
    attempts: number
    connection?: Connection
    timeoutMs?: number
    pollMs?: number
    wait?: (durationMs: number) => Promise<void>
    now?: () => number
    loadPrizeRecord?: (key: PublicKey) => Promise<PrizeRecordAccount | null>
  },
): Promise<TurboResolution | null> {
  const program = loadPrizeRecord ? null : createNftGachaProgram(connection)
  const fetchRecord =
    loadPrizeRecord ??
    (async (key: PublicKey) =>
      (await program!.account.prizeRecord.fetchNullable(
        key,
      )) as PrizeRecordAccount | null)
  const deadline = now() + timeoutMs

  while (now() < deadline) {
    try {
      const tx = await connection.getTransaction(signature, {
        commitment: 'confirmed',
        maxSupportedTransactionVersion: 0,
      })
      if (tx) {
        const resolution = turboResolutionInstructionFromTransaction(ticket, tx, {
          user,
          config,
          attempts,
        })
        if (!resolution) return null
        const record = await fetchRecord(resolution.prizeRecord)
        if (record) {
          if (resolution.mint && !resolution.mint.equals(record.mint)) return null
          return {
            attemptIndex: resolution.attemptIndex,
            attempt: {
              mint: record.mint,
              crank: SystemProgram.programId,
              tier: record.tier,
              kind:
                resolution.kind === 'deliver'
                  ? { deliver: {} }
                  : { instantBuyback: {} },
              resolved: true,
            },
          }
        }
      }
    } catch {
      // Confirmed logs can precede transaction or account availability.
    }
    await wait(pollMs)
  }

  return null
}

export function resolvedTurboTicketFromResolutions(
  user: PublicKey,
  resolutions: TurboResolution[],
): TurboTicketAccount {
  const ordered = [...resolutions].sort(
    (a, b) => a.attemptIndex - b.attemptIndex,
  )
  if (ordered.some(({ attemptIndex }, index) => attemptIndex !== index)) {
    throw new Error('Turbo resolutions must cover every attempt exactly once')
  }
  const results = ordered.map(({ attempt }) => attempt)

  return {
    user,
    nonce: new BN(0),
    pricePerAttempt: new BN(0),
    attempts: results.length,
    minDeliverTier: 0,
    status: { scheduled: {} },
    randomness: Array.from({ length: 32 }, () => 0),
    pendingResolutions: 0,
    createdSlot: new BN(0),
    expirySlot: new BN(0),
    bump: 0,
    results,
  }
}

/**
 * Reconstructs a settled turbo ticket from its resolution transactions once
 * the account has closed (every attempt resolved before we managed to observe
 * the `Scheduled` state — MagicBlock cranks can outrun a poll interval).
 *
 * `turbo_deliver` and `turbo_payout` both carry `attempt_index` as their only
 * argument and the prize record at account index 2, which yields the sampled
 * mint and tier for either kind.
 */
async function fetchResolvedTurboTicket(
  ticket: PublicKey,
  connection: Connection,
  program: Program<NftGacha>,
): Promise<TurboTicketAccount | null> {
  const deliverDisc = instructionDiscriminator('turbo_deliver')
  const payoutDisc = instructionDiscriminator('turbo_payout')
  const signatures = await connection.getSignaturesForAddress(
    ticket,
    { limit: 32 },
    'confirmed',
  )

  const found = new Map<
    number,
    { prizeRecord: PublicKey; kind: 'deliver' | 'instantBuyback' }
  >()
  for (const info of signatures) {
    if (info.err) continue
    const tx = await connection.getTransaction(info.signature, {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    })
    if (!tx || tx.meta?.err) continue
    const keys = transactionAccountKeys(tx)
    for (const ix of transactionInstructions(tx)) {
      if (!keys[ix.programIdIndex]?.equals(NFT_GACHA_PROGRAM_ID)) continue
      const accounts = instructionAccounts(ix)
      if (!keys[accounts[1]]?.equals(ticket)) continue
      const data = compiledInstructionData(ix)
      if (!data || data.length < 9) continue
      const kind = data.subarray(0, 8).equals(deliverDisc)
        ? ('deliver' as const)
        : data.subarray(0, 8).equals(payoutDisc)
          ? ('instantBuyback' as const)
          : null
      if (!kind) continue
      const prizeRecord = keys[accounts[2]]
      if (!prizeRecord) continue
      found.set(data[8], { prizeRecord, kind })
    }
  }
  if (found.size === 0) return null

  const indexes = [...found.keys()].sort((a, b) => a - b)
  const attempts = indexes[indexes.length - 1] + 1
  const results: TurboAttempt[] = []
  for (let i = 0; i < attempts; i++) {
    const hit = found.get(i)
    const record = hit
      ? ((await program.account.prizeRecord.fetchNullable(
          hit.prizeRecord,
        )) as PrizeRecordAccount | null)
      : null
    results.push({
      mint: record?.mint ?? SystemProgram.programId,
      crank: SystemProgram.programId,
      tier: record?.tier ?? 0,
      kind: hit
        ? hit.kind === 'deliver'
          ? { deliver: {} }
          : { instantBuyback: {} }
        : { undecided: {} },
      resolved: !!hit,
    })
  }

  return {
    user: SystemProgram.programId,
    nonce: new BN(0),
    pricePerAttempt: new BN(0),
    attempts,
    minDeliverTier: 0,
    status: { scheduled: {} },
    randomness: Array.from({ length: 32 }, () => 0),
    pendingResolutions: 0,
    createdSlot: new BN(0),
    expirySlot: new BN(0),
    bump: 0,
    results,
  }
}

export function turboResolutionComplete(
  ticket: TurboTicketAccount | null,
  attempts: number,
): boolean {
  if (!ticket) return false
  return (
    ticket.pendingResolutions === 0 &&
    ticket.results.length === attempts &&
    ticket.results.every((attempt) => attempt.resolved)
  )
}

export async function hasCompletedTurboResolution(
  ticket: PublicKey,
  attempts: number,
  connection = nftGachaConnection,
): Promise<boolean> {
  const program = createNftGachaProgram(connection)
  const active = await fetchTurboTicket(ticket, program)
  if (active) return turboResolutionComplete(active, attempts)
  const resolved = await fetchResolvedTurboTicket(ticket, connection, program)
  return turboResolutionComplete(resolved, attempts)
}

/**
 * Waits for `settle_turbo` to land. The returned ticket carries every
 * attempt's sampled outcome; deliveries and payouts continue in the
 * background via Hydra cranks and need no further user action.
 */
export async function waitForTurboSettlement(
  ticket: PublicKey,
  {
    connection = nftGachaConnection,
    timeoutMs = 90_000,
    pollMs = 1_000,
    signal,
  }: {
    connection?: Connection
    timeoutMs?: number
    pollMs?: number
    signal?: AbortSignal
  } = {},
): Promise<TurboTicketAccount> {
  const program = createNftGachaProgram(connection)
  const deadline = Date.now() + timeoutMs
  let lastHistoryCheck = 0

  while (Date.now() < deadline) {
    if (signal?.aborted) throw new Error('Turbo settlement wait cancelled')
    const account = await fetchTurboTicket(ticket, program)
    if (signal?.aborted) throw new Error('Turbo settlement wait cancelled')
    if (account && turboStatusName(account.status) === 'scheduled') {
      return account
    }
    if (!account && Date.now() - lastHistoryCheck >= 3_000) {
      // Fully resolved and closed between polls; rebuild from history.
      lastHistoryCheck = Date.now()
      const resolved = await fetchResolvedTurboTicket(ticket, connection, program)
      if (signal?.aborted) throw new Error('Turbo settlement wait cancelled')
      if (resolved) return resolved
    }
    await new Promise((resolve) => setTimeout(resolve, pollMs))
  }

  throw new Error('Timed out waiting for VRF selection')
}

/**
 * Whether a base58 instruction-data payload is a prize delivery — `deliver`
 * or `turbo_deliver`. Both place config at account 0, user at 6 and mint at
 * 7, so feed indexers can treat them identically; matching decodes the data
 * because `turbo_deliver` carries an `attempt_index` byte after the
 * discriminator, which changes the base58 form per attempt.
 */
export function isDeliverInstructionData(data: string): boolean {
  try {
    const bytes = Buffer.from(utils.bytes.bs58.decode(data))
    if (bytes.length < 8) return false
    const disc = bytes.subarray(0, 8)
    return (
      disc.equals(instructionDiscriminator('deliver')) ||
      disc.equals(instructionDiscriminator('turbo_deliver'))
    )
  } catch {
    return false
  }
}

export interface TurboKeptBuybackResult {
  signatures: string[]
  explorerUrls: string[]
  boughtBack: PublicKey[]
  /** Mints whose crank delivery hadn't landed within the wait window. */
  stillDelivering: PublicKey[]
}

/**
 * Accepts the buyback for every kept prize of a turbo open in one wallet
 * interaction: waits for the crank deliveries to land, then batch-signs one
 * buyback transaction per mint. Mints still undelivered after the wait are
 * reported, not failed — the caller can retry them.
 */
export async function sendTurboKeptBuybackTransactions(
  wallet: WalletContextState,
  connection = nftGachaConnection,
  mints: PublicKey[],
  ref: GachaConfigRef = resolveDefaultConfigRef(),
): Promise<TurboKeptBuybackResult> {
  if (!wallet.publicKey || !wallet.sendTransaction) {
    throw new Error('Wallet not connected')
  }
  if (mints.length === 0) {
    throw new Error('No kept prizes to buy back')
  }

  const program = createNftGachaProgram(connection)
  const user = wallet.publicKey
  const unique = [...new Map(mints.map((mint) => [mint.toBase58(), mint])).values()]

  const readiness = await Promise.all(
    unique.map((mint) =>
      waitForPrizeReadyForBuyback(program, connection, user, mint, ref),
    ),
  )
  const ready = unique.filter((_, index) => readiness[index])
  const stillDelivering = unique.filter((_, index) => !readiness[index])
  if (ready.length === 0) {
    throw new Error(
      'Prizes are still being delivered to your wallet; try again in a few seconds.',
    )
  }

  const instructions = await Promise.all(
    ready.map(async (mint) => {
      const nftKind = await fetchNftTransferKind(connection, mint)
      const { instruction } = await buildBuybackInstruction(
        program,
        user,
        mint,
        nftKind,
        ref,
      )
      return instruction
    }),
  )

  const latest = await connection.getLatestBlockhash('confirmed')
  const transactions = instructions.map((instruction) =>
    new Transaction({
      feePayer: user,
      blockhash: latest.blockhash,
      lastValidBlockHeight: latest.lastValidBlockHeight,
    }).add(computeBudgetInstruction(), instruction),
  )

  try {
    const signatures = await signAndSendWalletTransactionBatch(
      wallet,
      connection,
      transactions,
      latest,
    )
    return {
      signatures,
      explorerUrls: signatures.map((signature) =>
        solscanTxUrl(signature, connection.rpcEndpoint),
      ),
      boughtBack: ready,
      stillDelivering,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(message.replace('Bulk deposit stopped', 'Buyback batch stopped'))
  }
}
