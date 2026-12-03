import { describe, expect, it } from "vitest";
import { parseJobPayload } from "./index.js";

describe("oracle.recompute payload", () => {
  it("accepts product-only recomputes", () => {
    expect(
      parseJobPayload("oracle.recompute", {
        productIds: ["prod-bx-01"],
        reason: "ingest",
      })
    ).toEqual({
      partIds: [],
      productIds: ["prod-bx-01"],
      reason: "ingest",
    });
  });

  it("rejects empty recomputes", () => {
    expect(() =>
      parseJobPayload("oracle.recompute", { partIds: [], productIds: [] })
    ).toThrow(/at least one partId or productId/);
  });
});

describe("gacha.price-sync payload", () => {
  it("requires at least one product", () => {
    expect(
      parseJobPayload("gacha.price-sync", { productIds: ["prod-bx-01"] })
    ).toEqual({ productIds: ["prod-bx-01"] });
  });
});
