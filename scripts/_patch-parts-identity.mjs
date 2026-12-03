import { readFileSync, writeFileSync } from "node:fs";

function load(rel) {
  return JSON.parse(readFileSync(rel, "utf8"));
}
function save(rel, data) {
  writeFileSync(rel, JSON.stringify(data, null, 2) + "\n");
}

const parts = load("packages/catalog/data/parts.json");
const byId = new Map(parts.map((p) => [p.id, p]));
function req(id) {
  const p = byId.get(id);
  if (!p) throw new Error("missing " + id);
  return p;
}
function upsert(part) {
  const i = parts.findIndex((p) => p.id === part.id);
  if (i >= 0) {
    parts[i] = { ...parts[i], ...part, attrs: { ...parts[i].attrs, ...part.attrs } };
    byId.set(part.id, parts[i]);
  } else {
    parts.push(part);
    byId.set(part.id, part);
  }
}
function addCode(id, code) {
  const p = req(id);
  if (!p.productCodes.includes(code)) p.productCodes.push(code);
}

const b168 = req("burst-b-168-layer");
upsert({
  id: "burst-b-180-layer",
  generation: "burst",
  partType: "layer",
  nameEn: "Dynamite Belial",
  nameJp: "ダイナマイトベリアル",
  nameZh: b168.nameZh,
  productCodes: ["B-180", "Dynamite Belial"],
  attrs: { type: "Attack", ...(b168.attrs || {}) },
});

const b34 = req("burst-b-34-layer");
b34.productCodes = ["B-104", "Winning Valkyrie"];
addCode("burst-layer-victory-valkyrie", "B-34");

b168.nameEn = "Rage Longinus";
b168.nameJp = "レイジロンギヌス";
b168.productCodes = ["B-168", "Rage Longinus"];

const b97 = req("burst-b-97-layer");
b97.productCodes = ["B-148", "Heaven Pegasus"];

const b127 = req("burst-b-127-layer");
b127.productCodes = ["B-128", "Cho-Z Spriggan"];

addCode("burst-layer-nightmare-longinus", "B-97");
addCode("burst-layer-bloody-longinus", "B-110");
addCode("burst-layer-spriggan-requiem", "B-100");
addCode("burst-layer-cho-z-valkyrie", "B-127");
addCode("burst-layer-legend-spriggan", "B-86");
addCode("burst-layer-twin-nemesis", "B-102");
addCode("burst-layer-dead-phoenix", "B-131");
addCode("burst-layer-valkyrie", "B-01");

save("packages/catalog/data/parts.json", parts);
console.log("parts.json ok", {
  b34: b34.productCodes,
  b168: b168.productCodes,
  b180: byId.get("burst-b-180-layer").productCodes,
  victory: req("burst-layer-victory-valkyrie").productCodes,
});
