import { describe, expect, it, vi } from "vitest";
import { enqueueGachaPriceSync, gachaPriceSyncJobId } from "./enqueue-gacha.js";

describe("gacha price-sync enqueue", () => {
  it("uses a stable per-product job id", () => {
    expect(gachaPriceSyncJobId("prod-bx-01")).toBe(
      "gacha-price-sync-prod-bx-01"
    );
    expect(gachaPriceSyncJobId("prod-bx-01")).toBe(
      gachaPriceSyncJobId("prod-bx-01")
    );
  });

  it("deduplicates products and enqueues them in parallel", async () => {
    const add = vi.fn().mockResolvedValue(undefined);
    await enqueueGachaPriceSync({ add } as never, [
      "prod-bx-02",
      "prod-bx-01",
      "prod-bx-02",
    ]);

    expect(add).toHaveBeenCalledTimes(2);
    expect(add.mock.calls.map(([name, data]) => [name, data.productIds])).toEqual([
      ["gacha.price-sync", ["prod-bx-01"]],
      ["gacha.price-sync", ["prod-bx-02"]],
    ]);
    expect(add.mock.calls[0]?.[2]).toMatchObject({
      jobId: "gacha-price-sync-prod-bx-01",
    });
  });
});
