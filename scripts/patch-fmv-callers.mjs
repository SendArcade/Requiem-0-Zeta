import { readFileSync, writeFileSync } from "node:fs";

function mustInclude(text, needle, label) {
  if (!text.includes(needle)) throw new Error("missing in " + label + ": " + needle.slice(0, 80));
}

// persist.ts
{
  const path = "packages/ingest/src/persist.ts";
  let text = readFileSync(path, "utf8");
  text = text.replace(
    "  computeOracleValue,\n  type CompInput,\n} from \"@beyoracle/oracle\";",
    "  computeOracleValue,\n  computeProductOracleValue,\n  type CompInput,\n} from \"@beyoracle/oracle\";"
  );
  const oldSnap = `  const snap = computeOracleValue(productId, comps, {
    sourcesMask: allSourcesMask(),
    targetCurrency: "JPY",
    minComps: DEFAULT_PUBLISHED_MIN_COMPS,
    conditions: productMarkConditions(product.skuType),
    windowDays: PRODUCT_ORACLE_WINDOW_DAYS,
  });
`;
  const newSnap = `  const snap = computeProductOracleValue(product, comps, {
    sourcesMask: allSourcesMask(),
    targetCurrency: "JPY",
  });
`;
  mustInclude(text, oldSnap, path);
  text = text.replace(oldSnap, newSnap);
  writeFileSync(path, text);
  console.log("patched", path);
}

// product-data.ts
{
  const path = "apps/web/src/lib/product-data.ts";
  let text = readFileSync(path, "utf8");
  text = text.replace(
    "import { matchToProduct, computeOracleValue, buildTimeSeries } from \"@beyoracle/oracle\";",
    "import { matchToProduct, computeOracleValue, computeProductOracleValue, resolveProductOracleWindowDays, buildTimeSeries } from \"@beyoracle/oracle\";"
  );

  const oldDb = `  const oracle = recipe.canPublishMark
    ? computeOracleValue(productId, compsInput, {
        targetCurrency: displayCurrency,
        sourcesMask,
        conditions: markConditions,
        minComps: DEFAULT_PUBLISHED_MIN_COMPS,
        windowDays: PRODUCT_ORACLE_WINDOW_DAYS,
      })
    : null;

  const chart = buildTimeSeries(compsInput, {
    sourcesMask,
    targetCurrency: displayCurrency,
    conditions: markConditions,
    windowDays: PRODUCT_ORACLE_WINDOW_DAYS,
  });
`;
  const newDb = `  const windowDays = resolveProductOracleWindowDays(product.generation, compsInput, {
    conditions: markConditions,
    minComps: DEFAULT_PUBLISHED_MIN_COMPS,
    sourcesMask,
  });

  const oracle = recipe.canPublishMark
    ? computeProductOracleValue(product, compsInput, {
        targetCurrency: displayCurrency,
        sourcesMask,
        conditions: markConditions,
        minComps: DEFAULT_PUBLISHED_MIN_COMPS,
      })
    : null;

  const chart = buildTimeSeries(compsInput, {
    sourcesMask,
    targetCurrency: displayCurrency,
    conditions: markConditions,
    windowDays,
  });
`;
  mustInclude(text, oldDb, path + " db");
  text = text.replace(oldDb, newDb);

  const oldFix = `  const oracle = recipe.canPublishMark
    ? computeOracleValue(productId, compsInput, {
        targetCurrency: displayCurrency,
        sourcesMask: allSourcesMask(),
        conditions: markConditions,
        minComps: DEFAULT_PUBLISHED_MIN_COMPS,
        windowDays: PRODUCT_ORACLE_WINDOW_DAYS,
      })
    : null;

  const chart = buildTimeSeries(compsInput, {
    sourcesMask,
    targetCurrency: displayCurrency,
    conditions: markConditions,
    windowDays: PRODUCT_ORACLE_WINDOW_DAYS,
  });
`;
  const newFix = `  const windowDays = resolveProductOracleWindowDays(product.generation, compsInput, {
    conditions: markConditions,
    minComps: DEFAULT_PUBLISHED_MIN_COMPS,
    sourcesMask,
  });

  const oracle = recipe.canPublishMark
    ? computeProductOracleValue(product, compsInput, {
        targetCurrency: displayCurrency,
        sourcesMask: allSourcesMask(),
        conditions: markConditions,
        minComps: DEFAULT_PUBLISHED_MIN_COMPS,
      })
    : null;

  const chart = buildTimeSeries(compsInput, {
    sourcesMask,
    targetCurrency: displayCurrency,
    conditions: markConditions,
    windowDays,
  });
`;
  mustInclude(text, oldFix, path + " fixtures");
  text = text.replace(oldFix, newFix);
  writeFileSync(path, text);
  console.log("patched", path);
}
