import { DEFAULT_PUBLISHED_MIN_COMPS } from "@beyoracle/shared";
import * as anchorCore from "@anchor-lang/core";
import { Connection, PublicKey } from "@solana/web3.js";
import type { GachaOperatorConfig } from "./config.js";
import { MAX_PRICE_UPDATES_PER_TX } from "./constants.js";
import { loadNftProductMap } from "./mapping.js";
import {
  deltaBps,
  jpyMarkToLamports,
  lamportsToSolString,
  resolveSolUsdPrice,
} from "./mark-to-lamports.js";
import { fetchProductOracleMarks } from "./oracle-mark.js";
import {
  buildUpdatePrizePriceInstruction,
  createGachaProgram,
  fetchConfigAccount,
  fetchPrizeRecord,
  operatorRecordExists,
  sendPriceUpdateBatch,
} from "./program-client.js";

const { BN } = anchorCore;

export interface PriceSyncItem {
  mint: string;
  productId: string;
  currentLamports: string;
  targetLamports: string;
  valueJpy: number;
  nComps: number;
  deltaBps: number;
  skippedReason?: string;
}

export interface PriceSyncReport {
  cluster: string;
  config: string;
  operator: string;
  dryRun: boolean;
  solUsd: number;
  mapped: number;
  examined: number;
  wouldUpdate: number;
  updated: number;
  skipped: number;
  signatures: string[];
  items: PriceSyncItem[];
  errors: string[];
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

async function mapConcurrent<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker(): Promise<void> {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]!);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => worker())
  );
  return results;
}

function positiveEnvNumber(name: string, fallback: number): number {
  const value = Number(process.env[name] ?? fallback);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

export async function syncReferencePrices(
  config: GachaOperatorConfig,
  options: { productIds?: Iterable<string> } = {}
): Promise<PriceSyncReport> {
  const report: PriceSyncReport = {
    cluster: config.cluster,
    config: config.configPda.toBase58(),
    operator: config.operatorPubkey?.toBase58() ?? "unsigned-dry-run",
    dryRun: config.dryRun,
    solUsd: 0,
    mapped: 0,
    examined: 0,
    wouldUpdate: 0,
    updated: 0,
    skipped: 0,
    signatures: [],
    items: [],
    errors: [],
  };

  const map = loadNftProductMap(config.mappingPath);
  const requestedProducts =
    options.productIds == null ? null : new Set(options.productIds);
  const entries = map.entries.filter(
    (entry) => requestedProducts == null || requestedProducts.has(entry.productId.trim())
  );
  report.mapped = entries.length;
  if (entries.length === 0) {
    if (requestedProducts != null) return report;
    report.errors.push(
      "NFT product map is empty — add mint→productId entries in packages/gacha-operator/data/nft-product-map.json"
    );
    return report;
  }

  const solUsd = await resolveSolUsdPrice(config.solUsdPrice);
  report.solUsd = solUsd;

  const connection = new Connection(config.rpcUrl, "confirmed");
  const program = createGachaProgram(connection);
  const ref = { config: config.configPda };
  const readConcurrency = positiveEnvNumber("GACHA_PRICE_READ_CONCURRENCY", 16);
  const writeConcurrency = positiveEnvNumber("GACHA_PRICE_WRITE_CONCURRENCY", 2);

  const pending: Array<{
    mint: PublicKey;
    productId: string;
    targetLamports: bigint;
    item: PriceSyncItem;
  }> = [];

  const productIds = [...new Set(entries.map((entry) => entry.productId.trim()))];
  let marks: Awaited<ReturnType<typeof fetchProductOracleMarks>>;
  try {
    marks = await fetchProductOracleMarks(productIds);
  } catch (error) {
    report.errors.push(
      `oracle mark batch failed: ${error instanceof Error ? error.message : String(error)}`
    );
    return report;
  }

  const evaluated = await mapConcurrent(entries, readConcurrency, async (entry) => {
    const mint = new PublicKey(entry.mint);
    const productId = entry.productId.trim();
    const prize = await fetchPrizeRecord(program, mint, ref);
    if (!prize) {
      return {
        mint,
        productId,
        item: {
          mint: entry.mint,
          productId,
          currentLamports: "0",
          targetLamports: "0",
          valueJpy: 0,
          nComps: 0,
          deltaBps: 0,
          skippedReason: "prize record not found (not deposited to this tenant?)",
        } satisfies PriceSyncItem,
        pending: null,
      };
    }
    if (!prize.inPool) {
      return {
        mint,
        productId,
        item: {
          mint: entry.mint,
          productId,
          currentLamports: prize.referencePrice.toString(),
          targetLamports: prize.referencePrice.toString(),
          valueJpy: 0,
          nComps: 0,
          deltaBps: 0,
          skippedReason: "prize not in pool",
        } satisfies PriceSyncItem,
        pending: null,
      };
    }

    const mark = marks.get(productId);
    if (!mark) {
      return {
        mint,
        productId,
        item: {
          mint: entry.mint,
          productId,
          currentLamports: prize.referencePrice.toString(),
          targetLamports: prize.referencePrice.toString(),
          valueJpy: 0,
          nComps: 0,
          deltaBps: 0,
          skippedReason: `no published oracle mark (need nComps >= ${DEFAULT_PUBLISHED_MIN_COMPS})`,
        } satisfies PriceSyncItem,
        pending: null,
      };
    }

    const targetLamports = jpyMarkToLamports(mark.valueJpy, solUsd);
    const currentLamports = BigInt(prize.referencePrice.toString());
    const bps = deltaBps(currentLamports, targetLamports);
    const item: PriceSyncItem = {
      mint: entry.mint,
      productId,
      currentLamports: currentLamports.toString(),
      targetLamports: targetLamports.toString(),
      valueJpy: mark.valueJpy,
      nComps: mark.nComps,
      deltaBps: bps,
    };
    if (targetLamports === 0n) {
      item.skippedReason = "oracle mark converted to zero lamports";
      return { mint, productId, item, pending: null };
    }
    if (bps < config.minDeltaBps) {
      item.skippedReason = `delta ${bps} bps below threshold ${config.minDeltaBps}`;
      return { mint, productId, item, pending: null };
    }
    return { mint, productId, item, pending: { mint, productId, targetLamports, item } };
  });

  report.examined = evaluated.length;
  for (const result of evaluated) {
    report.items.push(result.item);
    if (result.pending) {
      report.wouldUpdate += 1;
      pending.push(result.pending);
    } else {
      report.skipped += 1;
    }
  }

  if (config.dryRun || pending.length === 0) {
    return report;
  }

  const signer = config.operatorKeypair;
  if (!signer) {
    report.errors.push(
      "Cannot send: no operator keypair. Apply the wouldUpdate rows from /inventory with Phantom or Ledger."
    );
    return report;
  }

  const configAccount = await fetchConfigAccount(program, ref.config);
  if (!configAccount) {
    report.errors.push("gacha config account not found for this program/config PDA.");
    return report;
  }
  const asOperator = !configAccount.admin.equals(signer.publicKey);
  if (asOperator && !(await operatorRecordExists(program, signer.publicKey, ref))) {
    report.errors.push("signer is neither the gacha admin nor an enabled operator.");
    return report;
  }

  const batches = chunk(pending, MAX_PRICE_UPDATES_PER_TX);
  await mapConcurrent(batches, writeConcurrency, async (batch) => {
    try {
      const instructions = await Promise.all(
        batch.map((row) =>
          buildUpdatePrizePriceInstruction(
            program,
            signer.publicKey,
            row.mint,
            new BN(row.targetLamports.toString()),
            ref,
            asOperator
          )
        )
      );
      const sig = await sendPriceUpdateBatch(connection, signer, instructions);
      report.signatures.push(sig);
      report.updated += batch.length;
      console.log(
        `[gacha-operator] updated ${batch.length} prices tx=${sig} ` +
          batch
            .map(
              (r) =>
                `${r.mint.toBase58().slice(0, 8)}… ${lamportsToSolString(BigInt(r.item.currentLamports))}→${lamportsToSolString(r.targetLamports)} SOL`
            )
            .join("; ")
      );
    } catch (error) {
      report.errors.push(
        `batch failed: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  });

  return report;
}
