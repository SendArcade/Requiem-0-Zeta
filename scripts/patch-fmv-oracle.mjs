import { readFileSync, writeFileSync } from "node:fs";

const path = "packages/oracle/src/oracle-value.ts";
let text = readFileSync(path, "utf8");

const oldImport = `import {
  allSourcesMask,
  convertCurrency,
  DEFAULT_ORACLE_CONDITIONS,
  feedsOracleMark,
  maskFromSources,
  resolveCompPriceJpy,
  resolveEvidenceKind,
  sourcesFromMask,
} from "@beyoracle/shared";
`;

const newImport = `import type { Generation, ProductDTO, SkuType } from "@beyoracle/shared";
import {
  allSourcesMask,
  BURST_FMV_FALLBACK_WINDOW_DAYS,
  BURST_FMV_PRIMARY_WINDOW_DAYS,
  convertCurrency,
  DEFAULT_ORACLE_CONDITIONS,
  DEFAULT_PUBLISHED_MIN_COMPS,
  feedsOracleMark,
  maskFromSources,
  PRODUCT_ORACLE_WINDOW_DAYS,
  productMarkConditions,
  resolveCompPriceJpy,
  resolveEvidenceKind,
  sourcesFromMask,
} from "@beyoracle/shared";
`;

if (!text.includes(oldImport)) throw new Error("import block not found");
text = text.replace(oldImport, newImport);

text = text.replace(
  "minComps = 1,",
  "minComps = DEFAULT_PUBLISHED_MIN_COMPS,"
);

if (!text.includes("minComps = DEFAULT_PUBLISHED_MIN_COMPS,")) {
  throw new Error("failed to replace default minComps");
}

const helper = `
/** Burst: 7-day sold window, fall back to 90d only when 7d has fewer than min comps. */
export function resolveProductOracleWindowDays(
  generation: Generation,
  comps: CompInput[],
  opts: {
    conditions: import("@beyoracle/shared").Condition[];
    minComps?: number;
    sourcesMask?: number;
  }
): number {
  if (generation !== "burst") return PRODUCT_ORACLE_WINDOW_DAYS;
  const minComps = opts.minComps ?? DEFAULT_PUBLISHED_MIN_COMPS;
  const sourcesMask = opts.sourcesMask ?? allSourcesMask();
  const primary = filterComps(comps, {
    windowDays: BURST_FMV_PRIMARY_WINDOW_DAYS,
    sourcesMask,
    conditions: opts.conditions,
  });
  if (primary.length >= minComps) return BURST_FMV_PRIMARY_WINDOW_DAYS;
  return BURST_FMV_FALLBACK_WINDOW_DAYS;
}

export function computeProductOracleValue(
  product: Pick<ProductDTO, "id" | "generation" | "skuType">,
  comps: CompInput[],
  opts: Omit<OracleOptions, "windowDays" | "conditions" | "minComps"> & {
    conditions?: import("@beyoracle/shared").Condition[];
    minComps?: number;
  } = {}
) {
  const conditions = opts.conditions ?? productMarkConditions(product.skuType as SkuType);
  const minComps = opts.minComps ?? DEFAULT_PUBLISHED_MIN_COMPS;
  const windowDays = resolveProductOracleWindowDays(product.generation, comps, {
    conditions,
    minComps,
    sourcesMask: opts.sourcesMask,
  });
  return computeOracleValue(product.id, comps, {
    ...opts,
    conditions,
    minComps,
    windowDays,
  });
}
`;

if (!text.includes("export { filterComps };")) {
  throw new Error("filterComps export not found");
}
text = text.replace("export { filterComps };", helper + "\nexport { filterComps };");

writeFileSync(path, text);
console.log("patched", path);

const idx = "packages/oracle/src/index.ts";
let index = readFileSync(idx, "utf8");
if (!index.includes("resolveProductOracleWindowDays")) {
  index = index.replace(
    "  computeOracleValue,\n  computeOracleByCondition,\n",
    "  computeOracleValue,\n  computeProductOracleValue,\n  resolveProductOracleWindowDays,\n  computeOracleByCondition,\n"
  );
  writeFileSync(idx, index);
  console.log("patched", idx);
}
