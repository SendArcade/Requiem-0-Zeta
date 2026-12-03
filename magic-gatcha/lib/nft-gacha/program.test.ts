import { Buffer } from 'buffer'
import { createHash } from 'crypto'
import { BN, utils } from '@anchor-lang/core'
import {
  ComputeBudgetProgram,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js'
import type { AccountInfo, Connection, VersionedTransactionResponse } from '@solana/web3.js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  HYDRA_PROGRAM_ID,
  MAX_DEPOSIT_TRANSACTION_BATCH_SIZE,
  MAX_FREE_SPIN_AWARDS_PER_TX,
  MAX_PRICE_UPDATES_PER_TX,
  NFT_GACHA_IDL,
  NFT_GACHA_PROGRAM_ID,
  REFERRAL_PROFILE_RENT_LAMPORTS,
  SLOT_HASHES_PUBKEY,
  TIER_EPIC,
  VRF_PROGRAM_ID,
  buildHydraCreateInstruction,
  buildAddOperatorInstruction,
  buildAwardFreeSpinsInstruction,
  buildRemoveOperatorInstruction,
  buildDeliverInstruction,
  buildDepositPrizeInstruction,
  buildGrowBucketInstruction,
  buildHydraTriggerInstruction,
  buildInitializeConfigInstruction,
  buildInitReferralProfileInstruction,
  sendInitReferralProfilesTransaction,
  buildInitBucketInstruction,
  buildBuybackInstructionForTier,
  buildMovePrizeInstruction,
  buildUpdateConfigInstruction,
  buildUpdatePrizePriceInstruction,
  buildWithdrawPrizeInstruction,
  fetchBucketIndex,
  buildRipInstruction,
  buildRecoverScheduledRefundInstruction,
  bucketPda,
  configPda,
  confirmSubmittedTransaction,
  confirmTransactionOrThrow,
  createNftGachaProgram,
  deliveredRipTicketFromTransaction,
  deriveBuybackAccounts,
  deriveDeliverAccounts,
  deriveInitializeConfigAccounts,
  deriveProgrammableNftTransferAccounts,
  deriveRipReferralAccounts,
  deriveRipAccounts,
  deriveTurboRipAccounts,
  buildTurboRipInstruction,
  turboAttemptKindName,
  turboResolutionInstructionFromTransaction,
  turboResolutionComplete,
  turboStatusName,
  turboTicketPda,
  MAX_TURBO_ATTEMPTS,
  referralProfilePda,
  hydraCrankPda,
  ripStatusName,
  scheduledInstructionFromHydraCrankData,
  signAndSendWalletTransactionBatch,
  ticketPda,
  treasuryPda,
  TOKEN_AUTH_RULES_PROGRAM_ID,
  TOKEN_METADATA_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  decodeNftMintAccountData,
  fetchNftTransferKind,
  hasRipDeliveryTransaction,
  masterEditionPda,
  metadataPda,
  operatorRecordPda,
  countReferralProfiles,
  matchesGachaConfigRequest,
  mergeReferralLeaderboards,
  prepareRipTransaction,
  fetchPrizeRecords,
  prizeRecordPda,
  resolveConfigRefFromRequest,
  resolveConfigRefs,
  resolveDefaultConfigPda,
  resolveDefaultConfigRef,
  resolveTenants,
  resolvedTurboTicketFromResolutions,
  type ConfigUpdate,
  type RipTicketAccount,
  vaultAuthorityPda,
  waitForRipDeliveryBySignature,
  waitForTurboResolutionBySignature,
  type ConfigAccount,
  type GachaConfigRef,
  type ReferralLeaderboardEntry,
  type ReferralProfileAccount,
} from '@/lib/nft-gacha/program'

const CONFIRMATION_STRATEGY = {
  signature: 'test-signature',
  blockhash: 'test-blockhash',
  lastValidBlockHeight: 123,
}

/** A stable config ref derived from a fresh creator + nonce. */
function makeRef(nonce: number | BN = 1): GachaConfigRef {
  return { config: configPda(Keypair.generate().publicKey, nonce) }
}

function transactionForPrograms(...programIds: PublicKey[]): Transaction {
  return new Transaction().add(
    ...programIds.map(
      (programId) =>
        new TransactionInstruction({
          programId,
          keys: [],
          data: Buffer.alloc(0),
        }),
    ),
  )
}

function rawMintData({
  supply = BigInt(1),
  decimals = 0,
  initialized = true,
}: {
  supply?: bigint
  decimals?: number
  initialized?: boolean
} = {}): Buffer {
  const data = Buffer.alloc(82)
  data.writeBigUInt64LE(supply, 36)
  data[44] = decimals
  data[45] = initialized ? 1 : 0
  return data
}

function fakeConfig(overrides: Partial<ConfigAccount> = {}): ConfigAccount {
  const pubkey = Keypair.generate().publicKey
  return {
    admin: pubkey,
    vrfOracleQueue: Keypair.generate().publicKey,
    priceLamports: new BN(330_000_000),
    tierOdds: [5500, 2500, 1800, 200],
    buybackBps: 8500,
    treasuryReserve: new BN(0),
    hydraPriorityTip: new BN(0),
    totalInventory: new BN(10),
    inFlight: new BN(0),
    pendingRefundLamports: new BN(0),
    ripNonce: new BN(7),
    grossRevenueLamports: new BN(0),
    refundLamports: new BN(0),
    buybackPayoutLamports: new BN(0),
    awardedReferenceLamports: new BN(0),
    recycledReferenceLamports: new BN(0),
    profitLamports: new BN(0),
    paused: false,
    buybackPaused: false,
    buybackWindowSeconds: new BN(172_800),
    configBump: 255,
    treasuryBump: 254,
    vaultBump: 253,
    name: 'Test Pack',
    ...overrides,
  }
}

function discriminator(name: string): number[] {
  const ix = NFT_GACHA_IDL.instructions.find((item) => item.name === name)
  if (!ix) throw new Error(`Missing ${name} instruction in IDL`)
  return ix.discriminator
}

function anchorDiscriminator(name: string): number[] {
  return Array.from(
    createHash('sha256').update(`global:${name}`).digest().subarray(0, 8),
  )
}

function mockProgramMethod(methodName: string, instructionName: string) {
  const method = vi.fn(() => {
    let accounts: Record<string, PublicKey> = {}
    let remaining: { pubkey: PublicKey; isSigner: boolean; isWritable: boolean }[] = []
    const builder = {
      accountsStrict(value: Record<string, PublicKey>) {
        accounts = value
        return builder
      },
      remainingAccounts(value: typeof remaining) {
        remaining = value
        return builder
      },
      async instruction() {
        return {
          programId: NFT_GACHA_PROGRAM_ID,
          keys: [
            ...Object.values(accounts).map((pubkey) => ({
              pubkey,
              isSigner: false,
              isWritable: false,
            })),
            ...remaining,
          ],
          data: Buffer.from(anchorDiscriminator(instructionName)),
        }
      },
    }
    return builder
  })
  return {
    method,
    program: { methods: { [methodName]: method } } as unknown as ReturnType<
      typeof createNftGachaProgram
    >,
  }
}

function writeU16(value: number): Buffer {
  const bytes = Buffer.alloc(2)
  bytes.writeUInt16LE(value)
  return bytes
}

function writeU32(value: number): Buffer {
  const bytes = Buffer.alloc(4)
  bytes.writeUInt32LE(value)
  return bytes
}

function metadataString(value: string): Buffer {
  const bytes = Buffer.from(value)
  return Buffer.concat([writeU32(bytes.length), bytes])
}

function fakeProgrammableMetadataAccount(
  mint: PublicKey,
  collection: PublicKey,
  ruleSet: PublicKey,
  tokenStandard = 4,
): AccountInfo<Buffer> {
  return {
    data: Buffer.concat([
      Buffer.from([4]),
      Keypair.generate().publicKey.toBuffer(),
      mint.toBuffer(),
      metadataString('NFT'),
      metadataString('NFT'),
      metadataString('https://example.com/metadata.json'),
      writeU16(0),
      Buffer.from([0]),
      Buffer.from([0, 1]),
      Buffer.from([1, 255]),
      Buffer.from([1, tokenStandard]),
      Buffer.from([1, 1]),
      collection.toBuffer(),
      Buffer.from([0]),
      Buffer.from([0]),
      Buffer.from([1, 0, 1]),
      ruleSet.toBuffer(),
    ]),
    executable: false,
    lamports: 1,
    owner: TOKEN_METADATA_PROGRAM_ID,
    rentEpoch: 0,
  }
}

function fakeHydraCrankData(instruction: {
  programId: PublicKey
  keys: { pubkey: PublicKey; isSigner: boolean; isWritable: boolean }[]
  data: Buffer
}): Buffer {
  const metas = instruction.keys.map((meta) =>
    Buffer.concat([
      Buffer.from([(meta.isSigner ? 1 : 0) | (meta.isWritable ? 2 : 0)]),
      meta.pubkey.toBuffer(),
    ]),
  )
  const region = Buffer.concat([
    writeU16(instruction.keys.length),
    ...metas,
    instruction.programId.toBuffer(),
    writeU16(instruction.data.length),
    Buffer.from(instruction.data),
  ])
  const data = Buffer.alloc(120 + region.length)
  data.writeUInt16LE(region.length, 112)
  region.copy(data, 120)
  return data
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('nft-gacha Anchor client', () => {
  it('notifies submission before transaction confirmation completes', async () => {
    let resolveConfirmation!: () => void
    const confirmation = new Promise<void>((resolve) => {
      resolveConfirmation = resolve
    })
    const onSubmitted = vi.fn()
    const completion = confirmSubmittedTransaction(
      { signature: 'signed' },
      { onSubmitted },
      () => confirmation,
    )

    expect(onSubmitted).toHaveBeenCalledWith({ signature: 'signed' })
    resolveConfirmation()
    await expect(completion).resolves.toEqual({ signature: 'signed' })
  })

  describe('wallet transaction batches', () => {
    it('batch-signs and confirms each transaction in order', async () => {
      const transactions = [
        transactionForPrograms(NFT_GACHA_PROGRAM_ID),
        transactionForPrograms(NFT_GACHA_PROGRAM_ID),
      ]
      transactions.forEach((transaction, index) => {
        vi.spyOn(transaction, 'serialize').mockReturnValue(
          Buffer.from(`signed-${index}`),
        )
      })
      const signAllTransactions = vi.fn(async (items: Transaction[]) => items)
      const sendRawTransaction = vi
        .fn()
        .mockResolvedValueOnce('signature-1')
        .mockResolvedValueOnce('signature-2')
      const confirmTransaction = vi.fn().mockResolvedValue({
        context: { slot: 1 },
        value: { err: null },
      })
      const connection = {
        sendRawTransaction,
        confirmTransaction,
        getTransaction: vi.fn(),
      } as unknown as Connection

      const signatures = await signAndSendWalletTransactionBatch(
        { signAllTransactions } as unknown as Parameters<
          typeof signAndSendWalletTransactionBatch
        >[0],
        connection,
        transactions,
        { blockhash: 'test-blockhash', lastValidBlockHeight: 123 },
      )

      expect(signatures).toEqual(['signature-1', 'signature-2'])
      expect(signAllTransactions).toHaveBeenCalledOnce()
      expect(sendRawTransaction).toHaveBeenCalledTimes(2)
      expect(confirmTransaction).toHaveBeenCalledTimes(2)
    })

    it('rejects batches larger than ten before asking the wallet to sign', async () => {
      const signAllTransactions = vi.fn()

      await expect(
        signAndSendWalletTransactionBatch(
          { signAllTransactions } as unknown as Parameters<
            typeof signAndSendWalletTransactionBatch
          >[0],
          {} as Connection,
          Array.from(
            { length: MAX_DEPOSIT_TRANSACTION_BATCH_SIZE + 1 },
            () => transactionForPrograms(NFT_GACHA_PROGRAM_ID),
          ),
          { blockhash: 'test-blockhash', lastValidBlockHeight: 123 },
        ),
      ).rejects.toThrow('at most 10 transactions')
      expect(signAllTransactions).not.toHaveBeenCalled()
    })

    it('reports confirmed progress when a later transaction fails', async () => {
      const transactions = [
        transactionForPrograms(NFT_GACHA_PROGRAM_ID),
        transactionForPrograms(NFT_GACHA_PROGRAM_ID),
      ]
      transactions.forEach((transaction) => {
        vi.spyOn(transaction, 'serialize').mockReturnValue(Buffer.from('signed'))
      })
      const connection = {
        sendRawTransaction: vi
          .fn()
          .mockResolvedValueOnce('signature-1')
          .mockResolvedValueOnce('signature-2'),
        confirmTransaction: vi
          .fn()
          .mockResolvedValueOnce({ context: { slot: 1 }, value: { err: null } })
          .mockResolvedValueOnce({
            context: { slot: 2 },
            value: { err: { InstructionError: [1, 'failed'] } },
          }),
        getTransaction: vi.fn().mockResolvedValue({ meta: { logMessages: [] } }),
      } as unknown as Connection

      await expect(
        signAndSendWalletTransactionBatch(
          {
            signAllTransactions: vi.fn(async (items: Transaction[]) => items),
          } as unknown as Parameters<typeof signAndSendWalletTransactionBatch>[0],
          connection,
          transactions,
          { blockhash: 'test-blockhash', lastValidBlockHeight: 123 },
        ),
      ).rejects.toThrow('after 1 of 2 transactions confirmed')
    })
  })

  describe('transaction confirmation errors', () => {
    it('returns after a successful confirmation without fetching logs', async () => {
      const getTransaction = vi.fn()
      const connection = {
        confirmTransaction: vi.fn().mockResolvedValue({
          context: { slot: 1 },
          value: { err: null },
        }),
        getTransaction,
      } as unknown as Connection

      await confirmTransactionOrThrow(
        connection,
        transactionForPrograms(NFT_GACHA_PROGRAM_ID),
        CONFIRMATION_STRATEGY,
      )

      expect(getTransaction).not.toHaveBeenCalled()
    })

    it('throws the NFT Gacha IDL message for a custom program error', async () => {
      const connection = {
        confirmTransaction: vi.fn().mockResolvedValue({
          context: { slot: 1 },
          value: { err: { InstructionError: [1, { Custom: 6000 }] } },
        }),
        getTransaction: vi.fn().mockRejectedValue(new Error('RPC unavailable')),
      } as unknown as Connection

      await expect(
        confirmTransactionOrThrow(
          connection,
          transactionForPrograms(
            SystemProgram.programId,
            NFT_GACHA_PROGRAM_ID,
          ),
          CONFIRMATION_STRATEGY,
        ),
      ).rejects.toThrow('Program is paused')
    })

    it('prefers the on-chain Anchor error message when logs are available', async () => {
      const connection = {
        confirmTransaction: vi.fn().mockResolvedValue({
          context: { slot: 1 },
          value: { err: { InstructionError: [0, { Custom: 6000 }] } },
        }),
        getTransaction: vi.fn().mockResolvedValue({
          meta: {
            logMessages: [
              'Program log: AnchorError caused by account: vault. Error Code: EmptyVault. Error Number: 7000. Error Message: The prize vault is empty.',
            ],
          },
        }),
      } as unknown as Connection

      await expect(
        confirmTransactionOrThrow(
          connection,
          transactionForPrograms(NFT_GACHA_PROGRAM_ID),
          CONFIRMATION_STRATEGY,
        ),
      ).rejects.toThrow('The prize vault is empty')
    })

    it('does not apply NFT Gacha IDL messages to another program', async () => {
      const connection = {
        confirmTransaction: vi.fn().mockResolvedValue({
          context: { slot: 1 },
          value: { err: { InstructionError: [0, { Custom: 6000 }] } },
        }),
        getTransaction: vi.fn().mockResolvedValue(null),
      } as unknown as Connection

      await expect(
        confirmTransactionOrThrow(
          connection,
          transactionForPrograms(SystemProgram.programId),
          CONFIRMATION_STRATEGY,
        ),
      ).rejects.toThrow('Transaction failed: {"InstructionError":[0,{"Custom":6000}]}')
    })
  })

  it('uses the IDL program address', () => {
    expect(NFT_GACHA_PROGRAM_ID.toBase58()).toBe(NFT_GACHA_IDL.address)
  })

  it('requires an explicit configured gacha config', () => {
    vi.stubEnv('NEXT_PUBLIC_GACHA_CONFIG', '')
    expect(() => resolveDefaultConfigPda()).toThrow(/NEXT_PUBLIC_GACHA_CONFIG is not set/)
  })

  it('selects the configured gacha from the shared public config', () => {
    const config = Keypair.generate().publicKey
    vi.stubEnv('NEXT_PUBLIC_GACHA_CONFIG', config.toBase58())

    expect(resolveDefaultConfigPda().equals(config)).toBe(true)
    expect(resolveDefaultConfigRef().config.equals(config)).toBe(true)
  })

  it('rejects an invalid configured gacha config', () => {
    vi.stubEnv('NEXT_PUBLIC_GACHA_CONFIG', 'not-a-public-key')
    expect(() => resolveDefaultConfigPda()).toThrow(/Invalid configured gacha config/)
  })

  it('requires an explicit matching config for gacha API requests', () => {
    const ref = makeRef()

    expect(matchesGachaConfigRequest(null, ref)).toBe(true)
    expect(matchesGachaConfigRequest('', ref)).toBe(true)
    expect(matchesGachaConfigRequest(ref.config.toBase58(), ref)).toBe(true)
    expect(
      matchesGachaConfigRequest(Keypair.generate().publicKey.toBase58(), ref),
    ).toBe(false)
  })

  it('falls back to the single default config when no config list is set', () => {
    const config = Keypair.generate().publicKey
    vi.stubEnv('NEXT_PUBLIC_GACHA_CONFIGS', '')
    vi.stubEnv('NEXT_PUBLIC_GACHA_CONFIG', config.toBase58())

    const refs = resolveConfigRefs()
    expect(refs).toHaveLength(1)
    expect(refs[0].config.equals(config)).toBe(true)
  })

  it('resolves the configured tenant list in order', () => {
    const first = Keypair.generate().publicKey
    const second = Keypair.generate().publicKey
    vi.stubEnv(
      'NEXT_PUBLIC_GACHA_CONFIGS',
      JSON.stringify([first.toBase58(), second.toBase58()]),
    )
    vi.stubEnv('NEXT_PUBLIC_GACHA_NONCES', JSON.stringify(['0', '7']))

    const refs = resolveConfigRefs()
    expect(refs.map((ref) => ref.config.toBase58())).toEqual([
      first.toBase58(),
      second.toBase58(),
    ])
    expect(resolveTenants()).toEqual([
      { nonce: '0', ref: refs[0] },
      { nonce: '7', ref: refs[1] },
    ])
    expect(() => {
      vi.stubEnv('NEXT_PUBLIC_GACHA_CONFIGS', 'not-json')
      resolveConfigRefs()
    }).toThrow(/not valid JSON/)
  })

  it('resolves requested configs against the tenant allowlist', () => {
    const first = Keypair.generate().publicKey
    const second = Keypair.generate().publicKey
    vi.stubEnv(
      'NEXT_PUBLIC_GACHA_CONFIGS',
      JSON.stringify([first.toBase58(), second.toBase58()]),
    )

    expect(resolveConfigRefFromRequest(null)?.config.equals(first)).toBe(true)
    expect(resolveConfigRefFromRequest('')?.config.equals(first)).toBe(true)
    expect(
      resolveConfigRefFromRequest(second.toBase58())?.config.equals(second),
    ).toBe(true)
    expect(
      resolveConfigRefFromRequest(Keypair.generate().publicKey.toBase58()),
    ).toBeNull()
  })

  it('merges leaderboard rows per user across configs', () => {
    const shared = Keypair.generate().publicKey
    const solo = Keypair.generate().publicKey
    const row = (
      user: PublicKey,
      ownPoints: number,
      referralPoints: number,
    ): ReferralLeaderboardEntry => {
      const profile = Keypair.generate().publicKey
      return {
        profile,
        profiles: [profile],
        user,
        totalPoints: new BN(ownPoints + referralPoints),
        ownPoints: new BN(ownPoints),
        referralPoints: new BN(referralPoints),
        ownSpins: new BN(1),
        referredSpins: new BN(0),
      }
    }

    const merged = mergeReferralLeaderboards([
      row(shared, 100, 0),
      row(solo, 150, 25),
      row(shared, 200, 50),
    ])

    expect(merged).toHaveLength(2)
    expect(merged[0].user.equals(shared)).toBe(true)
    expect(merged[0].totalPoints.toNumber()).toBe(350)
    expect(merged[0].ownPoints.toNumber()).toBe(300)
    expect(merged[0].referralPoints.toNumber()).toBe(50)
    expect(merged[0].ownSpins.toNumber()).toBe(2)
    expect(merged[0].profiles).toHaveLength(2)
    expect(merged[1].user.equals(solo)).toBe(true)
    expect(merged[1].totalPoints.toNumber()).toBe(175)

    // A single-config leaderboard passes through unchanged.
    const single = [row(shared, 100, 0)]
    expect(mergeReferralLeaderboards(single)).toEqual(single)
  })

  it('counts unique users from profile pubkeys alone', async () => {
    const ref = makeRef(2)
    const getProgramAccounts = vi
      .fn()
      .mockResolvedValue([{ pubkey: Keypair.generate().publicKey }, { pubkey: Keypair.generate().publicKey }])

    const count = await countReferralProfiles(
      { getProgramAccounts } as unknown as Connection,
      ref,
    )

    expect(count).toBe(2)
    const [programId, options] = getProgramAccounts.mock.calls[0]
    expect(programId.equals(NFT_GACHA_PROGRAM_ID)).toBe(true)
    // Zero-length dataSlice: the RPC must return pubkeys only, no data.
    expect(options.dataSlice).toEqual({ offset: 0, length: 0 })
    expect(options.filters).toEqual([
      {
        memcmp: {
          offset: 0,
          bytes: utils.bytes.bs58.encode(
            createHash('sha256')
              .update('account:ReferralProfile')
              .digest()
              .subarray(0, 8),
          ),
        },
      },
      { memcmp: { offset: 8, bytes: ref.config.toBase58() } },
    ])
  })

  it('derives every child from the config seeds', () => {
    const operator = Keypair.generate().publicKey
    const user = Keypair.generate().publicKey
    const mint = Keypair.generate().publicKey
    const nonce = new BN(42)
    const nonceSeed = nonce.toArrayLike(Buffer, 'le', 8)
    const config = configPda(operator, nonce)
    const ref = { config }

    expect(config.equals(PublicKey.findProgramAddressSync(
      [Buffer.from('config'), operator.toBuffer(), nonceSeed],
      NFT_GACHA_PROGRAM_ID,
    )[0])).toBe(true)
    expect(treasuryPda(ref).equals(PublicKey.findProgramAddressSync(
      [Buffer.from('treasury'), config.toBuffer()],
      NFT_GACHA_PROGRAM_ID,
    )[0])).toBe(true)
    expect(vaultAuthorityPda(ref).equals(PublicKey.findProgramAddressSync(
      [Buffer.from('vault'), config.toBuffer()],
      NFT_GACHA_PROGRAM_ID,
    )[0])).toBe(true)
    expect(bucketPda(TIER_EPIC, ref).equals(PublicKey.findProgramAddressSync(
      [Buffer.from('inv'), config.toBuffer(), Buffer.from([TIER_EPIC])],
      NFT_GACHA_PROGRAM_ID,
    )[0])).toBe(true)
    expect(prizeRecordPda(mint, ref).equals(PublicKey.findProgramAddressSync(
      [Buffer.from('prize'), config.toBuffer(), mint.toBuffer()],
      NFT_GACHA_PROGRAM_ID,
    )[0])).toBe(true)
    expect(ticketPda(user, nonce, ref).equals(PublicKey.findProgramAddressSync(
      [Buffer.from('rip'), config.toBuffer(), user.toBuffer(), nonceSeed],
      NFT_GACHA_PROGRAM_ID,
    )[0])).toBe(true)
    expect(referralProfilePda(user, ref).equals(
      PublicKey.findProgramAddressSync(
        [Buffer.from('referral'), config.toBuffer(), user.toBuffer()],
        NFT_GACHA_PROGRAM_ID,
      )[0],
    )).toBe(true)

    const other = makeRef(43)
    expect(treasuryPda(ref).equals(treasuryPda(other))).toBe(false)
    expect(prizeRecordPda(mint, ref).equals(prizeRecordPda(mint, other))).toBe(false)
  })

  it('classifies programmable NFTs generically', async () => {
    const mint = Keypair.generate().publicKey
    const collection = Keypair.generate().publicKey
    const ruleSet = Keypair.generate().publicKey
    const getParsedAccountInfo = vi.fn(async () => ({
      value: {
        owner: TOKEN_PROGRAM_ID,
        data: {
          parsed: {
            type: 'mint',
            info: {
              decimals: 0,
              supply: '1',
              mintAuthority: Keypair.generate().publicKey.toBase58(),
            },
          },
        },
      },
    }))
    const getAccountInfo = vi.fn(async () =>
      fakeProgrammableMetadataAccount(mint, collection, ruleSet, 5),
    )
    const connection = { getParsedAccountInfo, getAccountInfo } as unknown as Connection

    const nftKind = await fetchNftTransferKind(connection, mint)

    expect(typeof nftKind).toBe('object')
    if (typeof nftKind !== 'object') throw new Error('Expected generic pNFT kind')
    expect(nftKind.kind).toBe('programmable')
    expect(nftKind.ruleSet?.equals(ruleSet)).toBe(true)
    expect(nftKind.collection?.equals(collection)).toBe(true)
    expect(nftKind.collectionVerified).toBe(true)
    expect(getAccountInfo).toHaveBeenCalledWith(metadataPda(mint), 'confirmed')
  })

  it('classifies a mint with no metadata and no authority as classic', async () => {
    const mint = Keypair.generate().publicKey
    const getParsedAccountInfo = vi.fn(async () => ({
      value: {
        owner: TOKEN_PROGRAM_ID,
        data: {
          parsed: {
            type: 'mint',
            info: { decimals: 0, supply: '1', mintAuthority: null },
          },
        },
      },
    }))
    const getAccountInfo = vi.fn(async () => null)
    const connection = { getParsedAccountInfo, getAccountInfo } as unknown as Connection

    await expect(fetchNftTransferKind(connection, mint)).resolves.toBe('classic')
  })

  it('classifies a pNFT from raw SPL mint data when the RPC cannot parse it', async () => {
    const mint = Keypair.generate().publicKey
    const collection = Keypair.generate().publicKey
    const ruleSet = Keypair.generate().publicKey
    const mintData = rawMintData()
    const getParsedAccountInfo = vi.fn(async () => {
      throw new Error('jsonParsed is unavailable')
    })
    const getAccountInfo = vi.fn(async (address: PublicKey) =>
      address.equals(mint)
        ? ({ owner: TOKEN_PROGRAM_ID, data: mintData } as AccountInfo<Buffer>)
        : fakeProgrammableMetadataAccount(mint, collection, ruleSet, 4),
    )
    const connection = { getParsedAccountInfo, getAccountInfo } as unknown as Connection

    const nftKind = await fetchNftTransferKind(connection, mint)

    expect(typeof nftKind).toBe('object')
    if (typeof nftKind !== 'object') throw new Error('Expected generic pNFT kind')
    expect(nftKind.ruleSet?.equals(ruleSet)).toBe(true)
    expect(nftKind.collection?.equals(collection)).toBe(true)
    expect(getAccountInfo).toHaveBeenCalledWith(mint, 'confirmed')
    expect(getAccountInfo).toHaveBeenCalledWith(metadataPda(mint), 'confirmed')
  })

  it('rejects malformed or uninitialized raw SPL mint data', () => {
    expect(decodeNftMintAccountData(rawMintData())).toEqual({
      decimals: 0,
      supply: '1',
    })
    expect(decodeNftMintAccountData(Buffer.alloc(81))).toBeNull()
    expect(
      decodeNftMintAccountData(rawMintData({ initialized: false })),
    ).toBeNull()
  })

  it('retries an absent mint before failing with a retryable message', async () => {
    const mint = Keypair.generate().publicKey
    const getParsedAccountInfo = vi.fn(async () => ({ value: null }))
    const getAccountInfo = vi.fn(async () => null)
    const connection = {
      getParsedAccountInfo,
      getAccountInfo,
    } as unknown as Connection

    await expect(fetchNftTransferKind(connection, mint)).rejects.toThrow(
      'Please try again in a moment.',
    )
    // One retry: both lookups ran twice before giving up.
    expect(getParsedAccountInfo).toHaveBeenCalledTimes(2)
    expect(getAccountInfo).toHaveBeenCalledTimes(2)
  })

  it('recovers when the mint reappears on the retry', async () => {
    const mint = Keypair.generate().publicKey
    const getParsedAccountInfo = vi
      .fn(async (): Promise<{ value: unknown }> => ({ value: null }))
      .mockResolvedValueOnce({ value: null })
      .mockResolvedValue({
        value: {
          owner: TOKEN_PROGRAM_ID,
          data: {
            parsed: { type: 'mint', info: { decimals: 0, supply: '1' } },
          },
        },
      })
    const getAccountInfo = vi.fn(async () => null)
    const connection = { getParsedAccountInfo, getAccountInfo } as unknown as Connection

    await expect(fetchNftTransferKind(connection, mint)).resolves.toBe('classic')
    expect(getParsedAccountInfo).toHaveBeenCalledTimes(2)
  })
  it('classifies a one-of-one controlled by its Master Edition as classic', async () => {
    const mint = Keypair.generate().publicKey
    const getParsedAccountInfo = vi.fn(async () => ({
      value: {
        owner: TOKEN_PROGRAM_ID,
        data: {
          parsed: {
            type: 'mint',
            info: {
              decimals: 0,
              supply: '1',
              mintAuthority: masterEditionPda(mint).toBase58(),
            },
          },
        },
      },
    }))
    const getAccountInfo = vi.fn(async () => null)
    const connection = { getParsedAccountInfo, getAccountInfo } as unknown as Connection

    await expect(fetchNftTransferKind(connection, mint)).resolves.toBe('classic')
  })

  it('classifies a one-of-one with an unrelated active mint authority as classic', async () => {
    const mint = Keypair.generate().publicKey
    const getParsedAccountInfo = vi.fn(async () => ({
      value: {
        owner: TOKEN_PROGRAM_ID,
        data: {
          parsed: {
            type: 'mint',
            info: {
              decimals: 0,
              supply: '1',
              mintAuthority: Keypair.generate().publicKey.toBase58(),
            },
          },
        },
      },
    }))
    const getAccountInfo = vi.fn(async () => null)
    const connection = { getParsedAccountInfo, getAccountInfo } as unknown as Connection

    await expect(fetchNftTransferKind(connection, mint)).resolves.toBe('classic')
  })

  it('derives every rip child from the selected config', () => {
    const payer = Keypair.generate().publicKey
    const ref = makeRef(9)
    const config = fakeConfig()
    const ticketNonce = new BN(42)
    const accounts = deriveRipAccounts(payer, config, ref, ticketNonce)

    expect(accounts.config.equals(ref.config)).toBe(true)
    expect(accounts.treasury.equals(treasuryPda(ref))).toBe(true)
    expect(accounts.ticket.equals(ticketPda(payer, ticketNonce, ref))).toBe(true)
    expect(accounts.bucketCommon.equals(bucketPda(0, ref))).toBe(true)
    expect(accounts.bucketRare.equals(bucketPda(1, ref))).toBe(true)
    expect(accounts.bucketEpic.equals(bucketPda(2, ref))).toBe(true)
    expect(accounts.bucketLegendary.equals(bucketPda(3, ref))).toBe(true)
    expect(accounts.crank.equals(hydraCrankPda(accounts.ticket))).toBe(true)
    expect(accounts.hydraProgram.equals(HYDRA_PROGRAM_ID)).toBe(true)
    expect(accounts.vrfProgram.equals(VRF_PROGRAM_ID)).toBe(true)
    expect(accounts.slotHashes.equals(SLOT_HASHES_PUBKEY)).toBe(true)
  })

  it('builds rip through the Anchor IDL with the strict account set', async () => {
    const program = createNftGachaProgram()
    const payer = Keypair.generate().publicKey
    const config = fakeConfig()
    const ref = makeRef(4)
    const clientSeed = Array.from({ length: 32 }, (_, index) => index)
    const { instruction, accounts } = await buildRipInstruction(
      program,
      payer,
      config,
      clientSeed,
      null,
      ref,
    )
    const metas = instruction.keys.map((meta) => meta.pubkey.toBase58())

    expect(instruction.programId.equals(NFT_GACHA_PROGRAM_ID)).toBe(true)
    expect([...instruction.data.subarray(0, 8)]).toEqual(discriminator('rip'))
    expect(instruction.keys[0]).toMatchObject({
      isSigner: true,
      isWritable: true,
    })
    expect(metas).toContain(accounts.ticket.toBase58())
    expect(metas).toContain(accounts.crank.toBase58())
    expect(metas).toContain(accounts.bucketCommon.toBase58())
    expect(metas).toContain(accounts.bucketLegendary.toBase58())
    expect(metas).toContain(HYDRA_PROGRAM_ID.toBase58())
    expect(metas).toContain(VRF_PROGRAM_ID.toBase58())
    expect(metas).toContain(SystemProgram.programId.toBase58())
  })

  it('derives every turbo rip child from the selected config, without a crank', () => {
    const payer = Keypair.generate().publicKey
    const ref = makeRef(11)
    const config = fakeConfig()
    const ticketNonce = new BN(7)
    const accounts = deriveTurboRipAccounts(payer, config, ref, ticketNonce)

    expect(accounts.config.equals(ref.config)).toBe(true)
    expect(accounts.treasury.equals(treasuryPda(ref))).toBe(true)
    expect(
      accounts.ticket.equals(turboTicketPda(payer, ticketNonce, ref)),
    ).toBe(true)
    // The turbo ticket lives under its own seed family.
    expect(
      accounts.ticket.equals(ticketPda(payer, ticketNonce, ref)),
    ).toBe(false)
    expect(accounts.bucketCommon.equals(bucketPda(0, ref))).toBe(true)
    expect(accounts.bucketLegendary.equals(bucketPda(3, ref))).toBe(true)
    expect(accounts.hydraProgram.equals(HYDRA_PROGRAM_ID)).toBe(true)
    expect(accounts.vrfProgram.equals(VRF_PROGRAM_ID)).toBe(true)
    expect(accounts.slotHashes.equals(SLOT_HASHES_PUBKEY)).toBe(true)
    // Per-attempt cranks are derived inside the VRF callback, not passed in.
    expect('crank' in accounts).toBe(false)
  })

  it('builds turbo rip through the Anchor IDL with attempts and threshold', async () => {
    const program = createNftGachaProgram()
    const payer = Keypair.generate().publicKey
    const config = fakeConfig()
    const ref = makeRef(5)
    const clientSeed = Array.from({ length: 32 }, (_, index) => index)
    const ticketNonce = new BN(77)
    const { instruction, accounts } = await buildTurboRipInstruction(
      program,
      payer,
      config,
      clientSeed,
      MAX_TURBO_ATTEMPTS,
      TIER_EPIC,
      ref,
      null,
      undefined,
      ticketNonce,
    )
    const metas = instruction.keys.map((meta) => meta.pubkey.toBase58())

    expect(instruction.programId.equals(NFT_GACHA_PROGRAM_ID)).toBe(true)
    expect([...instruction.data.subarray(0, 8)]).toEqual(
      discriminator('turbo_rip'),
    )
    // args: client_seed (32) + attempts (1) + min_deliver_tier (1) + ticket_nonce (8)
    expect(instruction.data.length).toBe(8 + 32 + 1 + 1 + 8)
    expect(instruction.data[8 + 32]).toBe(MAX_TURBO_ATTEMPTS)
    expect(instruction.data[8 + 33]).toBe(TIER_EPIC)
    expect([...instruction.data.subarray(8 + 34, 8 + 42)]).toEqual([
      ...ticketNonce.toArrayLike(Buffer, 'le', 8),
    ])
    expect(
      accounts.ticket.equals(turboTicketPda(payer, ticketNonce, ref)),
    ).toBe(true)
    expect(metas).toContain(accounts.ticket.toBase58())
    expect(metas).toContain(HYDRA_PROGRAM_ID.toBase58())
    expect(metas).toContain(VRF_PROGRAM_ID.toBase58())

    await expect(
      buildTurboRipInstruction(
        program,
        payer,
        config,
        clientSeed,
        MAX_TURBO_ATTEMPTS + 1,
        0,
        ref,
      ),
    ).rejects.toThrow(/attempts/)
    await expect(
      buildTurboRipInstruction(program, payer, config, clientSeed, 1, 4, ref),
    ).rejects.toThrow(/min_deliver_tier/)
  })

  it('adds referral profile accounts to turbo rip like a plain rip', async () => {
    const program = createNftGachaProgram()
    const payer = Keypair.generate().publicKey
    const referrer = Keypair.generate().publicKey
    const ref = makeRef(5)
    const referrerProfile = referralProfilePda(referrer, ref)
    const profile: ReferralProfileAccount = {
      config: ref.config,
      user: payer,
      referrer,
      referrerProfile,
      ownSpins: new BN(0),
      referredSpins: new BN(0),
      ownPoints: new BN(0),
      referralPoints: new BN(0),
      freeSpins: new BN(0),
      bump: 255,
    }
    const clientSeed = Array.from({ length: 32 }, () => 3)
    const { instruction } = await buildTurboRipInstruction(
      program,
      payer,
      fakeConfig(),
      clientSeed,
      MAX_TURBO_ATTEMPTS,
      0,
      ref,
      profile,
    )
    const remaining = instruction.keys.slice(-2)

    expect(remaining.map((meta) => meta.pubkey.toBase58())).toEqual([
      referralProfilePda(payer, ref).toBase58(),
      referrerProfile.toBase58(),
    ])
    expect(remaining.every((meta) => meta.isWritable)).toBe(true)

    // Without a profile no referral accounts are appended.
    const { instruction: bare } = await buildTurboRipInstruction(
      program,
      payer,
      fakeConfig(),
      clientSeed,
      1,
      0,
      ref,
    )
    expect(
      bare.keys.some((meta) =>
        meta.pubkey.equals(referralProfilePda(payer, ref)),
      ),
    ).toBe(false)
  })

  it('names turbo statuses and attempt kinds from Anchor enum objects', () => {
    expect(turboStatusName({ pending: {} })).toBe('pending')
    expect(turboStatusName({ scheduled: {} })).toBe('scheduled')
    expect(turboStatusName(null)).toBe('unknown')
    expect(turboAttemptKindName({ deliver: {} })).toBe('deliver')
    expect(turboAttemptKindName({ instantBuyback: {} })).toBe('instantBuyback')
    expect(turboAttemptKindName({ undecided: {} })).toBe('undecided')
    expect(turboAttemptKindName(undefined)).toBe('unknown')
  })

  it('builds referral profile init with the saved referrer PDA', async () => {
    const program = createNftGachaProgram()
    const user = Keypair.generate().publicKey
    const referrer = Keypair.generate().publicKey
    const ref = makeRef(3)
    const { instruction, accounts } = await buildInitReferralProfileInstruction(
      program,
      user,
      referrer,
      ref,
    )
    const referrerProfile = referralProfilePda(referrer, ref)
    const referrerMeta = instruction.keys.find((meta) =>
      meta.pubkey.equals(referrerProfile),
    )

    expect(instruction.programId.equals(NFT_GACHA_PROGRAM_ID)).toBe(true)
    expect([...instruction.data.subarray(0, 8)]).toEqual(
      discriminator('init_referral_profile'),
    )
    expect(accounts.config.equals(ref.config)).toBe(true)
    expect(accounts.profile.equals(referralProfilePda(user, ref))).toBe(true)
    expect(referrerMeta).toMatchObject({
      isSigner: false,
      isWritable: false,
    })
  })

  it('explains an unfunded referral setup before wallet preflight', async () => {
    const user = Keypair.generate().publicKey
    const getBalance = vi.fn().mockResolvedValue(0)

    await expect(
      sendInitReferralProfilesTransaction(
        { publicKey: user } as never,
        { getBalance } as unknown as Connection,
        undefined,
        [makeRef(4)],
      ),
    ).rejects.toThrow(/Not enough SOL to create your referral profile/)

    expect(getBalance).toHaveBeenCalledWith(user, 'confirmed')
  })

  it('adds referral profile accounts to rip when initialized', async () => {
    const program = createNftGachaProgram()
    const payer = Keypair.generate().publicKey
    const referrer = Keypair.generate().publicKey
    const ref = makeRef(5)
    const referrerProfile = referralProfilePda(referrer, ref)
    const profile: ReferralProfileAccount = {
      config: ref.config,
      user: payer,
      referrer,
      referrerProfile,
      ownSpins: new BN(0),
      referredSpins: new BN(0),
      ownPoints: new BN(0),
      referralPoints: new BN(0),
      freeSpins: new BN(0),
      bump: 255,
    }
    const remaining = deriveRipReferralAccounts(payer, profile, ref)
    const { instruction } = await buildRipInstruction(
      program,
      payer,
      fakeConfig(),
      Array.from({ length: 32 }, () => 1),
      profile,
      ref,
    )
    const metas = instruction.keys.map((meta) => ({
      key: meta.pubkey.toBase58(),
      writable: meta.isWritable,
    }))

    expect(remaining.map((meta) => meta.pubkey.toBase58())).toEqual([
      referralProfilePda(payer, ref).toBase58(),
      referrerProfile.toBase58(),
    ])
    expect(metas).toContainEqual({
      key: referralProfilePda(payer, ref).toBase58(),
      writable: true,
    })
    expect(metas).toContainEqual({
      key: referrerProfile.toBase58(),
      writable: true,
    })
  })

  it('adds the profile created earlier in a first-rip transaction', async () => {
    const program = createNftGachaProgram()
    const payer = Keypair.generate().publicKey
    const referrer = Keypair.generate().publicKey
    const ref = makeRef(6)
    const { instruction } = await buildRipInstruction(
      program,
      payer,
      fakeConfig(),
      Array.from({ length: 32 }, () => 2),
      null,
      ref,
      referrer,
    )
    const remaining = instruction.keys.slice(-2)

    expect(remaining.map((meta) => meta.pubkey.toBase58())).toEqual([
      referralProfilePda(payer, ref).toBase58(),
      referralProfilePda(referrer, ref).toBase58(),
    ])
    expect(remaining.every((meta) => meta.isWritable)).toBe(true)
  })

  it('prepares profile initialization before a fresh wallet rip', async () => {
    const program = createNftGachaProgram()
    const payer = Keypair.generate().publicKey
    const ref = makeRef(7)
    vi.spyOn(
      program.account.referralProfile,
      'fetchNullable',
    ).mockResolvedValue(null)

    const prepared = await prepareRipTransaction(
      program,
      payer,
      fakeConfig(),
      Array.from({ length: 32 }, () => 3),
      ref,
      null,
    )

    expect(prepared.instructions).toHaveLength(2)
    expect([...prepared.instructions[0].data.subarray(0, 8)]).toEqual(
      discriminator('init_referral_profile'),
    )
    expect([...prepared.instructions[1].data.subarray(0, 8)]).toEqual(
      discriminator('rip'),
    )
    expect(prepared.createsReferralProfile).toBe(true)
    expect(prepared.referralProfileRentLamports).toBe(
      REFERRAL_PROFILE_RENT_LAMPORTS,
    )
    expect(
      prepared.instructions[1].keys.some((meta) =>
        meta.pubkey.equals(referralProfilePda(payer, ref)),
      ),
    ).toBe(true)
  })

  it('reuses an existing profile without another initialization instruction', async () => {
    const program = createNftGachaProgram()
    const payer = Keypair.generate().publicKey
    const referrer = Keypair.generate().publicKey
    const ref = makeRef(8)
    const profile: ReferralProfileAccount = {
      config: ref.config,
      user: payer,
      referrer,
      referrerProfile: referralProfilePda(referrer, ref),
      ownSpins: new BN(2),
      referredSpins: new BN(1),
      ownPoints: new BN(200),
      referralPoints: new BN(25),
      freeSpins: new BN(0),
      bump: 255,
    }
    vi.spyOn(
      program.account.referralProfile,
      'fetchNullable',
    ).mockResolvedValue(profile)

    const prepared = await prepareRipTransaction(
      program,
      payer,
      fakeConfig(),
      Array.from({ length: 32 }, () => 4),
      ref,
    )

    expect(prepared.instructions).toHaveLength(1)
    expect([...prepared.instructions[0].data.subarray(0, 8)]).toEqual(
      discriminator('rip'),
    )
    expect(prepared.referralProfile).toBe(profile)
    expect(prepared.createsReferralProfile).toBe(false)
    expect(prepared.referralProfileRentLamports).toBe(0)
  })

  it('uses the fixed one-time referral profile cost', () => {
    expect(REFERRAL_PROFILE_RENT_LAMPORTS).toBe(2_000_000)
  })

  it('keeps referral points and referrers isolated by config', () => {
    const user = Keypair.generate().publicKey
    const referrer = Keypair.generate().publicKey
    const refA = makeRef(1)
    const refB = makeRef(2)
    const profile: ReferralProfileAccount = {
      config: refA.config,
      user,
      referrer,
      referrerProfile: referralProfilePda(referrer, refA),
      ownSpins: new BN(4),
      referredSpins: new BN(2),
      ownPoints: new BN(400),
      referralPoints: new BN(50),
      freeSpins: new BN(0),
      bump: 255,
    }

    expect(
      deriveRipReferralAccounts(user, profile, refA).map((meta) =>
        meta.pubkey.toBase58(),
      ),
    ).toEqual([
      referralProfilePda(user, refA).toBase58(),
      referralProfilePda(referrer, refA).toBase58(),
    ])
    expect(deriveRipReferralAccounts(user, profile, refB)).toEqual([])
  })

  it('builds config initialization with scoped treasury and vault', async () => {
    const { program, method } = mockProgramMethod(
      'initializeConfig',
      'initialize_config',
    )
    const operator = Keypair.generate().publicKey
    const nonce = new BN(17)
    const args = {
      vrfOracleQueue: Keypair.generate().publicKey,
      priceLamports: new BN(100_000_000),
      tierOdds: [5500, 2500, 1800, 200] as [number, number, number, number],
      buybackBps: 8500,
      treasuryReserve: new BN(0),
      hydraPriorityTip: new BN(0),
      name: 'Test Pack',
      buybackWindowSeconds: new BN(172_800),
    }
    const expected = deriveInitializeConfigAccounts(operator, nonce)
    const { instruction, accounts, config } =
      await buildInitializeConfigInstruction(program, operator, nonce, args)
    const ref = { config }

    expect([...instruction.data.subarray(0, 8)]).toEqual(
      anchorDiscriminator('initialize_config'),
    )
    expect(method).toHaveBeenCalledWith(nonce, args)
    expect(config.equals(configPda(operator, nonce))).toBe(true)
    expect(accounts.config.equals(expected.config)).toBe(true)
    expect(accounts.treasury.equals(treasuryPda(ref))).toBe(true)
    expect(accounts.vaultAuthority.equals(vaultAuthorityPda(ref))).toBe(true)
  })

  it('builds bucket initialization through the init_bucket instruction', async () => {
    const program = createNftGachaProgram()
    const admin = Keypair.generate().publicKey
    const ref = makeRef(18)

    const bucket = await buildInitBucketInstruction(program, admin, TIER_EPIC, ref)
    const growBucket = await buildGrowBucketInstruction(program, admin, TIER_EPIC, ref)

    expect([...bucket.instruction.data.subarray(0, 8)]).toEqual(
      discriminator('init_bucket'),
    )
    expect(bucket.instruction.data[8]).toBe(TIER_EPIC)
    expect(bucket.accounts.config.equals(ref.config)).toBe(true)
    expect(bucket.accounts.bucket.equals(bucketPda(TIER_EPIC, ref))).toBe(true)
    expect([...growBucket.instruction.data.subarray(0, 8)]).toEqual(
      discriminator('grow_bucket'),
    )
    expect(growBucket.accounts.bucket.equals(bucketPda(TIER_EPIC, ref))).toBe(true)
  })

  it('builds multiple typed config updates in one instruction', async () => {
    const program = createNftGachaProgram()
    const admin = Keypair.generate().publicKey
    const ref = makeRef(6)
    const updates: ConfigUpdate[] = [
      { priceLamports: { value: new BN(3_500_000_000) } },
      { tierOdds: { value: [7000, 2200, 600, 200] } },
      { treasuryReserve: { value: new BN(100_000_000) } },
      { hydraPriorityTip: { value: new BN(50_000) } },
      { buybackBps: { value: 4200 } },
      { name: { value: 'Renamed' } },
    ]
    const { instruction, accounts } = await buildUpdateConfigInstruction(
      program,
      admin,
      updates,
      ref,
    )
    expect(accounts.operatorRecord).toBeNull()

    const operator = Keypair.generate().publicKey
    const operatorUpdate = await buildUpdateConfigInstruction(
      program,
      operator,
      updates,
      ref,
      true,
    )
    expect(
      operatorUpdate.accounts.operatorRecord?.equals(
        operatorRecordPda(operator, ref),
      ),
    ).toBe(true)

    expect([...instruction.data.subarray(0, 8)]).toEqual(
      discriminator('update_config'),
    )
    const coder = program.coder.instruction as typeof program.coder.instruction & {
      decode(data: Buffer): unknown
    }
    const decoded = coder.decode(instruction.data) as {
      name: string
      data: { updates: ConfigUpdate[] }
    }
    expect(decoded.name).toBe('updateConfig')
    expect(decoded.data.updates.map((update) => Object.keys(update)[0])).toEqual([
      'priceLamports',
      'tierOdds',
      'treasuryReserve',
      'hydraPriorityTip',
      'buybackBps',
      'name',
    ])
    expect(
      (
        decoded.data.updates[0] as {
          priceLamports: { value: BN }
        }
      ).priceLamports.value.eq(new BN(3_500_000_000)),
    ).toBe(true)
    expect(
      (
        decoded.data.updates[1] as {
          tierOdds: { value: [number, number, number, number] }
        }
      ).tierOdds.value,
    ).toEqual([7000, 2200, 600, 200])
    expect(
      (
        decoded.data.updates[2] as {
          treasuryReserve: { value: BN }
        }
      ).treasuryReserve.value.eq(new BN(100_000_000)),
    ).toBe(true)
    expect(
      (
        decoded.data.updates[3] as {
          hydraPriorityTip: { value: BN }
        }
      ).hydraPriorityTip.value.eq(new BN(50_000)),
    ).toBe(true)
    expect(
      (
        decoded.data.updates[4] as {
          buybackBps: { value: number }
        }
      ).buybackBps.value,
    ).toBe(4200)
    expect(
      (decoded.data.updates[5] as { name: { value: string } }).name.value,
    ).toBe('Renamed')
  })

  it('builds update prize price against the config-scoped prize record', async () => {
    const program = createNftGachaProgram()
    const admin = Keypair.generate().publicKey
    const mint = Keypair.generate().publicKey
    const ref = makeRef(18)

    const { instruction, accounts } = await buildUpdatePrizePriceInstruction(
      program,
      admin,
      mint,
      new BN(2_500_000_000),
      ref,
    )

    expect([...instruction.data.subarray(0, 8)]).toEqual(
      discriminator('update_prize_price'),
    )
    expect(instruction.data).toHaveLength(16)
    expect(instruction.data.readBigUInt64LE(8)).toBe(BigInt(2_500_000_000))
    expect(accounts.config.equals(ref.config)).toBe(true)
    expect(accounts.prizeRecord.equals(prizeRecordPda(mint, ref))).toBe(true)
    const metas = instruction.keys.map((meta) => meta.pubkey.toBase58())
    expect(metas).toContain(accounts.prizeRecord.toBase58())
    expect(
      instruction.keys.find((meta) => meta.pubkey.equals(accounts.prizeRecord))
        ?.isWritable,
    ).toBe(true)
  })

  it('omits the operator record when the admin updates a price', async () => {
    const program = createNftGachaProgram()
    const admin = Keypair.generate().publicKey
    const mint = Keypair.generate().publicKey
    const ref = makeRef(7)

    const { accounts } = await buildUpdatePrizePriceInstruction(
      program,
      admin,
      mint,
      new BN(1),
      ref,
    )

    expect(accounts.operatorRecord).toBeNull()
  })

  it('binds the operator record to the signer when acting as an operator', async () => {
    const program = createNftGachaProgram()
    const operator = Keypair.generate().publicKey
    const mint = Keypair.generate().publicKey
    const ref = makeRef(8)

    const { accounts } = await buildUpdatePrizePriceInstruction(
      program,
      operator,
      mint,
      new BN(1),
      ref,
      true,
    )

    expect(accounts.operatorRecord?.equals(operatorRecordPda(operator, ref))).toBe(true)
  })

  it('builds move_prize between the two tier buckets', async () => {
    const program = createNftGachaProgram()
    const admin = Keypair.generate().publicKey
    const mint = Keypair.generate().publicKey
    const ref = makeRef(23)

    const { instruction, accounts } = await buildMovePrizeInstruction(
      program,
      admin,
      mint,
      0,
      2,
      ref,
    )

    expect([...instruction.data.subarray(0, 8)]).toEqual(discriminator('move_prize'))
    // new_tier (u8) + None bucket_index (1-byte option tag)
    expect(instruction.data).toHaveLength(10)
    expect(instruction.data.readUInt8(8)).toBe(2)
    expect(instruction.data.readUInt8(9)).toBe(0)
    expect(accounts.config.equals(ref.config)).toBe(true)
    expect(accounts.operatorRecord).toBeNull()
    expect(accounts.prizeRecord.equals(prizeRecordPda(mint, ref))).toBe(true)
    expect(accounts.sourceBucket.equals(bucketPda(0, ref))).toBe(true)
    expect(accounts.destinationBucket.equals(bucketPda(2, ref))).toBe(true)
    for (const writable of [
      accounts.prizeRecord,
      accounts.sourceBucket,
      accounts.destinationBucket,
    ]) {
      expect(
        instruction.keys.find((meta) => meta.pubkey.equals(writable))?.isWritable,
      ).toBe(true)
    }
  })

  it('encodes the move_prize bucket index hint and operator record', async () => {
    const program = createNftGachaProgram()
    const operator = Keypair.generate().publicKey
    const mint = Keypair.generate().publicKey
    const ref = makeRef(24)

    const { instruction, accounts } = await buildMovePrizeInstruction(
      program,
      operator,
      mint,
      3,
      1,
      ref,
      true,
      7,
    )

    // new_tier (u8) + Some(bucket_index): option tag + u32
    expect(instruction.data).toHaveLength(14)
    expect(instruction.data.readUInt8(8)).toBe(1)
    expect(instruction.data.readUInt8(9)).toBe(1)
    expect(instruction.data.readUInt32LE(10)).toBe(7)
    expect(accounts.operatorRecord?.equals(operatorRecordPda(operator, ref))).toBe(true)
    expect(accounts.sourceBucket.equals(bucketPda(3, ref))).toBe(true)
    expect(accounts.destinationBucket.equals(bucketPda(1, ref))).toBe(true)
  })

  it('builds add_operator scoped to the config and granted key', async () => {
    const program = createNftGachaProgram()
    const admin = Keypair.generate().publicKey
    const operator = Keypair.generate().publicKey
    const ref = makeRef(21)

    const { instruction, accounts } = await buildAddOperatorInstruction(
      program,
      admin,
      operator,
      ref,
    )

    expect([...instruction.data.subarray(0, 8)]).toEqual(discriminator('add_operator'))
    expect(accounts.admin.equals(admin)).toBe(true)
    expect(accounts.config.equals(ref.config)).toBe(true)
    expect(accounts.operatorRecord.equals(operatorRecordPda(operator, ref))).toBe(true)
    // The record is scoped: the same key on another config resolves elsewhere.
    expect(accounts.operatorRecord.equals(operatorRecordPda(operator, makeRef(22)))).toBe(
      false,
    )
  })

  it('builds award_free_spins against the recipient profile PDA', async () => {
    const program = createNftGachaProgram()
    const admin = Keypair.generate().publicKey
    const user = Keypair.generate().publicKey
    const ref = makeRef(23)

    const { instruction, accounts } = await buildAwardFreeSpinsInstruction(
      program,
      admin,
      user,
      new BN(3),
      ref,
    )

    expect([...instruction.data.subarray(0, 8)]).toEqual(
      discriminator('award_free_spins'),
    )
    expect(instruction.data).toHaveLength(16)
    expect(instruction.data.readBigUInt64LE(8)).toBe(BigInt(3))
    expect(accounts.operatorRecord).toBeNull()
    expect(accounts.config.equals(ref.config)).toBe(true)
    expect(accounts.profile.equals(referralProfilePda(user, ref))).toBe(true)
    expect(
      instruction.keys.find((meta) => meta.pubkey.equals(accounts.profile))
        ?.isWritable,
    ).toBe(true)
  })

  it('binds the operator record when an operator awards free spins', async () => {
    const program = createNftGachaProgram()
    const operator = Keypair.generate().publicKey
    const user = Keypair.generate().publicKey
    const ref = makeRef(24)

    const { accounts } = await buildAwardFreeSpinsInstruction(
      program,
      operator,
      user,
      new BN(1),
      ref,
      true,
    )

    expect(accounts.operatorRecord?.equals(operatorRecordPda(operator, ref))).toBe(
      true,
    )
  })

  it('fits exactly MAX_FREE_SPIN_AWARDS_PER_TX awards in one transaction', async () => {
    const program = createNftGachaProgram()
    const authority = Keypair.generate()
    const ref = makeRef(24)
    // Operator mode carries one extra unique account — the larger transaction.
    const buildTx = async (count: number) => {
      const instructions = await Promise.all(
        Array.from({ length: count }, () =>
          buildAwardFreeSpinsInstruction(
            program,
            authority.publicKey,
            Keypair.generate().publicKey,
            new BN(5),
            ref,
            true,
          ).then((built) => built.instruction),
        ),
      )
      const transaction = new Transaction({
        feePayer: authority.publicKey,
        blockhash: '4uQeVj5tqViQh7yWWGStvkEG1Zmhx6uasJtWCJziofM',
        lastValidBlockHeight: 1,
      }).add(
        ComputeBudgetProgram.setComputeUnitLimit({ units: 600_000 }),
        ...instructions,
      )
      transaction.sign(authority)
      return transaction
    }

    const atMax = await buildTx(MAX_FREE_SPIN_AWARDS_PER_TX)
    expect(atMax.serialize().length).toBeLessThanOrEqual(1232)
    const oneOver = await buildTx(MAX_FREE_SPIN_AWARDS_PER_TX + 1)
    expect(() => oneOver.serialize()).toThrow(/too large/i)
  })

  it('fits exactly MAX_PRICE_UPDATES_PER_TX price updates in one transaction', async () => {
    const program = createNftGachaProgram()
    const authority = Keypair.generate()
    const ref = makeRef(24)
    // Operator mode carries one extra unique account — the larger transaction.
    const buildTx = async (count: number) => {
      const instructions = await Promise.all(
        Array.from({ length: count }, () =>
          buildUpdatePrizePriceInstruction(
            program,
            authority.publicKey,
            Keypair.generate().publicKey,
            new BN(5_000_000),
            ref,
            true,
          ).then((built) => built.instruction),
        ),
      )
      const transaction = new Transaction({
        feePayer: authority.publicKey,
        blockhash: '4uQeVj5tqViQh7yWWGStvkEG1Zmhx6uasJtWCJziofM',
        lastValidBlockHeight: 1,
      }).add(
        ComputeBudgetProgram.setComputeUnitLimit({ units: 600_000 }),
        ...instructions,
      )
      transaction.sign(authority)
      return transaction
    }

    const atMax = await buildTx(MAX_PRICE_UPDATES_PER_TX)
    expect(atMax.serialize().length).toBeLessThanOrEqual(1232)
    const oneOver = await buildTx(MAX_PRICE_UPDATES_PER_TX + 1)
    expect(() => oneOver.serialize()).toThrow(/too large/i)
  })

  it('fetches prize records index-aligned by their PDAs', async () => {
    const ref = makeRef(31)
    const mints = [Keypair.generate().publicKey, Keypair.generate().publicKey]
    const fetchMultiple = vi.fn().mockResolvedValue([{ rarityRank: 1 }, null])
    const program = {
      account: { prizeRecord: { fetchMultiple } },
    } as unknown as ReturnType<typeof createNftGachaProgram>

    expect(await fetchPrizeRecords(mints, program, ref)).toEqual([
      { rarityRank: 1 },
      null,
    ])
    expect(fetchMultiple).toHaveBeenCalledWith(
      mints.map((mint) => prizeRecordPda(mint, ref)),
    )
  })

  it('skips the RPC round-trip for an empty mint list', async () => {
    const fetchMultiple = vi.fn()
    const program = {
      account: { prizeRecord: { fetchMultiple } },
    } as unknown as ReturnType<typeof createNftGachaProgram>

    expect(await fetchPrizeRecords([], program, makeRef(32))).toEqual([])
    expect(fetchMultiple).not.toHaveBeenCalled()
  })

  it('builds remove_operator targeting the granted key record', async () => {
    const program = createNftGachaProgram()
    const admin = Keypair.generate().publicKey
    const operator = Keypair.generate().publicKey
    const ref = makeRef(9)

    const { instruction, accounts } = await buildRemoveOperatorInstruction(
      program,
      admin,
      operator,
      ref,
    )

    expect([...instruction.data.subarray(0, 8)]).toEqual(
      discriminator('remove_operator'),
    )
    expect(accounts.operatorRecord.equals(operatorRecordPda(operator, ref))).toBe(true)
    expect(
      instruction.keys.find((meta) => meta.pubkey.equals(accounts.operatorRecord))
        ?.isWritable,
    ).toBe(true)
  })

  it('builds deposit through the Anchor IDL with the selected token account', async () => {
    const program = createNftGachaProgram()
    const depositor = Keypair.generate().publicKey
    const mint = Keypair.generate().publicKey
    const tokenAccount = Keypair.generate().publicKey
    const ref = makeRef(10)
    const { instruction, accounts } = await buildDepositPrizeInstruction(
      program,
      depositor,
      mint,
      TIER_EPIC,
      new BN(2_000_000_000),
      42,
      tokenAccount,
      'classic',
      ref,
    )
    const metas = instruction.keys.map((meta) => meta.pubkey.toBase58())

    expect(instruction.programId.equals(NFT_GACHA_PROGRAM_ID)).toBe(true)
    expect([...instruction.data.subarray(0, 8)]).toEqual(discriminator('deposit_prize'))
    expect(accounts.authorityAta.equals(tokenAccount)).toBe(true)
    expect(accounts.bucket.equals(bucketPda(TIER_EPIC, ref))).toBe(true)
    expect(metas).toContain(tokenAccount.toBase58())
    expect(metas).toContain(accounts.vaultAta.toBase58())
    expect(metas).toContain(accounts.prizeRecord.toBase58())
    // A classic deposit carries only the metadata admission account.
    expect(metas).toContain(metadataPda(mint).toBase58())
  })

  it('adds a programmable NFT rule set to deposits', async () => {
    const program = createNftGachaProgram()
    const depositor = Keypair.generate().publicKey
    const mint = Keypair.generate().publicKey
    const tokenAccount = Keypair.generate().publicKey
    const ruleSet = Keypair.generate().publicKey
    const ref = makeRef(19)
    const { instruction, accounts } = await buildDepositPrizeInstruction(
      program,
      depositor,
      mint,
      TIER_EPIC,
      new BN(2_000_000_000),
      42,
      tokenAccount,
      {
        kind: 'programmable',
        ruleSet,
        collection: Keypair.generate().publicKey,
        collectionVerified: false,
      },
      ref,
    )
    const expectedTransfer = deriveProgrammableNftTransferAccounts(
      mint,
      accounts.authorityAta,
      accounts.vaultAta,
      ruleSet,
    )
    const remaining = instruction.keys.slice(-expectedTransfer.length)

    expect(remaining.map((meta) => meta.pubkey.toBase58())).toEqual(
      expectedTransfer.map((meta) => meta.pubkey.toBase58()),
    )
    expect(remaining[0].pubkey.equals(TOKEN_METADATA_PROGRAM_ID)).toBe(true)
    expect(remaining[6].pubkey.equals(TOKEN_AUTH_RULES_PROGRAM_ID)).toBe(true)
    expect(remaining.at(-1)?.pubkey.equals(ruleSet)).toBe(true)
  })

  it('omits auth-rules metas for pNFT deposits without a rule set', async () => {
    const program = createNftGachaProgram()
    const depositor = Keypair.generate().publicKey
    const mint = Keypair.generate().publicKey
    const tokenAccount = Keypair.generate().publicKey
    const ref = makeRef(20)
    const { instruction, accounts } = await buildDepositPrizeInstruction(
      program,
      depositor,
      mint,
      TIER_EPIC,
      new BN(2_000_000_000),
      42,
      tokenAccount,
      {
        kind: 'programmable',
        ruleSet: null,
        collection: null,
        collectionVerified: false,
      },
      ref,
    )
    const expectedTransfer = deriveProgrammableNftTransferAccounts(
      mint,
      accounts.authorityAta,
      accounts.vaultAta,
      null,
    )
    const remaining = instruction.keys.slice(-expectedTransfer.length)

    expect(expectedTransfer).toHaveLength(6)
    expect(remaining).toHaveLength(6)
    expect(remaining.map((meta) => meta.pubkey.toBase58())).toEqual(
      expectedTransfer.map((meta) => meta.pubkey.toBase58()),
    )
    expect(
      remaining.some((meta) => meta.pubkey.equals(TOKEN_AUTH_RULES_PROGRAM_ID)),
    ).toBe(false)
  })

  it('builds withdraw prize through the Anchor IDL with the selected bucket', async () => {
    const program = createNftGachaProgram()
    const depositor = Keypair.generate().publicKey
    const mint = Keypair.generate().publicKey
    const destination = Keypair.generate().publicKey
    const ref = makeRef(11)
    const { instruction, accounts } = await buildWithdrawPrizeInstruction(
      program,
      depositor,
      mint,
      TIER_EPIC,
      destination,
      'classic',
      ref,
    )
    const metas = instruction.keys.map((meta) => meta.pubkey.toBase58())

    expect(instruction.programId.equals(NFT_GACHA_PROGRAM_ID)).toBe(true)
    expect([...instruction.data.subarray(0, 8)]).toEqual(
      discriminator('withdraw_prize'),
    )
    expect(accounts.destinationAta.equals(destination)).toBe(true)
    expect(accounts.bucket.equals(bucketPda(TIER_EPIC, ref))).toBe(true)
    expect(metas).toContain(destination.toBase58())
    expect(metas).toContain(accounts.vaultAta.toBase58())
    expect(metas).toContain(accounts.treasury.toBase58())
  })

  it('encodes the bucket index hint and reads it back off the raw bucket layout', async () => {
    const mints = [Keypair.generate(), Keypair.generate(), Keypair.generate()].map(
      (kp) => kp.publicKey,
    )
    // The byte-addressed bucket layout `fetchBucketIndex` decodes:
    // disc(8) | tier(1) | cap(4) | len(4) | entries(64 each).
    const data = Buffer.alloc(17 + mints.length * 64)
    Buffer.from('gachabk2').copy(data, 0)
    data.writeUInt8(TIER_EPIC, 8)
    data.writeUInt32LE(mints.length, 9)
    data.writeUInt32LE(mints.length, 13)
    mints.forEach((mint, i) => mint.toBuffer().copy(data, 17 + i * 64))

    const getAccountInfo = vi.fn(async () => ({ data }) as unknown as AccountInfo<Buffer>)
    const program = {
      ...createNftGachaProgram(),
      provider: { connection: { getAccountInfo } as unknown as Connection },
    } as unknown as ReturnType<typeof createNftGachaProgram>
    const ref = makeRef(13)

    await expect(fetchBucketIndex(mints[2], TIER_EPIC, program, ref)).resolves.toBe(2)
    await expect(
      fetchBucketIndex(Keypair.generate().publicKey, TIER_EPIC, program, ref),
    ).resolves.toBeNull()
    expect(getAccountInfo).toHaveBeenCalledWith(bucketPda(TIER_EPIC, ref))

    // The index reaches the wire as an Option<u32>: 0x01 tag then LE bytes.
    const { instruction } = await buildWithdrawPrizeInstruction(
      createNftGachaProgram(),
      Keypair.generate().publicKey,
      mints[2],
      TIER_EPIC,
      undefined,
      'classic',
      ref,
      false,
      2,
    )
    expect([...instruction.data.subarray(8)]).toEqual([1, 2, 0, 0, 0])

    // Omitting it must stay a `None`, not a zero index.
    const { instruction: unhinted } = await buildWithdrawPrizeInstruction(
      createNftGachaProgram(),
      Keypair.generate().publicKey,
      mints[2],
      TIER_EPIC,
    )
    expect([...unhinted.data.subarray(8)]).toEqual([0])
  })

  it('builds buyback through the Anchor IDL using the prize tier bucket', async () => {
    const program = createNftGachaProgram()
    const user = Keypair.generate().publicKey
    const mint = Keypair.generate().publicKey
    const ref = makeRef(12)
    const expectedAccounts = deriveBuybackAccounts(user, mint, TIER_EPIC, ref)
    const { instruction, accounts } = await buildBuybackInstructionForTier(
      program,
      user,
      mint,
      TIER_EPIC,
      'classic',
      ref,
    )
    const metas = instruction.keys.map((meta) => meta.pubkey.toBase58())

    expect(instruction.programId.equals(NFT_GACHA_PROGRAM_ID)).toBe(true)
    expect([...instruction.data.subarray(0, 8)]).toEqual(discriminator('buyback'))
    expect(accounts.bucket.equals(bucketPda(TIER_EPIC, ref))).toBe(true)
    expect(accounts.bucket.equals(expectedAccounts.bucket)).toBe(true)
    expect(metas).toContain(accounts.userAta.toBase58())
    expect(metas).toContain(accounts.vaultAta.toBase58())
    expect(metas).toContain(accounts.prizeRecord.toBase58())
    expect(metas).toContain(accounts.bucket.toBase58())
  })

  it('builds scheduled delivery through Hydra trigger and Anchor deliver', async () => {
    const program = createNftGachaProgram()
    const ticket = Keypair.generate().publicKey
    const user = Keypair.generate().publicKey
    const mint = Keypair.generate().publicKey
    const ref = makeRef(13)
    const ticketAccount = {
      user,
      nonce: new BN(7),
      paidLamports: new BN(330_000_000),
      status: { scheduled: {} },
      tier: TIER_EPIC,
      randomness: Array.from({ length: 32 }, () => 1),
      selectedMint: mint,
      crank: hydraCrankPda(ticket),
      createdSlot: new BN(1),
      expirySlot: new BN(100),
      bump: 250,
    } satisfies RipTicketAccount
    const expectedAccounts = deriveDeliverAccounts(ticket, ticketAccount, ref)
    const startSlot = 471_683_500
    const trigger = buildHydraTriggerInstruction(ticketAccount.crank, user)
    const { instruction, accounts } = await buildDeliverInstruction(
      program,
      ticket,
      ticketAccount,
      'classic',
      ref,
    )
    const create = buildHydraCreateInstruction(
      user,
      ticket,
      ticketAccount.crank,
      instruction,
      startSlot,
    )
    const metas = instruction.keys.map((meta) => meta.pubkey.toBase58())

    expect(create.programId.equals(HYDRA_PROGRAM_ID)).toBe(true)
    expect([...create.data.subarray(0, 1)]).toEqual([0])
    expect(create.data.readBigUInt64LE(65).toString()).toBe(String(startSlot))
    expect(trigger.programId.equals(HYDRA_PROGRAM_ID)).toBe(true)
    expect([...trigger.data]).toEqual([1])
    expect(trigger.keys[1]).toMatchObject({ isSigner: true, isWritable: true })
    expect(instruction.programId.equals(NFT_GACHA_PROGRAM_ID)).toBe(true)
    expect([...instruction.data.subarray(0, 8)]).toEqual(discriminator('deliver'))
    expect(accounts.ticket.equals(ticket)).toBe(true)
    expect(accounts.userAta.equals(expectedAccounts.userAta)).toBe(true)
    expect(accounts.vaultAta.equals(expectedAccounts.vaultAta)).toBe(true)
    expect(metas).toContain(accounts.instructions.toBase58())
    expect(metas).toContain(accounts.prizeRecord.toBase58())

    const decoded = scheduledInstructionFromHydraCrankData(
      fakeHydraCrankData(instruction),
    )
    expect(decoded.programId.equals(instruction.programId)).toBe(true)
    expect(Buffer.from(decoded.data).equals(Buffer.from(instruction.data))).toBe(true)
    expect(decoded.keys).toHaveLength(instruction.keys.length)
    decoded.keys.forEach((meta, index) => {
      expect(meta.pubkey.equals(instruction.keys[index].pubkey)).toBe(true)
      expect(meta.isSigner).toBe(instruction.keys[index].isSigner)
      expect(meta.isWritable).toBe(instruction.keys[index].isWritable)
    })
  })

  it('maps scheduled tickets and builds their canonical refund metas', async () => {
    const program = createNftGachaProgram()
    const user = Keypair.generate().publicKey
    const mint = Keypair.generate().publicKey
    const nonce = new BN(23)
    const ref = makeRef(22)
    const ticket = ticketPda(user, nonce, ref)
    const ticketAccount = {
      user,
      nonce,
      paidLamports: new BN(330_000_000),
      status: { scheduled: {} },
      tier: TIER_EPIC,
      randomness: Array.from({ length: 32 }, () => 1),
      selectedMint: mint,
      crank: hydraCrankPda(ticket),
      createdSlot: new BN(1),
      expirySlot: new BN(100),
      bump: 250,
    } satisfies RipTicketAccount

    expect(ripStatusName(ticketAccount.status)).toBe('scheduled')
    const { instruction } = await buildRecoverScheduledRefundInstruction(
      program,
      ticket,
      ticketAccount,
      ref,
    )
    const remaining = instruction.keys.slice(-3)

    expect(remaining).toHaveLength(3)
    expect(remaining[0].pubkey.equals(prizeRecordPda(mint, ref))).toBe(true)
    expect(remaining[0]).toMatchObject({ isSigner: false, isWritable: true })
    expect(remaining[1].pubkey.equals(hydraCrankPda(ticket))).toBe(true)
    expect(remaining[1]).toMatchObject({ isSigner: false, isWritable: true })
    expect(remaining[2].pubkey.equals(HYDRA_PROGRAM_ID)).toBe(true)
    expect(remaining[2]).toMatchObject({ isSigner: false, isWritable: false })
  })

  it('rejects malformed Hydra crank data', () => {
    expect(() => scheduledInstructionFromHydraCrankData(Buffer.alloc(119))).toThrow(
      /Malformed Hydra crank account/,
    )
  })

  it('recovers a delivered selection after the ticket is closed', async () => {
    const ticket = Keypair.generate().publicKey
    const user = Keypair.generate().publicKey
    const mint = Keypair.generate().publicKey
    const ref = makeRef(14)
    const keys = [
      hydraCrankPda(ticket),
      Keypair.generate().publicKey,
      ref.config,
      ticket,
      Keypair.generate().publicKey,
      vaultAuthorityPda(ref),
      Keypair.generate().publicKey,
      Keypair.generate().publicKey,
      user,
      mint,
      treasuryPda(ref),
      Keypair.generate().publicKey,
      Keypair.generate().publicKey,
      SystemProgram.programId,
      Keypair.generate().publicKey,
      NFT_GACHA_PROGRAM_ID,
    ]
    const tx = {
      meta: {
        err: null,
        loadedAddresses: { writable: [], readonly: [] },
        logMessages: ['Program log: Instruction: Deliver'],
      },
      transaction: {
        message: {
          staticAccountKeys: keys,
          compiledInstructions: [
            {
              programIdIndex: 15,
              accountKeyIndexes: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
            },
          ],
        },
      },
    } as unknown as VersionedTransactionResponse
    const delivered = deliveredRipTicketFromTransaction(ticket, tx)

    expect(delivered?.selectedMint.equals(mint)).toBe(true)
    expect(delivered?.user.equals(user)).toBe(true)
    expect(ripStatusName(delivered?.status)).toBe('delivered')

    expect(
      deliveredRipTicketFromTransaction(ticket, tx, {
        user: Keypair.generate().publicKey,
        config: ref.config,
      }),
    ).toBeNull()
    expect(
      deliveredRipTicketFromTransaction(ticket, tx, {
        user,
        config: Keypair.generate().publicKey,
      }),
    ).toBeNull()

    const connection = {
      getSignaturesForAddress: vi.fn().mockResolvedValue([
        { err: null, signature: 'deliver-signature' },
      ]),
      getTransaction: vi.fn().mockResolvedValue(tx),
    } as unknown as Connection
    await expect(hasRipDeliveryTransaction(ticket, connection)).resolves.toBe(true)
  })

  it('resolves a matching delivery directly from its confirmed signature', async () => {
    const ticket = Keypair.generate().publicKey
    const user = Keypair.generate().publicKey
    const mint = Keypair.generate().publicKey
    const ref = makeRef(15)
    const keys = [
      ref.config,
      ticket,
      Keypair.generate().publicKey,
      Keypair.generate().publicKey,
      Keypair.generate().publicKey,
      Keypair.generate().publicKey,
      user,
      mint,
      NFT_GACHA_PROGRAM_ID,
    ]
    const tx = {
      meta: {
        err: null,
        loadedAddresses: { writable: [], readonly: [] },
        logMessages: ['Program log: Instruction: Deliver'],
      },
      transaction: {
        message: {
          staticAccountKeys: keys,
          compiledInstructions: [
            {
              programIdIndex: 8,
              accountKeyIndexes: [0, 1, 2, 3, 4, 5, 6, 7],
            },
          ],
        },
      },
    } as unknown as VersionedTransactionResponse
    const connection = {
      getTransaction: vi
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(tx),
    } as unknown as Connection
    let currentTime = 0

    const delivered = await waitForRipDeliveryBySignature(
      ticket,
      'deliver-signature',
      {
        user,
        config: ref.config,
        connection,
        timeoutMs: 2_000,
        pollMs: 400,
        wait: async (durationMs) => {
          currentTime += durationMs
        },
        now: () => currentTime,
      },
    )

    expect(delivered?.selectedMint.equals(mint)).toBe(true)
    expect(connection.getTransaction).toHaveBeenCalledTimes(2)
    expect(connection.getTransaction).toHaveBeenCalledWith('deliver-signature', {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    })
  })

  it('does not report delivery without a confirmed deliver transaction', async () => {
    const connection = {
      getSignaturesForAddress: vi.fn().mockResolvedValue([]),
    } as unknown as Connection

    await expect(
      hasRipDeliveryTransaction(Keypair.generate().publicKey, connection),
    ).resolves.toBe(false)
  })

  it('validates ticket-scoped Turbo payout resolution transactions', async () => {
    const ticket = Keypair.generate().publicKey
    const user = Keypair.generate().publicKey
    const config = Keypair.generate().publicKey
    const prizeRecord = Keypair.generate().publicKey
    const keys = [
      config,
      ticket,
      prizeRecord,
      Keypair.generate().publicKey,
      user,
      SystemProgram.programId,
      Keypair.generate().publicKey,
      NFT_GACHA_PROGRAM_ID,
    ]
    const tx = {
      meta: {
        err: null,
        loadedAddresses: { writable: [], readonly: [] },
        logMessages: ['Program log: Instruction: TurboPayout'],
      },
      transaction: {
        message: {
          staticAccountKeys: keys,
          compiledInstructions: [
            {
              programIdIndex: 7,
              accountKeyIndexes: [0, 1, 2, 3, 4, 5, 6],
              data: Buffer.from([169, 178, 138, 48, 23, 240, 136, 150, 2]),
            },
          ],
        },
      },
    } as unknown as VersionedTransactionResponse

    expect(
      turboResolutionInstructionFromTransaction(ticket, tx, {
        user,
        config,
        attempts: 3,
      }),
    ).toEqual({
      attemptIndex: 2,
      kind: 'instantBuyback',
      prizeRecord,
      mint: null,
    })
    expect(
      turboResolutionInstructionFromTransaction(ticket, tx, {
        user: Keypair.generate().publicKey,
        config,
        attempts: 3,
      }),
    ).toBeNull()
    expect(
      turboResolutionInstructionFromTransaction(ticket, tx, {
        user,
        config: Keypair.generate().publicKey,
        attempts: 3,
      }),
    ).toBeNull()
    expect(
      turboResolutionInstructionFromTransaction(ticket, tx, {
        user,
        config,
        attempts: 2,
      }),
    ).toBeNull()
  })

  it('resolves a Turbo attempt directly from its confirmed signature', async () => {
    const ticket = Keypair.generate().publicKey
    const user = Keypair.generate().publicKey
    const config = Keypair.generate().publicKey
    const prizeRecord = Keypair.generate().publicKey
    const mint = Keypair.generate().publicKey
    const keys = [
      config,
      ticket,
      prizeRecord,
      Keypair.generate().publicKey,
      Keypair.generate().publicKey,
      Keypair.generate().publicKey,
      user,
      mint,
      Keypair.generate().publicKey,
      Keypair.generate().publicKey,
      Keypair.generate().publicKey,
      SystemProgram.programId,
      Keypair.generate().publicKey,
      NFT_GACHA_PROGRAM_ID,
    ]
    const tx = {
      meta: {
        err: null,
        loadedAddresses: { writable: [], readonly: [] },
        logMessages: ['Program log: Instruction: TurboDeliver'],
      },
      transaction: {
        message: {
          staticAccountKeys: keys,
          compiledInstructions: [
            {
              programIdIndex: 13,
              accountKeyIndexes: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
              data: Buffer.from([65, 119, 151, 134, 91, 8, 118, 227, 1]),
            },
          ],
        },
      },
    } as unknown as VersionedTransactionResponse
    const connection = {
      getTransaction: vi
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(tx),
    } as unknown as Connection
    const loadPrizeRecord = vi.fn().mockResolvedValue({
      mint,
      depositedBy: user,
      referencePrice: new BN(1),
      rarityRank: 1,
      tier: TIER_EPIC,
      inPool: false,
      lastDelivered: new BN(1),
      bump: 1,
    })
    let currentTime = 0

    const resolution = await waitForTurboResolutionBySignature(
      ticket,
      'turbo-delivery-signature',
      {
        user,
        config,
        attempts: 3,
        connection,
        timeoutMs: 2_000,
        pollMs: 400,
        wait: async (durationMs) => {
          currentTime += durationMs
        },
        now: () => currentTime,
        loadPrizeRecord,
      },
    )

    expect(resolution?.attemptIndex).toBe(1)
    expect(resolution?.attempt.mint.equals(mint)).toBe(true)
    expect(resolution?.attempt.tier).toBe(TIER_EPIC)
    expect(turboAttemptKindName(resolution?.attempt.kind)).toBe('deliver')
    expect(resolution?.attempt.resolved).toBe(true)
    expect(connection.getTransaction).toHaveBeenCalledTimes(2)
    expect(loadPrizeRecord).toHaveBeenCalledWith(prizeRecord)
  })

  it('requires every turbo attempt to resolve before reveal', () => {
    const complete = {
      pendingResolutions: 0,
      results: [{ resolved: true }, { resolved: true }],
    } as unknown as Parameters<typeof turboResolutionComplete>[0]
    const pending = {
      pendingResolutions: 1,
      results: [{ resolved: true }, { resolved: false }],
    } as unknown as Parameters<typeof turboResolutionComplete>[0]

    expect(turboResolutionComplete(complete, 2)).toBe(true)
    expect(turboResolutionComplete(pending, 2)).toBe(false)
    expect(turboResolutionComplete(complete, 3)).toBe(false)
  })

  it('rejects incomplete or duplicate Turbo resolution indexes', () => {
    const attempt = {
      mint: Keypair.generate().publicKey,
      crank: SystemProgram.programId,
      tier: TIER_EPIC,
      kind: { deliver: {} },
      resolved: true,
    }

    expect(() =>
      resolvedTurboTicketFromResolutions(Keypair.generate().publicKey, [
        { attemptIndex: 0, attempt },
        { attemptIndex: 2, attempt },
      ]),
    ).toThrow('Turbo resolutions must cover every attempt exactly once')
  })
})
