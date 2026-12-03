import { readFileSync, writeFileSync } from "node:fs";

const path = "packages/shared/src/index.ts";
let text = readFileSync(path, "utf8");

const oldFn = `/**
 * Condition pool for a product mark — variants stay separated:
 * complete_sealed → sealed only; complete_loose → used secondary; starter → used + sealed NIB.
 */
export function productMarkConditions(skuType: SkuType): Condition[] {
  switch (skuType) {
    case "complete_sealed":
    case "sealed":
      return [...SEALED_ORACLE_CONDITIONS];
    case "starter":
      // Live JP titles often sell NIB starters as スターター 未開封 (condition=sealed).
      return ["used", "like_new", "unknown", "sealed"];
    case "complete_loose":
    default:
      return [...DEFAULT_ORACLE_CONDITIONS];
  }
}
`;

const newFn = `/**
 * Condition pool for a product mark — variants stay separated:
 * complete_sealed / sealed → factory MIB only;
 * complete_loose → used secondary (default mark);
 * starter → opened starter+launcher only (never sealed/NIB).
 */
export function productMarkConditions(skuType: SkuType): Condition[] {
  switch (skuType) {
    case "complete_sealed":
    case "sealed":
      return [...SEALED_ORACLE_CONDITIONS];
    case "starter":
    case "complete_loose":
    default:
      return [...DEFAULT_ORACLE_CONDITIONS];
  }
}
`;

if (!text.includes(oldFn)) throw new Error("productMarkConditions block not found");
text = text.replace(oldFn, newFn);

const oldWin = `/** Product oracle lookback — multi-month secondary market (plastic/metal need longer windows). */
export const PRODUCT_ORACLE_WINDOW_DAYS = 180;
`;

const newWin = `/** Product oracle lookback — multi-month secondary market (plastic/metal need longer windows). */
export const PRODUCT_ORACLE_WINDOW_DAYS = 180;

/** Burst FMV: prefer 7-day sold comps; fall back to 90d only if 7d has fewer than min comps. */
export const BURST_FMV_PRIMARY_WINDOW_DAYS = 7;
export const BURST_FMV_FALLBACK_WINDOW_DAYS = 90;
`;

if (!text.includes(oldWin)) throw new Error("PRODUCT_ORACLE_WINDOW_DAYS block not found");
text = text.replace(oldWin, newWin);

writeFileSync(path, text);
console.log("patched", path);
