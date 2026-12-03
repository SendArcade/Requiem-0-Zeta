/**
 * Initialize Beyoracle gacha tenant via Squads vault (mainnet).
 *
 *   pnpm --filter @beyoracle/gacha-operator squads-init-gacha
 */
import fs from "node:fs";
import path from "node:path";
import BN from "bn.js";
import * as anchorCore from "@anchor-lang/core";
import type { Idl, Provider } from "@anchor-lang/core";
import * as multisig from "@sqds/multisig";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import idl from "../idl.json" with { type: "json" };
import { NFT_GACHA_PROGRAM_ID } from "../constants.js";

const Program = anchorCore.Program;

const DEFAULT_VRF_QUEUE = new PublicKey(
  "Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh"
);

const MULTISIG_PDA = new PublicKey(
  "5Qxb1qvMXBYSHVk9Bk63cZiupnt1qHVGii8gSrU4jixn"
);
const VAULT_PDA = new PublicKey(
  "F4qwKVz3ysvkE85B1YdQmg5JBtLnqUKsEbFHoGtP7X9n"
);
const EXPECTED_CONFIG = new PublicKey(
  "8sHbi4AiVrCCHMaqTL5vtcyr6fbRJF4KP82nm7ZP4Vpg"
);

const NONCE = 0;
const PACK_NAME = "Beyoracle Pack";
const PRICE_LAMPORTS = 50_000_000; // 0.05 SOL
const TIER_ODDS: [number, number, number, number] = [5500, 2500, 1800, 200];
const BUYBACK_BPS = 8500;
const BUYBACK_WINDOW_SECONDS = 48 * 60 * 60;
const VAULT_TOPUP_LAMPORTS = 15_000_000; // 0.015 SOL from member → vault

function resolveKeypairPath(): string {
  const fromEnv = process.env.GACHA_SQUADS_KEYPAIR?.trim();
  if (fromEnv) return path.resolve(fromEnv);
  const candidates = [
    path.resolve(process.cwd(), ".local/beyoracle-squads-setup.json"),
    path.resolve(process.cwd(), "../../.local/beyoracle-squads-setup.json"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return candidates[0]!;
}

function loadKeypair(filePath: string): Keypair {
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as number[];
  return Keypair.fromSecretKey(Uint8Array.from(raw));
}

function pda(seeds: (Buffer | Uint8Array)[]): PublicKey {
  return PublicKey.findProgramAddressSync(seeds, NFT_GACHA_PROGRAM_ID)[0];
}

function u64Seed(value: bigint | number): Buffer {
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64LE(BigInt(value));
  return bytes;
}

function configPda(creator: PublicKey, nonce: number): PublicKey {
  return pda([Buffer.from("config"), creator.toBuffer(), u64Seed(nonce)]);
}

function treasuryPda(config: PublicKey): PublicKey {
  return pda([Buffer.from("treasury"), config.toBuffer()]);
}

function vaultAuthorityPda(config: PublicKey): PublicKey {
  return pda([Buffer.from("vault"), config.toBuffer()]);
}

async function maybeFundVault(
  connection: Connection,
  member: Keypair,
  vault: PublicKey,
  minVaultLamports: number
): Promise<string | null> {
  const vaultBal = await connection.getBalance(vault);
  if (vaultBal >= minVaultLamports) return null;

  const topup = Math.min(
    VAULT_TOPUP_LAMPORTS,
    (await connection.getBalance(member.publicKey)) - 5_000_000
  );
  if (topup <= 0) {
    throw new Error(
      `Vault needs ${minVaultLamports} lamports but member key cannot top up safely`
    );
  }

  const { blockhash, lastValidBlockHeight } =
    await connection.getLatestBlockhash();
  const msg = new TransactionMessage({
    payerKey: member.publicKey,
    recentBlockhash: blockhash,
    instructions: [
      SystemProgram.transfer({
        fromPubkey: member.publicKey,
        toPubkey: vault,
        lamports: topup,
      }),
    ],
  }).compileToV0Message();
  const tx = new VersionedTransaction(msg);
  tx.sign([member]);
  const sig = await connection.sendTransaction(tx);
  await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight });
  return sig;
}

async function buildInitializeInstruction(
  connection: Connection,
  vault: PublicKey
) {
  const config = configPda(vault, NONCE);
  if (!config.equals(EXPECTED_CONFIG)) {
    throw new Error(
      `Config PDA mismatch: expected ${EXPECTED_CONFIG.toBase58()}, got ${config.toBase58()}`
    );
  }

  const existing = await connection.getAccountInfo(config);
  if (existing) {
    throw new Error(`Gacha config already initialized at ${config.toBase58()}`);
  }

  const provider = { connection } as Provider;
  const program = new Program(idl as Idl, provider);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (program.methods as any)
    .initializeConfig(new BN(NONCE), {
      vrfOracleQueue: DEFAULT_VRF_QUEUE,
      priceLamports: new BN(PRICE_LAMPORTS),
      tierOdds: TIER_ODDS,
      buybackBps: BUYBACK_BPS,
      treasuryReserve: new BN(0),
      hydraPriorityTip: new BN(0),
      name: PACK_NAME,
      buybackWindowSeconds: new BN(BUYBACK_WINDOW_SECONDS),
    })
    .accountsStrict({
      creator: vault,
      config,
      treasury: treasuryPda(config),
      vaultAuthority: vaultAuthorityPda(config),
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

async function executeViaSquads(
  connection: Connection,
  member: Keypair,
  instruction: Awaited<ReturnType<typeof buildInitializeInstruction>>
): Promise<string> {
  const ms = await multisig.accounts.Multisig.fromAccountAddress(
    connection,
    MULTISIG_PDA
  );
  const transactionIndex = process.env.GACHA_SQUADS_TX_INDEX
    ? BigInt(process.env.GACHA_SQUADS_TX_INDEX)
    : BigInt(ms.transactionIndex.toString()) + 1n;
  const [expectedTxPda] = multisig.getTransactionPda({
    multisigPda: MULTISIG_PDA,
    index: transactionIndex,
  });
  const existingTx = await connection.getAccountInfo(expectedTxPda);

  const { blockhash } = await connection.getLatestBlockhash();
  const message = new TransactionMessage({
    payerKey: VAULT_PDA,
    recentBlockhash: blockhash,
    instructions: [instruction],
  });

  if (!existingTx) {
    await multisig.rpc.vaultTransactionCreate({
      connection,
      feePayer: member,
      multisigPda: MULTISIG_PDA,
      transactionIndex,
      creator: member.publicKey,
      rentPayer: member.publicKey,
      vaultIndex: 0,
      ephemeralSigners: 0,
      transactionMessage: message,
      signers: [member],
    });
  }

  const [proposalPda] = multisig.getProposalPda({
    multisigPda: MULTISIG_PDA,
    transactionIndex,
  });
  const existingProposal = await connection.getAccountInfo(proposalPda);

  if (!existingProposal) {
    await multisig.rpc.proposalCreate({
      connection,
      feePayer: member,
      multisigPda: MULTISIG_PDA,
      transactionIndex,
      creator: member,
      signers: [member],
    });
  }

  await multisig.rpc.proposalApprove({
    connection,
    feePayer: member,
    multisigPda: MULTISIG_PDA,
    transactionIndex,
    member,
    signers: [member],
  });

  const signature = await multisig.rpc.vaultTransactionExecute({
    connection,
    feePayer: member,
    multisigPda: MULTISIG_PDA,
    transactionIndex,
    member,
    signers: [member],
  });

  return signature;
}

async function main(): Promise<void> {
  const rpc =
    process.env.GACHA_RPC?.trim() ?? "https://api.mainnet-beta.solana.com";
  const connection = new Connection(rpc, "confirmed");
  const member = loadKeypair(resolveKeypairPath());

  const topupSig = await maybeFundVault(connection, member, VAULT_PDA, 12_000_000);
  const initIx = await buildInitializeInstruction(connection, VAULT_PDA);
  const execSig = await executeViaSquads(connection, member, initIx);

  console.log(
    JSON.stringify(
      {
        ok: true,
        vault: VAULT_PDA.toBase58(),
        config: EXPECTED_CONFIG.toBase58(),
        topupSig,
        initializeSig: execSig,
        packName: PACK_NAME,
        priceSol: PRICE_LAMPORTS / 1e9,
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
