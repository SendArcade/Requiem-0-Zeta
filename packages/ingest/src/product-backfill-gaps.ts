import { getDb, productOracleSnapshots } from "@beyoracle/db";
import type { ProductDTO } from "@beyoracle/shared";
import { DEFAULT_PUBLISHED_MIN_COMPS, allSourcesMask } from "@beyoracle/shared";

/** Best comp count per product during sourcesMask migration (prefer canonical all-sources row). */
export function resolveProductCompCounts(
  snaps: ReadonlyArray<{
    productId: string;
    nComps: number | null;
    sourcesMask: number;
  }>
): Map<string, number> {
  const canonicalMask = allSourcesMask();
  const byProduct = new Map<
    string,
    { canonical?: number; max: number }
  >();

  for (const snap of snaps) {
    const n = snap.nComps ?? 0;
    const cur = byProduct.get(snap.productId) ?? { max: 0 };
    cur.max = Math.max(cur.max, n);
    if (snap.sourcesMask === canonicalMask) {
      cur.canonical = n;
    }
    byProduct.set(snap.productId, cur);
  }

  return new Map(
    [...byProduct.entries()].map(([productId, row]) => [
      productId,
      row.canonical !== undefined
        ? Math.max(row.canonical, row.max)
        : row.max,
    ])
  );
}

/** Products with fewer than this many live comps are targeted in gaps-only backfill. */
export function parseGapMaxNComps(raw?: string | number | null): number {
  if (raw === undefined || raw === null || raw === "") {
    return DEFAULT_PUBLISHED_MIN_COMPS - 1;
  }
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`Invalid PRODUCT_BACKFILL_MAX_N_COMPS: ${raw}`);
  }
  return Math.floor(n);
}

export function gapsOnlyFromEnv(): boolean {
  return process.env.PRODUCT_BACKFILL_GAPS_ONLY === "1";
}

/** Published comp count per productId (0 when no snapshot row). */
export async function loadProductCompCounts(): Promise<Map<string, number>> {
  const db = getDb();
  const snaps = await db
    .select({
      productId: productOracleSnapshots.productId,
      nComps: productOracleSnapshots.nComps,
      sourcesMask: productOracleSnapshots.sourcesMask,
    })
    .from(productOracleSnapshots);

  return resolveProductCompCounts(snaps);
}

export function filterProductsByCompGap(
  products: ProductDTO[],
  compCounts: Map<string, number>,
  maxNComps: number
): ProductDTO[] {
  return products.filter((p) => (compCounts.get(p.id) ?? 0) <= maxNComps);
}

export async function filterPublishableGaps(
  products: ProductDTO[],
  maxNComps?: number
): Promise<{ products: ProductDTO[]; compCounts: Map<string, number> }> {
  const cap = maxNComps ?? parseGapMaxNComps(process.env.PRODUCT_BACKFILL_MAX_N_COMPS);
  const compCounts = await loadProductCompCounts();
  return {
    products: filterProductsByCompGap(products, compCounts, cap),
    compCounts,
  };
}
