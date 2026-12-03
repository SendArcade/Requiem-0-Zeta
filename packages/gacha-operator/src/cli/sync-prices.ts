#!/usr/bin/env tsx
import { resolveGachaOperatorConfig } from "../config.js";
import { syncReferencePrices } from "../sync-reference-prices.js";

async function main() {
  const dryRun =
    process.argv.includes("--dry-run") ||
    process.env.GACHA_DRY_RUN === "1" ||
    !process.argv.includes("--send");

  const config = resolveGachaOperatorConfig({ dryRun });
  console.log(
    `[gacha-operator] sync cluster=${config.cluster} config=${config.configPda.toBase58()} ` +
      `operator=${config.operatorPubkey?.toBase58() ?? "none"} dryRun=${config.dryRun}`
  );

  const report = await syncReferencePrices(config);
  console.log(JSON.stringify(report, null, 2));

  if (report.errors.length) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
