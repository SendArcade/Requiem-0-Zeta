import { readFileSync, writeFileSync } from "node:fs";
const path = "packages/catalog/scripts/generate-products-burst.mjs";
let text = readFileSync(path, "utf8");
text = text.replace("burst-disc-z", "burst-disc-zenith");
text = text.replace(
  'partIds: ["burst-b-34-layer", "burst-disc-12", "burst-driver-variable"]',
  'partIds: ["burst-b-34-layer", "burst-disc-12", "burst-driver-volcanic"]'
);
text = text.replace('combo: "12 Variable"', 'combo: "12 Volcanic"');
text = text.replace("burst-layer-rage-longinus", "burst-b-168-layer");
writeFileSync(path, text);
console.log("fixed generator part ids");
