import { readFileSync, writeFileSync } from "node:fs";
const path = "packages/catalog/scripts/build-products.ts";
let text = readFileSync(path, "utf8");
const reps = [
  ['driverId: "burst-driver-variable",\n      nameEn: "Winning Valkyrie"',
   'driverId: "burst-driver-volcanic",\n      nameEn: "Winning Valkyrie"'],
  ['discId: "burst-disc-z",', 'discId: "burst-disc-zenith",'],
  ['layerId: "burst-layer-rage-longinus",', 'layerId: "burst-b-168-layer",'],
];
for (const [a, b] of reps) {
  if (!text.includes(a)) throw new Error("missing\n" + a);
  text = text.replace(a, b);
}
writeFileSync(path, text);
console.log("build-products ids fixed");
