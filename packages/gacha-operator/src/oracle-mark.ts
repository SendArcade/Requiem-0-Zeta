import { getDb, productOracleSnapshots } from "@beyoracle/db";
import { allSourcesMask, DEFAULT_PUBLISHED_MIN_COMPS } from "@beyoracle/shared";
import { and, eq, inArray } from "drizzle-orm";

export interface ProductOracleMark {
  productId: string;
  valueJpy: number;
  nComps: number;
  confidence: string;
}

export async function fetchProductOracleMark(
  productId: string
): Promise<ProductOracleMark | null> {
  const marks = await fetchProductOracleMarks([productId]);
  return marks.get(productId) ?? null;
}

/** Read all requested marks in one indexed query for event-driven sync. */
export async function fetchProductOracleMarks(
  productIds: string[]
): Promise<Map<string, ProductOracleMark>> {
  const ids = [...new Set(productIds.map((id) => id.trim()).filter(Boolean))];
  if (ids.length === 0) return new Map();

  const db = getDb();
  const rows = await db
    .select({
      productId: productOracleSnapshots.productId,
      value: productOracleSnapshots.value,
      nComps: productOracleSnapshots.nComps,
      confidence: productOracleSnapshots.confidence,
    })
    .from(productOracleSnapshots)
    .where(
      and(
        inArray(productOracleSnapshots.productId, ids),
        eq(productOracleSnapshots.sourcesMask, allSourcesMask())
      )
    );

  return new Map(
    rows
      .filter((row) => row.value != null && row.nComps >= DEFAULT_PUBLISHED_MIN_COMPS)
      .map((row) => [
        row.productId,
        {
          productId: row.productId,
          valueJpy: row.value,
          nComps: row.nComps,
          confidence: row.confidence,
        },
      ])
  );
}
