import { Connection, PublicKey } from '@solana/web3.js'

import { SOL_RPC_ENDPOINT } from '@/lib/collections'
import { decodeBucket } from './decode-bucket'
import { fetchInventoryMetadata } from './metadata'
import {
  HYDRA_PROGRAM_ID,
  NFT_GACHA_PROGRAM_ID,
  VRF_PROGRAM_ID,
  bucketPda,
  countReferralProfiles,
  createNftGachaProgram,
  fetchConfig,
  fetchFreeSpinLiability,
  prizeRecordPda,
  treasuryPda,
  type ConfigAccount,
  type GachaConfigRef,
  type PrizeRecordAccount,
} from '@/lib/nft-gacha/program'

const TIER_META = [
  { id: 0, label: 'Common' },
  { id: 1, label: 'Rare' },
  { id: 2, label: 'Epic' },
  { id: 3, label: 'Legendary' },
] as const

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

function serializeConfig(config: ConfigAccount | null) {
  if (!config) return null
  return {
    admin: config.admin.toBase58(),
    vrfOracleQueue: config.vrfOracleQueue.toBase58(),
    priceLamports: config.priceLamports.toString(),
    tierOdds: config.tierOdds,
    buybackBps: config.buybackBps,
    treasuryReserve: config.treasuryReserve.toString(),
    hydraPriorityTip: config.hydraPriorityTip.toString(),
    totalInventory: config.totalInventory.toString(),
    inFlight: config.inFlight.toString(),
    pendingRefundLamports: config.pendingRefundLamports.toString(),
    ripNonce: config.ripNonce.toString(),
    grossRevenueLamports: config.grossRevenueLamports.toString(),
    refundLamports: config.refundLamports.toString(),
    buybackPayoutLamports: config.buybackPayoutLamports.toString(),
    awardedReferenceLamports: config.awardedReferenceLamports.toString(),
    recycledReferenceLamports: config.recycledReferenceLamports.toString(),
    profitLamports: config.profitLamports.toString(),
    paused: config.paused,
    buybackPaused: config.buybackPaused,
    buybackWindowSeconds: config.buybackWindowSeconds.toString(),
    configBump: config.configBump,
    treasuryBump: config.treasuryBump,
    vaultBump: config.vaultBump,
    name: config.name,
  }
}

function serializePrizeRecord(record: PrizeRecordAccount | null) {
  if (!record) return null
  return {
    mint: record.mint.toBase58(),
    depositedBy: record.depositedBy.toBase58(),
    referencePrice: record.referencePrice.toString(),
    rarityRank: record.rarityRank,
    tier: record.tier,
    inPool: record.inPool,
    lastDelivered: record.lastDelivered.toString(),
    bump: record.bump,
  }
}

export type InventorySnapshotPayload = Awaited<
  ReturnType<typeof buildInventorySnapshot>
>

export async function buildInventorySnapshot(configRef: GachaConfigRef) {
  const connection = new Connection(SOL_RPC_ENDPOINT, 'confirmed')
  const program = createNftGachaProgram(connection)
  const programIds = [
    { label: 'Beyoracle Gacha', address: NFT_GACHA_PROGRAM_ID },
    { label: 'Hydra', address: HYDRA_PROGRAM_ID },
    { label: 'VRF', address: VRF_PROGRAM_ID },
  ]

  const [
    programInfos,
    treasuryLamports,
    bucketAccounts,
    nextConfigResult,
    uniqueUsers,
    freeSpinLiability,
  ] = await Promise.all([
    Promise.all(programIds.map((item) => connection.getAccountInfo(item.address))),
    connection.getBalance(treasuryPda(configRef)),
    Promise.all(
      TIER_META.map((tier) =>
        connection.getAccountInfo(bucketPda(tier.id, configRef)),
      ),
    ),
    fetchConfig(program, configRef.config)
      .then((value) => ({ value, error: null as string | null }))
      .catch((error) => ({ value: null, error: errorMessage(error) })),
    // Metric only — a provider with getProgramAccounts disabled must not
    // take down the whole snapshot.
    countReferralProfiles(connection, configRef).catch(() => null),
    fetchFreeSpinLiability(program, configRef)
      .then((value) => ({
        freeSpins: value.freeSpins.toString(),
        holders: value.holders,
      }))
      .catch(() => null),
  ])

  const buckets = TIER_META.map((tier, index) =>
    decodeBucket(
      tier.id,
      bucketPda(tier.id, configRef),
      bucketAccounts[index],
    ),
  )
  const uniqueMints = Array.from(
    new Set(buckets.flatMap((bucket) => bucket.mints)),
  )
  const mintKeys = uniqueMints.map((mint) => new PublicKey(mint))
  const [recordValues, metadata] = await Promise.all([
    program.account.prizeRecord.fetchMultiple(
      mintKeys.map((mint) => prizeRecordPda(mint, configRef)),
      'confirmed',
    ),
    fetchInventoryMetadata(uniqueMints, configRef.config.toBase58()),
  ])
  const records = Object.fromEntries(
    mintKeys.map((key, index) => [
      key.toBase58(),
      serializePrizeRecord(
        (recordValues[index] as PrizeRecordAccount | null) ?? null,
      ),
    ]),
  )

  return {
    config: serializeConfig(nextConfigResult.value),
    configError: nextConfigResult.value ? null : nextConfigResult.error,
    treasuryLamports,
    uniqueUsers,
    freeSpinLiability,
    programs: programIds.map((item, index) => {
      const account = programInfos[index]
      return {
        label: item.label,
        address: item.address.toBase58(),
        exists: !!account,
        executable: !!account?.executable,
        lamports: account?.lamports ?? 0,
      }
    }),
    buckets,
    records,
    metadata,
  }
}
