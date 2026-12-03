import { readFileSync, writeFileSync } from "node:fs";

const path = "packages/catalog/scripts/build-products.ts";
let text = readFileSync(path, "utf8");

const old = `  const burstRecipes: Array<{
    code: string;
    layerId: string;
    discId?: string;
    driverId?: string;
    nameEn: string;
    nameJp: string | null;
  }> = [
    {
      code: "B-34",
      layerId: "burst-b-34-layer",
      discId: "burst-disc-12",
      driverId: "burst-driver-variable",
      nameEn: "Winning Valkyrie",
      nameJp: "ウィニングヴァルキリー",
    },
    {
      code: "B-97",
      layerId: "burst-b-97-layer",
      nameEn: "Heaven Pegasus",
      nameJp: "ヘブンペガサス",
    },
    {
      code: "B-127",
      layerId: "burst-b-127-layer",
      nameEn: "Cho-Z Spriggan",
      nameJp: "超Zスプリガン",
    },
    {
      code: "B-168",
      layerId: "burst-b-168-layer",
      discId: "burst-disc-over",
      driverId: "burst-driver-power",
      nameEn: "Dynamite Belial",
      nameJp: "ダイナマイトベリアル",
    },
  ];

  for (const r of burstRecipes) {
    const partIds = [r.layerId, r.discId, r.driverId].filter(Boolean) as string[];
    for (const skuType of ["starter", "complete_loose", "complete_sealed"] as SkuType[]) {
`;

const neu = `  const burstRecipes: Array<{
    code: string;
    layerId: string;
    discId?: string;
    driverId?: string;
    nameEn: string;
    nameJp: string | null;
    skuTypes?: SkuType[];
  }> = [
    {
      code: "B-01",
      layerId: "burst-layer-valkyrie",
      discId: "burst-disc-wing",
      driverId: "burst-driver-accel",
      nameEn: "Valkyrie Wing Accel DX",
      nameJp: "ヴァルキリー",
    },
    {
      code: "B-104",
      layerId: "burst-b-34-layer",
      discId: "burst-disc-12",
      driverId: "burst-driver-variable",
      nameEn: "Winning Valkyrie",
      nameJp: "ウィニングヴァルキリー",
    },
    {
      code: "B-34",
      layerId: "burst-layer-victory-valkyrie",
      discId: "burst-disc-boost",
      driverId: "burst-driver-variable",
      nameEn: "Victory Valkyrie",
      nameJp: "ビクトリーヴァルキリー",
    },
    {
      code: "B-86",
      layerId: "burst-layer-legend-spriggan",
      discId: "burst-disc-7",
      driverId: "burst-driver-merge",
      nameEn: "Legend Spriggan",
      nameJp: "レジェンドスプリガン",
    },
    {
      code: "B-97",
      layerId: "burst-layer-nightmare-longinus",
      discId: "burst-disc-heavy",
      driverId: "burst-driver-destroy",
      nameEn: "Nightmare Longinus",
      nameJp: "ナイトメアロンギヌス",
    },
    {
      code: "B-102",
      layerId: "burst-layer-twin-nemesis",
      discId: "burst-disc-3",
      driverId: "burst-driver-unite",
      nameEn: "Twin Nemesis",
      nameJp: "ツインネメシス",
      skuTypes: ["complete_loose", "complete_sealed"],
    },
    {
      code: "B-110",
      layerId: "burst-layer-bloody-longinus",
      discId: "burst-disc-13",
      driverId: "burst-driver-jolt",
      nameEn: "Bloody Longinus",
      nameJp: "ブラッディロンギヌス",
    },
    {
      code: "B-127",
      layerId: "burst-layer-cho-z-valkyrie",
      discId: "burst-disc-z",
      driverId: "burst-driver-evolution",
      nameEn: "Cho-Z Valkyrie",
      nameJp: "超Zヴァルキリー",
    },
    {
      code: "B-168",
      layerId: "burst-layer-rage-longinus",
      discId: "burst-disc-giga",
      driverId: "burst-driver-revolve",
      nameEn: "Rage Longinus",
      nameJp: "レイジロンギヌス",
      skuTypes: ["complete_loose", "complete_sealed"],
    },
  ];

  for (const r of burstRecipes) {
    const partIds = [r.layerId, r.discId, r.driverId].filter(Boolean) as string[];
    const skuTypes = r.skuTypes ?? (["starter", "complete_loose", "complete_sealed"] as SkuType[]);
    for (const skuType of skuTypes) {
`;

if (!text.includes(old)) throw new Error("burstRecipes block not found");
text = text.replace(old, neu);
writeFileSync(path, text);
console.log("patched", path);
