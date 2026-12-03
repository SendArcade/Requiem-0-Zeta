import { readFileSync, writeFileSync } from "node:fs";

function load(rel) {
  return JSON.parse(readFileSync(rel, "utf8"));
}
function save(rel, data) {
  writeFileSync(rel, JSON.stringify(data, null, 2) + "\n");
}

function patchAliases(aliases) {
  const out = [];
  const seen = new Set();
  const push = (a) => {
    const key = `${a.partId}:${a.locale}:${a.text}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(a);
  };
  for (const a of aliases) {
    if (a.partId === "burst-b-34-layer") {
      // No Winning alias tied to B-34. Keep Winning text on this part (now B-104).
      const text = a.text.replaceAll("B-34", "B-104");
      if (/Victory|ビクトリー/.test(text)) continue;
      push({ ...a, text });
      continue;
    }
    if (a.partId === "burst-b-97-layer") {
      push({ ...a, text: a.text.replaceAll("B-97", "B-148") });
      continue;
    }
    if (a.partId === "burst-b-127-layer") {
      push({ ...a, text: a.text.replaceAll("B-127", "B-128") });
      continue;
    }
    if (a.partId === "burst-b-168-layer") {
      if (/Dynamite|ダイナマイト/.test(a.text)) {
        push({
          ...a,
          partId: "burst-b-180-layer",
          text: a.text.replaceAll("B-168", "B-180"),
        });
        continue;
      }
      push(a);
      continue;
    }
    push(a);
  }
  const extras = [
    { partId: "burst-layer-victory-valkyrie", locale: "en", text: "Victory Valkyrie B-34", source: "catalog" },
    { partId: "burst-b-34-layer", locale: "en", text: "Winning Valkyrie B-104", source: "catalog" },
    { partId: "burst-b-168-layer", locale: "en", text: "Rage Longinus", source: "catalog" },
    { partId: "burst-b-168-layer", locale: "en", text: "Rage Longinus B-168", source: "catalog" },
    { partId: "burst-b-168-layer", locale: "ja", text: "レイジロンギヌス", source: "catalog" },
    { partId: "burst-b-180-layer", locale: "en", text: "Dynamite Belial B-180", source: "catalog" },
    { partId: "burst-layer-nightmare-longinus", locale: "en", text: "Nightmare Longinus B-97", source: "catalog" },
    { partId: "burst-layer-bloody-longinus", locale: "en", text: "Bloody Longinus B-110", source: "catalog" },
    { partId: "burst-layer-spriggan-requiem", locale: "en", text: "Spriggan Requiem B-100", source: "catalog" },
    { partId: "burst-layer-cho-z-valkyrie", locale: "en", text: "Cho-Z Valkyrie B-127", source: "catalog" },
    { partId: "burst-layer-legend-spriggan", locale: "en", text: "Legend Spriggan B-86", source: "catalog" },
    { partId: "burst-layer-twin-nemesis", locale: "en", text: "Twin Nemesis B-102", source: "catalog" },
  ];
  for (const a of extras) push(a);
  return out;
}

save("packages/catalog/data/aliases.json", patchAliases(load("packages/catalog/data/aliases.json")));
save("packages/catalog/data/seeds/curated-aliases.json", patchAliases(load("packages/catalog/data/seeds/curated-aliases.json")));
console.log("aliases patched");

const curated = load("packages/catalog/data/seeds/curated-parts.json");
function upsert(part) {
  const i = curated.findIndex((p) => p.id === part.id);
  if (i >= 0) curated[i] = { ...curated[i], ...part, attrs: { ...curated[i].attrs, ...part.attrs } };
  else curated.push(part);
}
upsert({
  id: "burst-b-34-layer",
  generation: "burst",
  partType: "layer",
  nameEn: "Winning Valkyrie",
  nameJp: "ウィニングヴァルキリー",
  nameZh: "勝利女武神",
  productCodes: ["B-104"],
  attrs: { type: "Attack" },
});
upsert({
  id: "burst-b-97-layer",
  generation: "burst",
  partType: "layer",
  nameEn: "Heaven Pegasus",
  nameJp: "ヘブンペガサス",
  nameZh: "天馬",
  productCodes: ["B-148"],
  attrs: { type: "Stamina" },
});
upsert({
  id: "burst-b-127-layer",
  generation: "burst",
  partType: "layer",
  nameEn: "Cho-Z Spriggan",
  nameJp: "超Zスプリガン",
  nameZh: "超Z 邪惡啟示",
  productCodes: ["B-128"],
  attrs: { type: "Balance" },
});
upsert({
  id: "burst-b-168-layer",
  generation: "burst",
  partType: "layer",
  nameEn: "Rage Longinus",
  nameJp: "レイジロンギヌス",
  nameZh: "憤怒長槍",
  productCodes: ["B-168"],
  attrs: { type: "Attack" },
});
upsert({
  id: "burst-b-180-layer",
  generation: "burst",
  partType: "layer",
  nameEn: "Dynamite Belial",
  nameJp: "ダイナマイトベリアル",
  nameZh: "動感邪惡啟示",
  productCodes: ["B-180"],
  attrs: { type: "Attack" },
});
save("packages/catalog/data/seeds/curated-parts.json", curated);
console.log("curated-parts patched");
