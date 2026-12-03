import type { Queue } from "bullmq";
import {
  GACHA_PRICE_SYNC,
  bullmqOptsForJob,
  parseJobPayload,
  type GachaPriceSyncPayload,
} from "@beyoracle/jobs";

export function gachaPriceSyncJobId(productId: string): string {
  return `gacha-price-sync-${encodeURIComponent(productId)}`.slice(0, 200);
}

/** Enqueue one idempotent job per touched product for BullMQ fan-out. */
export async function enqueueGachaPriceSync(
  queue: Queue,
  productIds: string[]
): Promise<void> {
  const normalized = [...new Set(productIds)].filter(Boolean).sort();
  if (normalized.length === 0) return;

  await Promise.all(
    normalized.map(async (productId) => {
      const payload: GachaPriceSyncPayload = parseJobPayload(GACHA_PRICE_SYNC, {
        productIds: [productId],
      });
      await queue.add(GACHA_PRICE_SYNC, payload, {
        jobId: gachaPriceSyncJobId(productId),
        ...bullmqOptsForJob(GACHA_PRICE_SYNC),
      });
    })
  );
}
