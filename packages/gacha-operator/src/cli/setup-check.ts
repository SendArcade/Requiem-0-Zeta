#!/usr/bin/env tsx
import { Connection, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { resolveGachaOperatorConfig } from "../config.js";
import { loadNftProductMap } from "../mapping.js";
import {
  createGachaProgram,
  fetchConfigAccount,
  operatorRecordExists,
  operatorRecordPda,
} from "../program-client.js";

async function main() {
  const config = resolveGachaOperatorConfig({ dryRun: true });
  const connection = new Connection(config.rpcUrl, "confirmed");
  const program = createGachaProgram(connection);
  const ref = { config: config.configPda };
  const map = loadNftProductMap(config.mappingPath);
  const configAccount = await fetchConfigAccount(program, config.configPda);

  const operatorPubkey = config.operatorPubkey;
  let operatorGranted: boolean | null = null;
  let operatorBalanceSol: number | null = null;
  let operatorRecord: string | null = null;
  if (operatorPubkey) {
    operatorRecord = operatorRecordPda(operatorPubkey, ref).toBase58();
    operatorGranted = await operatorRecordExists(program, operatorPubkey, ref);
    operatorBalanceSol =
      (await connection.getBalance(operatorPubkey)) / LAMPORTS_PER_SOL;
  }

  const checks = {
    cluster: config.cluster,
    rpc: config.rpcUrl,
    configPda: config.configPda.toBase58(),
    tenantExists: configAccount != null,
    tenantName: configAccount?.name ?? null,
    tenantAdmin: configAccount?.admin.toBase58() ?? null,
    operatorPubkey: operatorPubkey?.toBase58() ?? null,
    operatorBalanceSol,
    operatorRecordPda: operatorRecord,
    operatorGranted,
    mappingEntries: map.entries.length,
    databaseUrlConfigured: Boolean(process.env.DATABASE_URL?.trim()),
    secretKeyOnThisMachine: config.operatorKeypair != null,
    readyForDryRun:
      configAccount != null &&
      map.entries.length > 0 &&
      Boolean(process.env.DATABASE_URL?.trim()),
  };

  console.log(JSON.stringify(checks, null, 2));

  if (checks.secretKeyOnThisMachine) {
    console.error(
      "\nWarning: a Solana secret key is loaded from env. Prefer Phantom/Ledger and pubkey-only config."
    );
  }
  if (!checks.tenantExists) {
    console.error("\nNext: Initialize tenant at /inventory with a connected wallet.");
  }
  if (operatorPubkey && operatorGranted === false) {
    console.error(
      "\nNext: In /inventory, Add operator using this public key (optional — admin can reprice without it)."
    );
  }
  if (checks.mappingEntries === 0) {
    console.error("\nNext: Add mint→productId rows to nft-product-map.json");
  }
  if (!checks.databaseUrlConfigured) {
    console.error("\nNext: Set DATABASE_URL to Railway Postgres for oracle marks");
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
