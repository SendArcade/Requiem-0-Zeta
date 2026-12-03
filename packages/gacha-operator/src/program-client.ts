import * as anchorCore from "@anchor-lang/core";
import type {
  BN as AnchorBN,
  Idl,
  Program as AnchorProgram,
  Provider,
} from "@anchor-lang/core";
import {
  Connection,
  PublicKey,
  Transaction,
  TransactionInstruction,
  type Commitment,
} from "@solana/web3.js";
import idl from "./idl.json" with { type: "json" };
import { NFT_GACHA_PROGRAM_ID } from "./constants.js";

const { BN, Program } = anchorCore;

const SEED_OPERATOR = Buffer.from("operator");
const SEED_PRIZE = Buffer.from("prize");

export interface GachaConfigRef {
  config: PublicKey;
}

export interface PrizeRecordAccount {
  mint: PublicKey;
  referencePrice: AnchorBN;
  inPool: boolean;
  tier: number;
}

export interface ConfigAccount {
  admin: PublicKey;
  name: string;
}

type GachaProgram = AnchorProgram<Idl>;

function pda(seeds: (Buffer | Uint8Array)[], programId = NFT_GACHA_PROGRAM_ID): PublicKey {
  return PublicKey.findProgramAddressSync(seeds, programId)[0];
}

export function operatorRecordPda(
  authority: PublicKey,
  ref: GachaConfigRef
): PublicKey {
  return pda([SEED_OPERATOR, ref.config.toBuffer(), authority.toBuffer()]);
}

export function prizeRecordPda(mint: PublicKey, ref: GachaConfigRef): PublicKey {
  return pda([SEED_PRIZE, ref.config.toBuffer(), mint.toBuffer()]);
}

export function createGachaProgram(connection: Connection): GachaProgram {
  const provider = { connection } as Provider;
  return new Program(idl as Idl, provider);
}

export async function fetchPrizeRecord(
  program: GachaProgram,
  mint: PublicKey,
  ref: GachaConfigRef
): Promise<PrizeRecordAccount | null> {
  const address = prizeRecordPda(mint, ref);
  try {
    const account = program.account as Record<
      string,
      { fetch: (key: PublicKey) => Promise<PrizeRecordAccount> }
    >;
    return await account.prizeRecord!.fetch(address);
  } catch (error) {
    // Anchor's fetch error is ambiguous: distinguish a missing PDA from a
    // transport/decode failure so a transient RPC outage cannot look like an
    // empty prize and silently suppress a proposal.
    const info = await program.provider.connection.getAccountInfo(address);
    if (info === null) return null;
    throw error;
  }
}

export async function fetchConfigAccount(
  program: GachaProgram,
  config: PublicKey
): Promise<ConfigAccount | null> {
  try {
    const account = program.account as Record<
      string,
      { fetch: (key: PublicKey) => Promise<ConfigAccount> }
    >;
    return await account.config!.fetch(config);
  } catch {
    return null;
  }
}

export async function operatorRecordExists(
  program: GachaProgram,
  authority: PublicKey,
  ref: GachaConfigRef
): Promise<boolean> {
  try {
    const account = program.account as Record<
      string,
      { fetch: (key: PublicKey) => Promise<unknown> }
    >;
    await account.operatorRecord!.fetch(operatorRecordPda(authority, ref));
    return true;
  } catch {
    return false;
  }
}

export async function buildUpdatePrizePriceInstruction(
  program: GachaProgram,
  authority: PublicKey,
  mint: PublicKey,
  referencePrice: AnchorBN,
  ref: GachaConfigRef,
  asOperator = true
): Promise<TransactionInstruction> {
  const methods = program.methods as Record<
    string,
    (price: AnchorBN) => {
      accountsStrict: (accounts: Record<string, PublicKey | null>) => {
        instruction: () => Promise<TransactionInstruction>;
      };
    }
  >;

  return methods
    .updatePrizePrice!(referencePrice)
    .accountsStrict({
      authority,
      config: ref.config,
      operatorRecord: asOperator ? operatorRecordPda(authority, ref) : null,
      prizeRecord: prizeRecordPda(mint, ref),
    })
    .instruction();
}

export async function sendPriceUpdateBatch(
  connection: Connection,
  payer: { publicKey: PublicKey; secretKey: Uint8Array },
  instructions: TransactionInstruction[],
  commitment: Commitment = "confirmed"
): Promise<string> {
  const { Keypair } = await import("@solana/web3.js");
  const signer = Keypair.fromSecretKey(payer.secretKey);
  const tx = new Transaction().add(...instructions);
  tx.feePayer = signer.publicKey;
  tx.recentBlockhash = (
    await connection.getLatestBlockhash(commitment)
  ).blockhash;
  tx.sign(signer);
  const sig = await connection.sendRawTransaction(tx.serialize(), {
    skipPreflight: false,
  });
  await connection.confirmTransaction(sig, commitment);
  return sig;
}
