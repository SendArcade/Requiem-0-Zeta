import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  parseSearchHtml,
  rakumaItemUrl,
  soldSearchUrl,
} from "./client.js";

const FIXTURE = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "fixtures/search-snippet.html"),
  "utf8"
);

describe("rakuma sold search parser", () => {
  it("builds soldout search URL", () => {
    const url = soldSearchUrl("ベイブレードX");
    expect(url).toContain("fril.jp/s?");
    expect(url).toContain("transaction=soldout");
    expect(url).toContain(encodeURIComponent("ベイブレードX"));
  });

  it("parses sold items from item-box cards", () => {
    const items = parseSearchHtml(FIXTURE, 10);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      itemId: "850268336",
      title: expect.stringContaining("UX-21"),
      price: 8499,
      currency: "JPY",
    });
    expect(items[0]!.itemHash).toBe("c427b29a60488e8ad337cbb96b8afb0a");
    expect(rakumaItemUrl(items[0]!.itemHash!)).toContain(
      "item.fril.jp/c427b29a60488e8ad337cbb96b8afb0a"
    );
    expect(items[1]).toMatchObject({
      itemId: "850237931",
      price: 3980,
    });
  });
});
