import { readFileSync, writeFileSync } from "node:fs";

{
  const path = "packages/ingest/src/persist.ts";
  let text = readFileSync(path, "utf8");
  text = text.replace("  isLiveMarketplaceComp,\n  productMarkConditions,\n", "  isLiveMarketplaceComp,\n");
  text = text.replace(
    "  // Multi-month secondary market (vintage plastic/metal need longer lookback).\n  const snap = computeProductOracleValue",
    "  // Burst: 7d then 90d fallback. Other gens: multi-month window. Sealed never in default/starter pool.\n  const snap = computeProductOracleValue"
  );
  writeFileSync(path, text);
  console.log("cleaned", path);
}

{
  const path = "apps/web/src/lib/product-data.ts";
  let text = readFileSync(path, "utf8");
  text = text.replace("  DEFAULT_PUBLISHED_MIN_COMPS,\n  PRODUCT_ORACLE_WINDOW_DAYS,\n", "  DEFAULT_PUBLISHED_MIN_COMPS,\n");
  writeFileSync(path, text);
  console.log("cleaned", path);
}
