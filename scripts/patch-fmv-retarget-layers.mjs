import { readFileSync, writeFileSync } from "node:fs";

const retargets = [
  { id: "burst-b-97-layer", from: "B-97", to: "B-148" },
  { id: "burst-b-127-layer", from: "B-127", to: "B-128" },
  { id: "burst-b-168-layer", from: "B-168", to: "B-180" },
];

for (const file of [
  "packages/catalog/data/parts.json",
  "packages/catalog/data/seeds/curated-parts.json",
]) {
  const parts = JSON.parse(readFileSync(file, "utf8"));
  for (const r of retargets) {
    const part = parts.find((p) => p.id === r.id);
    if (!part) continue;
    part.productCodes = (part.productCodes ?? [])
      .map((c) => (c === r.from ? r.to : c))
      .filter((c, i, a) => a.indexOf(c) === i);
    if (!part.productCodes.includes(r.to)) part.productCodes.push(r.to);
    console.log(file, r.id, "->", part.productCodes);
  }
  writeFileSync(file, JSON.stringify(parts, null, 2) + "\n");
}
