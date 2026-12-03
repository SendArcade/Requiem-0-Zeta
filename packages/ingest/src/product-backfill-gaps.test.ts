import type { ProductDTO } from "@beyoracle/shared";
import { describe, expect, it } from "vitest";
import {
  filterProductsByCompGap,
  parseGapMaxNComps,
  resolveProductCompCounts,
} from "./product-backfill-gaps.js";

function product(id: string): ProductDTO {
  return {
    id,
    generation: "burst",
    skuType: "starter",
    nameEn: id,
    nameJp: id,
    productCodes: [],
    aliases: [],
  };
}

describe("product backfill gaps", () => {
  it("defaults max n comps to publish floor minus one", () => {
    expect(parseGapMaxNComps(undefined)).toBe(0);
    expect(parseGapMaxNComps("1")).toBe(1);
  });

  it("keeps products at or below the comp cap", () => {
    const products = [product("a"), product("b"), product("c")];
    const counts = new Map([
      ["a", 0],
      ["b", 2],
      ["c", 3],
    ]);
    const gap = filterProductsByCompGap(products, counts, 2);
    expect(gap.map((p) => p.id)).toEqual(["a", "b"]);
  });

  it("prefers canonical all-sources snapshot but keeps legacy count during mask migration", () => {
    const canonicalMask = 255;
    const legacyMask = 127;
    const counts = resolveProductCompCounts([
      { productId: "a", nComps: 3, sourcesMask: legacyMask },
      { productId: "a", nComps: 0, sourcesMask: canonicalMask },
      { productId: "b", nComps: 5, sourcesMask: canonicalMask },
    ]);
    expect(counts.get("a")).toBe(3);
    expect(counts.get("b")).toBe(5);
  });
});
