import { loadFixtureObservations } from "@beyoracle/catalog";
import type { ObservationDTO } from "@beyoracle/shared";
import {
  resolveListingCondition,
  makeObservationId,
  type PricingSource,
  type RawListing,
  type SearchOpts,
} from "../types.js";
import { RakumaClient, type RakumaItem } from "./rakuma/client.js";

/**
 * Rakuma JP (楽天ラクマ / fril.jp) sold listings — HTML soldout search.
 * Env: RAKUMA_API_ENABLED=1
 * Attribution: docs/SOURCE_MAP.md P2; Apify japan-flea-market soldout filter shape.
 */
export class RakumaJpSource implements PricingSource {
  readonly id = "rakuma_jp" as const;

  private client: RakumaClient | null = null;

  private liveEnabled(): boolean {
    return process.env.RAKUMA_API_ENABLED === "1";
  }

  private strict(): boolean {
    return process.env.RAKUMA_STRICT === "1";
  }

  private getClient(): RakumaClient {
    this.client ??= new RakumaClient();
    return this.client;
  }

  async search(query: string, opts: SearchOpts = {}): Promise<RawListing[]> {
    const limit = opts.limit ?? 50;

    if (this.liveEnabled() && query.trim()) {
      try {
        const items = await this.getClient().searchSold(query, {
          maxItems: limit,
          maxPages: Number(process.env.RAKUMA_MAX_PAGES ?? 3),
        });
        if (items.length === 0 && !this.strict()) {
          console.warn(
            `[rakuma_jp] live search returned 0 rows for "${query}"; falling back to fixtures`
          );
          return this.searchFixtures(query, limit, opts, true);
        }
        let rows = items.map((item) => this.toRawListing(item, query));
        if (opts.status) {
          rows = rows.filter((r) => r.status === opts.status);
        }
        return rows.slice(0, limit);
      } catch (err) {
        if (this.strict()) throw err;
        console.warn(
          `[rakuma_jp] live search failed (${(err as Error).message}); falling back to fixtures`
        );
        return this.searchFixtures(query, limit, opts, true);
      }
    }

    return this.searchFixtures(query, limit, opts);
  }

  private toRawListing(item: RakumaItem, query: string): RawListing {
    return {
      externalId: item.itemId,
      title: item.title,
      price: item.price,
      currency: "JPY",
      status: "sold",
      url: item.url,
      observedAt: item.soldAt ?? new Date().toISOString(),
      raw: {
        live: true,
        query,
        venue: "rakuma_jp",
        itemHash: item.itemHash,
        priceKind: "confirmed_sale",
      },
    };
  }

  private searchFixtures(
    query: string,
    limit: number,
    opts: SearchOpts,
    broad = false
  ): RawListing[] {
    const fixtures = loadFixtureObservations("rakuma_jp");

    let results: RawListing[] = fixtures.map((f) => ({
      externalId: f.externalId,
      title: f.title,
      price: f.price,
      currency: f.currency,
      status: f.status,
      condition: f.condition,
      url: f.url,
      observedAt: f.observedAt,
      raw: { fixture: true, query, priceKind: "fixture_sold" },
    }));

    if (query.trim() && !broad) {
      const q = query.toLowerCase();
      results = results.filter(
        (r) =>
          r.title.toLowerCase().includes(q) ||
          r.externalId.toLowerCase().includes(q)
      );
    }

    if (opts.status) {
      results = results.filter((r) => r.status === opts.status);
    }

    return results.slice(0, limit);
  }

  normalize(raw: RawListing): ObservationDTO {
    return {
      id: makeObservationId(this.id, raw.externalId),
      source: this.id,
      externalId: raw.externalId,
      title: raw.title,
      price: raw.price,
      currency: raw.currency,
      status: raw.status,
      condition: resolveListingCondition(raw.title, raw.condition),
      url: raw.url,
      observedAt: new Date(raw.observedAt),
      rawJson: raw.raw ?? {},
    };
  }
}
