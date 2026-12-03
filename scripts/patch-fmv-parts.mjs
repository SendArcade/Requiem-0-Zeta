import { readFileSync, writeFileSync } from "node:fs";

function upsertPart(parts, part) {
  const i = parts.findIndex((p) => p.id === part.id);
  if (i >= 0) {
    const existing = parts[i];
    parts[i] = {
      ...existing,
      ...part,
      productCodes: [...new Set([...(part.productCodes ?? []), ...(existing.productCodes ?? [])])],
      attrs: { ...(existing.attrs ?? {}), ...(part.attrs ?? {}) },
      nameJp: part.nameJp ?? existing.nameJp,
      nameZh: part.nameZh ?? existing.nameZh,
    };
    // If caller wants to replace productCodes entirely, use replaceCodes
    if (part.replaceCodes) {
      parts[i].productCodes = part.productCodes;
      delete parts[i].replaceCodes;
    }
    return "updated " + part.id;
  }
  const copy = { ...part };
  delete copy.replaceCodes;
  parts.push(copy);
  return "inserted " + part.id;
}

const zDisc = {
  id: "burst-disc-z",
  generation: "burst",
  partType: "forge_disc",
  nameEn: "Z Forge Disc",
  nameJp: "Zディスク",
  nameZh: null,
  productCodes: ["Z"],
  attrs: { source: "curated" },
};

const rage = {
  id: "burst-layer-rage-longinus",
  generation: "burst",
  partType: "layer",
  nameEn: "Rage Longinus",
  nameJp: "レイジロンギヌス",
  nameZh: null,
  productCodes: ["B-168"],
  attrs: { type: "Attack", source: "curated" },
};

const victory = {
  id: "burst-layer-victory-valkyrie",
  generation: "burst",
  partType: "layer",
  nameEn: "Victory Valkyrie",
  nameJp: "ビクトリーヴァルキリー",
  nameZh: null,
  productCodes: ["B-34", "Victory Valkyrie"],
  attrs: { type: "Attack" },
};

// parts.json
{
  const path = "packages/catalog/data/parts.json";
  const parts = JSON.parse(readFileSync(path, "utf8"));
  const logs = [];

  const b34 = parts.find((p) => p.id === "burst-b-34-layer");
  if (!b34) throw new Error("burst-b-34-layer missing");
  b34.productCodes = ["B-104", "Winning Valkyrie"];
  logs.push("retargeted burst-b-34-layer codes to B-104");

  logs.push(upsertPart(parts, victory));
  logs.push(upsertPart(parts, zDisc));
  logs.push(upsertPart(parts, rage));

  const nightmare = parts.find((p) => p.id === "burst-layer-nightmare-longinus");
  if (nightmare && !nightmare.productCodes.includes("B-97")) {
    nightmare.productCodes = [...nightmare.productCodes, "B-97"];
    logs.push("added B-97 to nightmare longinus");
  }
  const bloody = parts.find((p) => p.id === "burst-layer-bloody-longinus");
  if (bloody && !bloody.productCodes.includes("B-110")) {
    bloody.productCodes = [...bloody.productCodes, "B-110"];
    logs.push("added B-110 to bloody longinus");
  }
  const chozValk = parts.find((p) => p.id === "burst-layer-cho-z-valkyrie");
  if (chozValk && !chozValk.productCodes.includes("B-127")) {
    chozValk.productCodes = [...chozValk.productCodes, "B-127"];
    logs.push("added B-127 to cho-z valkyrie");
  }
  const legend = parts.find((p) => p.id === "burst-layer-legend-spriggan");
  if (legend && !legend.productCodes.includes("B-86")) {
    legend.productCodes = [...legend.productCodes, "B-86"];
    logs.push("added B-86 to legend spriggan");
  }
  const twin = parts.find((p) => p.id === "burst-layer-twin-nemesis");
  if (twin && !twin.productCodes.includes("B-102")) {
    twin.productCodes = [...twin.productCodes, "B-102"];
    logs.push("added B-102 to twin nemesis");
  }

  writeFileSync(path, JSON.stringify(parts, null, 2) + "\n");
  console.log("parts.json", logs.join("; "));
}

// curated-parts.json
{
  const path = "packages/catalog/data/seeds/curated-parts.json";
  const parts = JSON.parse(readFileSync(path, "utf8"));
  const logs = [];

  const b34 = parts.find((p) => p.id === "burst-b-34-layer");
  if (!b34) throw new Error("curated burst-b-34-layer missing");
  b34.productCodes = ["B-104"];
  logs.push("curated B-34 layer codes -> B-104 (Winning stays on this row)");

  for (const part of [victory, zDisc, rage]) {
    logs.push("curated " + upsertPart(parts, part));
  }
  writeFileSync(path, JSON.stringify(parts, null, 2) + "\n");
  console.log("curated-parts.json", logs.join("; "));
}

// curated-aliases.json
{
  const path = "packages/catalog/data/seeds/curated-aliases.json";
  const aliases = JSON.parse(readFileSync(path, "utf8"));
  for (const a of aliases) {
    if (a.partId === "burst-b-34-layer" && String(a.text).includes("B-34")) {
      a.text = a.text.replace("B-34", "B-104");
    }
  }
  const extra = [
    { partId: "burst-layer-victory-valkyrie", locale: "en", text: "Victory Valkyrie B-34", source: "catalog" },
    { partId: "burst-layer-victory-valkyrie", locale: "ja", text: "ビクトリーヴァルキリー B-34", source: "catalog" },
    { partId: "burst-b-34-layer", locale: "en", text: "Winning Valkyrie B-104", source: "catalog" },
    { partId: "burst-b-34-layer", locale: "ja", text: "ウィニングヴァルキリー B-104", source: "catalog" },
  ];
  const seen = new Set(aliases.map((a) => a.partId + ":" + a.text));
  for (const a of extra) {
    const k = a.partId + ":" + a.text;
    if (!seen.has(k)) aliases.push(a);
  }
  writeFileSync(path, JSON.stringify(aliases, null, 2) + "\n");
  console.log("curated-aliases.json updated");
}

// aliases.json (generated; keep in sync without catalog:build)
{
  const path = "packages/catalog/data/aliases.json";
  const aliases = JSON.parse(readFileSync(path, "utf8"));
  for (const a of aliases) {
    if (a.partId === "burst-b-34-layer" && String(a.text).includes("B-34")) {
      a.text = a.text.replace("B-34", "B-104");
    }
  }
  const extra = [
    { partId: "burst-layer-victory-valkyrie", locale: "en", text: "Victory Valkyrie B-34", source: "catalog" },
    { partId: "burst-layer-victory-valkyrie", locale: "ja", text: "ビクトリーヴァルキリー B-34", source: "catalog" },
    { partId: "burst-b-34-layer", locale: "en", text: "Winning Valkyrie B-104", source: "catalog" },
    { partId: "burst-b-34-layer", locale: "ja", text: "ウィニングヴァルキリー B-104", source: "catalog" },
    { partId: "burst-disc-z", locale: "en", text: "Z", source: "code" },
    { partId: "burst-layer-rage-longinus", locale: "en", text: "B-168", source: "code" },
    { partId: "burst-layer-rage-longinus", locale: "en", text: "Rage Longinus", source: "catalog" },
    { partId: "burst-layer-rage-longinus", locale: "ja", text: "レイジロンギヌス", source: "catalog" },
  ];
  const seen = new Set(aliases.map((a) => a.partId + ":" + a.text));
  for (const a of extra) {
    const k = a.partId + ":" + a.text;
    if (!seen.has(k)) aliases.push(a);
  }
  writeFileSync(path, JSON.stringify(aliases, null, 2) + "\n");
  console.log("aliases.json updated");
}
