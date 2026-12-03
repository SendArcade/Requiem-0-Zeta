import { readFileSync, writeFileSync } from "node:fs";

const typesPath = "packages/ingest/src/types.ts";
let types = readFileSync(typesPath, "utf8");

const oldInfer = `export function inferConditionFromTitle(title: string): Condition {
  const t = title.toLowerCase();
  if (/新品|未開封|sealed|全新/.test(t)) return "sealed";
  if (/美品|近全新|like.?new|9\\.\\?5成新/.test(t)) return "like_new";
  if (/中古|used|二手|傷/.test(t)) return "used";
  return "unknown";
}
`;

const newInfer = `export function inferConditionFromTitle(title: string): Condition {
  const t = title.toLowerCase();
  if (/新品|未開封|未使用|\\bsealed\\b|\\bmib\\b|new in box|全新/.test(t)) return "sealed";
  if (/美品|近全新|like.?new|9\\.?5成新/.test(t)) return "like_new";
  if (/中古|used|二手|傷/.test(t)) return "used";
  return "unknown";
}

/** Title 未開封/新品/MIB/未使用 wins over marketplace "used". */
export function resolveListingCondition(
  title: string,
  marketplace?: Condition
): Condition {
  const fromTitle = inferConditionFromTitle(title);
  if (fromTitle === "sealed") return "sealed";
  return marketplace ?? fromTitle;
}
`;

if (!types.includes("export function inferConditionFromTitle")) {
  throw new Error("inferConditionFromTitle not found");
}
types = types.replace(
  /export function inferConditionFromTitle\(title: string\): Condition \{[\s\S]*?\n\}\n/,
  newInfer
);
writeFileSync(typesPath, types);
console.log("patched", typesPath);

const adapters = [
  "packages/ingest/src/adapters/mercari-jp.ts",
  "packages/ingest/src/adapters/yahoo-auctions-jp.ts",
  "packages/ingest/src/adapters/ebay-com.ts",
  "packages/ingest/src/adapters/ruten-tw.ts",
  "packages/ingest/src/adapters/shopee-tw.ts",
  "packages/ingest/src/adapters/mandarake-jp.ts",
  "packages/ingest/src/adapters/suruga-ya-jp.ts",
];

for (const file of adapters) {
  let src = readFileSync(file, "utf8");
  if (!src.includes("inferConditionFromTitle")) {
    console.log("skip (no infer)", file);
    continue;
  }
  if (!src.includes("resolveListingCondition")) {
    src = src.replace(
      "inferConditionFromTitle,\n",
      "inferConditionFromTitle,\n  resolveListingCondition,\n"
    );
  }
  const before = src;
  src = src.replace(
    /condition: raw\.condition \?\? inferConditionFromTitle\(raw\.title\),/g,
    "condition: resolveListingCondition(raw.title, raw.condition),"
  );
  if (src === before) {
    console.log("no normalize replace", file);
  } else {
    writeFileSync(file, src);
    console.log("patched adapter", file);
  }
}
