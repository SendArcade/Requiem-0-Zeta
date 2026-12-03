import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, isAbsolute, join } from "node:path";
import { Keypair, PublicKey } from "@solana/web3.js";
import {
  DEFAULT_DEVNET_RPC,
  DEFAULT_MAINNET_RPC,
} from "./constants.js";

export type GachaCluster = "mainnet" | "devnet";

export interface GachaOperatorConfig {
  cluster: GachaCluster;
  rpcUrl: string;
  configPda: PublicKey;
  /** Present only when a keypair file/JSON is configured — never required for dry-run. */
  operatorKeypair: Keypair | null;
  /** Admin or operator pubkey for checks; does not imply a secret is on disk. */
  operatorPubkey: PublicKey | null;
  mappingPath: string;
  minDeltaBps: number;
  dryRun: boolean;
  solUsdPrice: number | null;
}

function clean(value: string | undefined): string {
  return value?.trim() ?? "";
}

function expandPath(pathValue: string): string {
  if (pathValue === "~") return homedir();
  if (pathValue.startsWith("~/")) return join(homedir(), pathValue.slice(2));
  return isAbsolute(pathValue) ? pathValue : join(process.cwd(), pathValue);
}

export function loadKeypairFromPath(pathValue: string): Keypair {
  const path = expandPath(pathValue);
  let contents: string;
  try {
    contents = readFileSync(path, "utf8");
  } catch (error) {
    throw new Error(
      `Could not read keypair at ${path}: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }
  let bytes: unknown;
  try {
    bytes = JSON.parse(contents);
  } catch {
    throw new Error(`Keypair file at ${path} is not valid JSON.`);
  }
  if (
    !Array.isArray(bytes) ||
    bytes.length !== 64 ||
    bytes.some((b) => !Number.isInteger(b) || b < 0 || b > 255)
  ) {
    throw new Error(
      `Keypair file at ${path} must be a Solana CLI 64-byte JSON array.`
    );
  }
  return Keypair.fromSecretKey(Uint8Array.from(bytes as number[]));
}

/** Returns null when no secret is configured (the default / recommended path). */
export function tryLoadKeypairFromEnv(): Keypair | null {
  const json = clean(process.env.GACHA_OPERATOR_KEYPAIR_JSON);
  if (json) {
    const bytes = JSON.parse(json) as number[];
    return Keypair.fromSecretKey(Uint8Array.from(bytes));
  }
  const path =
    clean(process.env.GACHA_OPERATOR_KEYPAIR_PATH) ||
    clean(process.env.GACHA_OPERATOR_PATH);
  if (!path) return null;
  return loadKeypairFromPath(path);
}

export function loadKeypairFromEnv(): Keypair {
  const keypair = tryLoadKeypairFromEnv();
  if (!keypair) {
    throw new Error(
      "Live --send needs a signer. Do not put a Solana secret on Railway or in git. Apply price updates from /inventory with Phantom or Ledger, or set GACHA_OPERATOR_KEYPAIR_PATH only on an air-gapped machine."
    );
  }
  return keypair;
}

export function tryLoadOperatorPubkey(): PublicKey | null {
  const raw =
    clean(process.env.GACHA_OPERATOR_PUBLICKEY) ||
    clean(process.env.NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY);
  if (!raw) return null;
  return new PublicKey(raw);
}

export function resolveGachaOperatorConfig(
  overrides: Partial<{
    cluster: GachaCluster;
    dryRun: boolean;
    mappingPath: string;
  }> = {}
): GachaOperatorConfig {
  const cluster =
    overrides.cluster ??
    (clean(process.env.GACHA_CLUSTER) === "devnet" ? "devnet" : "mainnet");

  const configStr =
    clean(process.env.GACHA_CONFIG) ||
    clean(process.env.NEXT_PUBLIC_GACHA_CONFIG);
  if (!configStr) {
    throw new Error(
      "Set GACHA_CONFIG to your tenant config PDA (from /inventory after Initialize)."
    );
  }

  const rpcUrl =
    clean(process.env.GACHA_RPC) ||
    clean(process.env.NEXT_PUBLIC_SOL_RPC_ENDPOINT) ||
    (cluster === "devnet" ? DEFAULT_DEVNET_RPC : DEFAULT_MAINNET_RPC);

  const mappingPath =
    overrides.mappingPath ??
    (clean(process.env.GACHA_NFT_PRODUCT_MAP) ||
      join(dirname(fileURLToPath(import.meta.url)), "../data/nft-product-map.json"));

  const minDeltaBps = Number(process.env.GACHA_PRICE_MIN_DELTA_BPS ?? "500");
  if (!Number.isFinite(minDeltaBps) || minDeltaBps < 0) {
    throw new Error("GACHA_PRICE_MIN_DELTA_BPS must be a non-negative number.");
  }

  const solUsdRaw = clean(process.env.GACHA_SOL_USD_PRICE);
  const solUsdPrice =
    solUsdRaw.length > 0 ? Number(solUsdRaw) : null;
  if (solUsdRaw.length > 0 && (!Number.isFinite(solUsdPrice) || solUsdPrice! <= 0)) {
    throw new Error("GACHA_SOL_USD_PRICE must be a positive number when set.");
  }

  const dryRun =
    overrides.dryRun ??
    !(
      process.env.GACHA_DRY_RUN === "0" ||
      process.env.GACHA_DRY_RUN === "false"
    );

  // Proposal mode must not even parse a secret-bearing variable. This keeps
  // the Railway worker read-only even if an old keypair variable lingers.
  const operatorKeypair = dryRun ? null : tryLoadKeypairFromEnv();
  if (!dryRun && !operatorKeypair) {
    throw new Error(
      "Refusing to send on-chain price updates without a local signer. Railway and git must not hold Solana secrets. Apply from /inventory with a connected wallet, or pass --dry-run."
    );
  }

  return {
    cluster,
    rpcUrl,
    configPda: new PublicKey(configStr),
    operatorKeypair,
    operatorPubkey: operatorKeypair?.publicKey ?? tryLoadOperatorPubkey(),
    mappingPath,
    minDeltaBps,
    dryRun,
    solUsdPrice,
  };
}
