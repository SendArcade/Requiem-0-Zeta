import { z } from "zod";
import { SOURCES } from "@beyoracle/shared";

export const cronTickPayload = z.object({
  /** Ignored by dispatchCronTick — generated fresh per fire so repeatable payloads cannot freeze it. */
  tickId: z.string().optional(),
  triggeredAt: z.string().optional(),
});

export const ingestSourcePayload = z.object({
  sourceId: z.enum(SOURCES),
  queries: z.array(z.string()),
  limitPerQuery: z.number().int().positive().optional(),
  tickId: z.string().optional(),
});

export const oracleRecomputePayload = z.object({
  partIds: z.array(z.string()).default([]),
  productIds: z.array(z.string()).default([]),
  reason: z.enum(["ingest", "manual", "backfill"]).default("ingest"),
}).refine((payload) => payload.partIds.length > 0 || payload.productIds.length > 0, {
  message: "oracle.recompute needs at least one partId or productId",
});

export const gachaPriceSyncPayload = z.object({
  productIds: z.array(z.string()).min(1),
});

export const alertsCheckPayload = z.object({
  tickId: z.string().optional(),
});

export const ingestBackfillLandedPayload = z.object({
  batchSize: z.number().int().positive().default(200),
  cursor: z.string().optional(),
});

export const productBackfillShardPayload = z.object({
  shardId: z.number().int().nonnegative(),
  shardCount: z.number().int().positive().max(10_000),
  generations: z
    .array(z.enum(["plastic", "metal", "burst", "x"]))
    .optional(),
  priorityOnly: z.boolean().optional(),
  gapsOnly: z.boolean().optional(),
  maxNComps: z.number().int().nonnegative().optional(),
  maxQueries: z.number().int().positive().optional(),
  maxProducts: z.number().int().positive().optional(),
});

export type CronTickPayload = z.infer<typeof cronTickPayload>;
export type IngestSourcePayload = z.infer<typeof ingestSourcePayload>;
export type OracleRecomputePayload = z.infer<typeof oracleRecomputePayload>;
export type GachaPriceSyncPayload = z.infer<typeof gachaPriceSyncPayload>;
export type AlertsCheckPayload = z.infer<typeof alertsCheckPayload>;
export type IngestBackfillLandedPayload = z.infer<typeof ingestBackfillLandedPayload>;
export type ProductBackfillShardPayload = z.infer<typeof productBackfillShardPayload>;

export const JOB_SCHEMAS = {
  "cron.tick": cronTickPayload,
  "ingest.source": ingestSourcePayload,
  "oracle.recompute": oracleRecomputePayload,
  "gacha.price-sync": gachaPriceSyncPayload,
  "alerts.check": alertsCheckPayload,
  "ingest.backfill-landed": ingestBackfillLandedPayload,
  "product.backfill.shard": productBackfillShardPayload,
  "poll-sources": z.object({}),
} as const;
