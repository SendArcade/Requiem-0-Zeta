/**
 * Rakuma (楽天ラクマ / fril.jp) sold search — self-scrape of transaction=soldout.
 * Attribution: soldout filter + item-box HTML shape from Apify japan-flea-market /
 * SOURCE_MAP P2 notes. No official public API.
 */

const DEFAULT_ORIGIN = "https://fril.jp";

export interface RakumaItem {
  itemId: string;
  /** Hash slug in item.fril.jp/{hash} — stable URL key when present. */
  itemHash: string | null;
  title: string;
  price: number;
  currency: "JPY";
  url: string;
  /** Search cards do not expose sold timestamp; null → adapter uses fetch time. */
  soldAt: string | null;
}

export interface RakumaClientOptions {
  origin?: string;
  minIntervalMs?: number;
  maxRetries?: number;
  timeoutMs?: number;
  userAgent?: string;
}

export class RakumaAccessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RakumaAccessError";
  }
}

export class RakumaRequestError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "RakumaRequestError";
  }
}

export function rakumaItemUrl(
  itemHashOrId: string,
  origin = "https://item.fril.jp"
): string {
  if (/^[a-f0-9]{20,}$/i.test(itemHashOrId)) {
    return `${origin}/${itemHashOrId}`;
  }
  return `${origin}/${itemHashOrId}`;
}

export function soldSearchUrl(
  query: string,
  opts?: { page?: number; origin?: string }
): string {
  const origin = opts?.origin ?? DEFAULT_ORIGIN;
  const params = new URLSearchParams({
    query,
    transaction: "soldout",
    order: "desc",
    sort: "created_at",
    page: String(opts?.page ?? 1),
  });
  return `${origin}/s?${params.toString()}`;
}

export function isBlockedPage(html: string): boolean {
  return (
    /Access Denied|Just a moment|cf-browser-verification|captcha/i.test(html) ||
    (/403 Forbidden/i.test(html) && !/item-box/i.test(html))
  );
}

function decodeHtml(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function attr(chunk: string, name: string): string | null {
  const re = new RegExp(`${name}="([^"]*)"`, "i");
  const m = chunk.match(re);
  return m ? decodeHtml(m[1]!) : null;
}

/** Parse sold search HTML — item-box cards with data-rat-* attrs. */
export function parseSearchHtml(html: string, limit = 50): RakumaItem[] {
  if (isBlockedPage(html)) {
    throw new RakumaAccessError("Rakuma sold search blocked or challenge page");
  }

  const items: RakumaItem[] = [];
  const seen = new Set<string>();

  const blockRe = /<div class="item-box">([\s\S]*?)(?=<div class="item-box">|<\/section>|$)/gi;
  let blockMatch: RegExpExecArray | null;
  while ((blockMatch = blockRe.exec(html)) !== null && items.length < limit) {
    const chunk = blockMatch[1]!;
    const parsed = parseItemBox(chunk);
    if (!parsed) continue;
    if (seen.has(parsed.itemId)) continue;
    seen.add(parsed.itemId);
    items.push(parsed);
  }

  if (items.length === 0) {
    // Fallback: scan link_search_title anchors with data-rat-price
    const linkRe =
      /<a[^>]*class="[^"]*link_search_title[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;
    let linkMatch: RegExpExecArray | null;
    while ((linkMatch = linkRe.exec(html)) !== null && items.length < limit) {
      const tag = linkMatch[0]!;
      const parsed = parseItemBox(tag);
      if (!parsed) continue;
      if (seen.has(parsed.itemId)) continue;
      seen.add(parsed.itemId);
      items.push(parsed);
    }
  }

  if (items.length === 0 && /item-box|item\.fril\.jp/i.test(html)) {
    throw new Error("Rakuma sold search: page loaded but no items parsed");
  }

  return items.slice(0, limit);
}

function parseItemBox(chunk: string): RakumaItem | null {
  const href =
    chunk.match(/href="(https:\/\/item\.fril\.jp\/([a-f0-9]+))"/i) ??
    chunk.match(/href="(\/item\/([a-f0-9]+))"/i);
  const itemHash = href?.[2] ?? null;

  const ratItemId = attr(chunk, "data-rat-itemid"); // sellerId/itemId
  const gaId = chunk.match(/dimension1['"]:\s*['"](\d+)['"]/i)?.[1];
  const itemId =
    (ratItemId?.includes("/") ? ratItemId.split("/").pop() : ratItemId) ??
    gaId ??
    itemHash;
  if (!itemId) return null;

  const title =
    attr(chunk, "data-rat-item_name") ??
    attr(chunk, "data-rat-item-name") ??
    (() => {
      const t = attr(chunk, "title");
      if (!t) return null;
      // title often ends with "…の商品詳細ページへのリンク"
      return t.replace(/\s*のエンタメ.+$/, "").replace(/\s*の商品詳細.+$/, "").trim() || t;
    })();
  if (!title || title.length < 3) return null;

  const priceRaw = attr(chunk, "data-rat-price") ?? attr(chunk, "data-rat-cp-price");
  const priceFromJson = chunk.match(/"price"\s*:\s*(\d+)/)?.[1];
  const price = Number(priceRaw ?? priceFromJson ?? NaN);
  if (!Number.isFinite(price) || price <= 0) return null;

  const url = itemHash
    ? rakumaItemUrl(itemHash)
    : `https://item.fril.jp/${itemId}`;

  return {
    itemId,
    itemHash,
    title,
    price,
    currency: "JPY",
    url,
    soldAt: null,
  };
}

export class RakumaClient {
  private lastFetchAt = 0;
  private readonly origin: string;
  private readonly minIntervalMs: number;
  private readonly maxRetries: number;
  private readonly timeoutMs: number;
  private readonly userAgent: string;

  constructor(opts: RakumaClientOptions = {}) {
    this.origin = opts.origin ?? process.env.RAKUMA_ORIGIN ?? DEFAULT_ORIGIN;
    this.minIntervalMs =
      opts.minIntervalMs ?? Number(process.env.RAKUMA_MIN_INTERVAL_MS ?? 1_500);
    this.maxRetries = opts.maxRetries ?? Number(process.env.RAKUMA_MAX_RETRIES ?? 2);
    this.timeoutMs = opts.timeoutMs ?? Number(process.env.RAKUMA_TIMEOUT_MS ?? 25_000);
    this.userAgent =
      opts.userAgent ??
      process.env.RAKUMA_USER_AGENT ??
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";
  }

  async searchSold(
    query: string,
    opts?: { maxItems?: number; maxPages?: number }
  ): Promise<RakumaItem[]> {
    const maxItems = opts?.maxItems ?? 50;
    const maxPages = opts?.maxPages ?? Number(process.env.RAKUMA_MAX_PAGES ?? 3);
    const out: RakumaItem[] = [];
    const seen = new Set<string>();

    for (let page = 1; page <= maxPages && out.length < maxItems; page++) {
      const html = await this.fetchText(
        soldSearchUrl(query, { page, origin: this.origin })
      );
      if (!html) break;
      const pageItems = parseSearchHtml(html, maxItems - out.length);
      for (const item of pageItems) {
        if (seen.has(item.itemId)) continue;
        seen.add(item.itemId);
        out.push(item);
        if (out.length >= maxItems) break;
      }
      if (pageItems.length === 0) break;
    }

    return out;
  }

  private async fetchText(url: string): Promise<string> {
    await this.politeWait();
    let lastErr: Error | null = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const res = await fetch(url, {
          headers: {
            "user-agent": this.userAgent,
            accept: "text/html,application/xhtml+xml",
            "accept-language": "ja,en-US;q=0.9,en;q=0.8",
          },
          signal: AbortSignal.timeout(this.timeoutMs),
        });

        if (res.status === 404) return "";
        if (!res.ok) {
          throw new RakumaRequestError(`HTTP ${res.status}`, res.status);
        }

        return await res.text();
      } catch (err) {
        lastErr = err as Error;
        if (attempt < this.maxRetries) {
          await sleep(800 * (attempt + 1));
        }
      }
    }

    throw lastErr ?? new Error("Rakuma fetch failed");
  }

  private async politeWait(): Promise<void> {
    const elapsed = Date.now() - this.lastFetchAt;
    if (elapsed < this.minIntervalMs) {
      await sleep(this.minIntervalMs - elapsed);
    }
    this.lastFetchAt = Date.now();
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
