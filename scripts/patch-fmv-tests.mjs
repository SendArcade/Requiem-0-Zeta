import { readFileSync, writeFileSync } from "node:fs";

{
  const path = "packages/shared/src/product-recipe.test.ts";
  let text = readFileSync(path, "utf8");
  const old = `  it("allows sealed NIB starters", () => {
    expect(productMarkConditions("starter")).toContain("sealed");
    expect(productMarkConditions("starter")).toContain("used");
  });
`;
  const neu = `  it("keeps starter marks on opened starter+launcher (excludes sealed)", () => {
    expect(productMarkConditions("starter")).toEqual(DEFAULT_ORACLE_CONDITIONS);
    expect(productMarkConditions("starter")).not.toContain("sealed");
    expect(productMarkConditions("complete_loose")).toEqual(DEFAULT_ORACLE_CONDITIONS);
  });
`;
  if (!text.includes(old)) throw new Error("starter mark test not found");
  writeFileSync(path, text.replace(old, neu));
  console.log("patched", path);
}

{
  const path = "packages/ingest/src/live-product-comps.test.ts";
  let text = readFileSync(path, "utf8");
  text = text.replace(
    `import {
  productMarkConditions,
  DEFAULT_PUBLISHED_MIN_COMPS,
  PRODUCT_ORACLE_WINDOW_DAYS,
  isLiveMarketplaceComp as isLiveFromShared,
} from "@beyoracle/shared";
import { computeOracleValue } from "@beyoracle/oracle";
`,
    `import {
  productMarkConditions,
  DEFAULT_PUBLISHED_MIN_COMPS,
  PRODUCT_ORACLE_WINDOW_DAYS,
  BURST_FMV_PRIMARY_WINDOW_DAYS,
  BURST_FMV_FALLBACK_WINDOW_DAYS,
  isLiveMarketplaceComp as isLiveFromShared,
} from "@beyoracle/shared";
import { computeOracleValue, computeProductOracleValue, resolveProductOracleWindowDays } from "@beyoracle/oracle";
`
  );

  text = text.replace(
    `    expect(webProductData).toContain("PRODUCT_ORACLE_WINDOW_DAYS");
    expect(webProductData).toMatch(/windowDays:\\s*PRODUCT_ORACLE_WINDOW_DAYS/);

    // Snapshot recompute uses same live gate + window constant
    expect(persist).toContain("isLiveMarketplaceComp");
    expect(persist).toContain("PRODUCT_ORACLE_WINDOW_DAYS");
`,
    `    expect(webProductData).toContain("resolveProductOracleWindowDays");
    expect(webProductData).toContain("computeProductOracleValue");

    // Snapshot recompute uses same live gate + generation-aware window
    expect(persist).toContain("isLiveMarketplaceComp");
    expect(persist).toContain("computeProductOracleValue");
`
  );

  const extra = `
  it("sealed comps do not move default or starter marks", () => {
    const now = new Date();
    const mixed = [
      ...[1, 2, 3].map((i) => ({
        price: 1200 + i,
        currency: "JPY" as const,
        source: "mercari_jp" as const,
        observedAt: now,
        status: "sold" as const,
        condition: "used" as const,
      })),
      ...[1, 2, 3].map((i) => ({
        price: 9000 + i,
        currency: "JPY" as const,
        source: "mercari_jp" as const,
        observedAt: now,
        status: "sold" as const,
        condition: "sealed" as const,
      })),
    ];
    const starter = computeOracleValue("prod-burst-b-34-starter", mixed, {
      minComps: DEFAULT_PUBLISHED_MIN_COMPS,
      conditions: productMarkConditions("starter"),
      engine: "v1",
    });
    expect(starter).not.toBeNull();
    expect(starter!.nComps).toBe(3);
    expect(starter!.value).toBeLessThan(2000);

    const loose = computeOracleValue("prod-burst-b-34-complete-loose", mixed, {
      minComps: DEFAULT_PUBLISHED_MIN_COMPS,
      conditions: productMarkConditions("complete_loose"),
      engine: "v1",
    });
    expect(loose!.nComps).toBe(3);
    expect(loose!.value).toBeLessThan(2000);
  });

  it("Burst FMV prefers 7-day sold comps and falls back to 90d when n<3", () => {
    expect(BURST_FMV_PRIMARY_WINDOW_DAYS).toBe(7);
    expect(BURST_FMV_FALLBACK_WINDOW_DAYS).toBe(90);
    const now = new Date();
    const d2 = new Date(now.getTime() - 2 * 24 * 3600 * 1000);
    const d30 = new Date(now.getTime() - 30 * 24 * 3600 * 1000);
    const recent3 = [1, 2, 3].map((i) => ({
      price: 2000 + i,
      currency: "JPY" as const,
      source: "mercari_jp" as const,
      observedAt: d2,
      status: "sold" as const,
      condition: "used" as const,
    }));
    const older = [1, 2, 3].map((i) => ({
      price: 4000 + i,
      currency: "JPY" as const,
      source: "mercari_jp" as const,
      observedAt: d30,
      status: "sold" as const,
      condition: "used" as const,
    }));
    const sealedOld = {
      price: 12000,
      currency: "JPY" as const,
      source: "mercari_jp" as const,
      observedAt: d2,
      status: "sold" as const,
      condition: "sealed" as const,
    };
    const product = {
      id: "prod-burst-b-34-starter",
      generation: "burst" as const,
      skuType: "starter" as const,
    };
    const primary = computeProductOracleValue(product, [...recent3, sealedOld], {
      engine: "v1",
    });
    expect(primary).not.toBeNull();
    expect(primary!.nComps).toBe(3);
    expect(primary!.value).toBeLessThan(3000);
    expect(
      resolveProductOracleWindowDays("burst", [...recent3, sealedOld], {
        conditions: productMarkConditions("starter"),
      })
    ).toBe(7);

    const fallback = computeProductOracleValue(product, [recent3[0]!, ...older, sealedOld], {
      engine: "v1",
    });
    expect(fallback).not.toBeNull();
    expect(fallback!.nComps).toBe(4);
    expect(
      resolveProductOracleWindowDays("burst", [recent3[0]!, ...older, sealedOld], {
        conditions: productMarkConditions("starter"),
      })
    ).toBe(90);

    expect(resolveProductOracleWindowDays("metal", recent3, {
      conditions: productMarkConditions("starter"),
    })).toBe(PRODUCT_ORACLE_WINDOW_DAYS);
  });
`;

  if (!text.includes("describe(\"live product comps quality gates\"")) {
    throw new Error("describe block missing");
  }
  text = text.replace(
    `  it("PRODUCT_ORACLE_WINDOW_DAYS is multi-month (≥180)", () => {
    expect(PRODUCT_ORACLE_WINDOW_DAYS).toBeGreaterThanOrEqual(180);
  });
`,
    `  it("PRODUCT_ORACLE_WINDOW_DAYS is multi-month (≥180)", () => {
    expect(PRODUCT_ORACLE_WINDOW_DAYS).toBeGreaterThanOrEqual(180);
  });
${extra}`
  );
  writeFileSync(path, text);
  console.log("patched", path);
}

{
  const path = "packages/shared/src/grading-pools.test.ts";
  let text = readFileSync(path, "utf8");
  if (!text.includes("未使用")) {
    text = text.replace(
      `expect(inferConditionFromTitle("ベイブレードX 未開封 新品")).toBe("sealed");`,
      `expect(inferConditionFromTitle("ベイブレードX 未開封 新品")).toBe("sealed");
    expect(inferConditionFromTitle("B-34 未使用 MIB")).toBe("sealed");`
    );
    writeFileSync(path, text);
    console.log("patched", path);
  }
}

{
  const path = "packages/oracle/src/matcher.test.ts";
  let text = readFileSync(path, "utf8");
  text = text.replace("Winning Valkyrie B-34", "Winning Valkyrie B-104");
  text = text.replace('productCodes: ["B-34"]', 'productCodes: ["B-104"]');
  writeFileSync(path, text);
  console.log("patched matcher.test.ts aliases");
}
