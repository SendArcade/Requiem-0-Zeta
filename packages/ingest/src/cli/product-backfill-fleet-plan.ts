/**
 * Print fleet plan: shard counts, products per shard, sample product IDs.
 *
 *   PRODUCT_BACKFILL_SHARD_COUNT=64 pnpm --filter @beyoracle/ingest exec tsx src/cli/product-backfill-fleet-plan.ts
 *
 * Gap-only preview (needs DATABASE_URL):
 *   PRODUCT_BACKFILL_GAPS_ONLY=1 PRODUCT_BACKFILL_SHARD_COUNT=64 pnpm backfill:products:fleet-plan
 */
import {
  assertShardPartition,
  assertShardPartitionAsync,
  listProductsForShard,
  listProductsForShardAsync,
  parseShardCount,
} from "../product-backfill-shards.js";
import { gapsOnlyFromEnv } from "../product-backfill-gaps.js";
import { listPublishableProducts, parseProductBackfillGenerations } from "../product-backfill-query-plan.js";

async function main() {
  const shardCount = parseShardCount(process.env.PRODUCT_BACKFILL_SHARD_COUNT ?? 32);
  const generations = parseProductBackfillGenerations();

  const gapsOnly = gapsOnlyFromEnv();
  const partition = gapsOnly
    ? await assertShardPartitionAsync(shardCount, {
        generations: [...generations],
        gapsOnly: true,
      })
    : assertShardPartition(shardCount, {
        generations: [...generations],
      });

  const fullPublishable = listPublishableProducts({ generations: [...generations] }).length;

  const sampleShard0 = gapsOnly
    ? (await listProductsForShardAsync(0, shardCount, {
        generations: [...generations],
        gapsOnly: true,
      }))
        .slice(0, 5)
        .map((p) => ({ id: p.id, gen: p.generation, sku: p.skuType }))
    : listProductsForShard(0, shardCount, { generations: [...generations] })
        .slice(0, 5)
        .map((p) => ({ id: p.id, gen: p.generation, sku: p.skuType }));

  console.log(
    JSON.stringify(
      {
        shardCount,
        generations,
        gapsOnly,
        fullPublishableProducts: fullPublishable,
        targetedProducts: partition.total,
        skippedWithMark: gapsOnly ? fullPublishable - partition.total : 0,
        emptyShards: partition.emptyShards,
        minPerShard: Math.min(...partition.perShard),
        maxPerShard: Math.max(...partition.perShard),
        avgPerShard: Number((partition.total / shardCount).toFixed(1)),
        perShard: partition.perShard,
        sampleShard0,
        railwayHint: {
          enqueue:
            "PRODUCT_BACKFILL_GAPS_ONLY=1 PRODUCT_BACKFILL_RUN_ID=2026-08-gaps PRODUCT_BACKFILL_ENQUEUE=1 PRODUCT_BACKFILL_FLEET=1 PRODUCT_BACKFILL_SHARD_COUNT=64 MERCARI_API_ENABLED=1 BACKFILL_PAUSE_CRON_INGEST=1 WORKER_CONCURRENCY=8",
          scale: "Scale worker replicas (e.g. 16–64); each drains product.backfill.shard jobs",
          after: "PRODUCT_BACKFILL_ENQUEUE_DONE=1; run purge:bad-comps; product:coverage",
        },
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
