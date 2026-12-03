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
  ];`;
const neu = `  const burstRecipes: Array<{
    code: string;
    layerId: string;
    discId?: string;
    driverId?: string;
    nameEn: string;
    nameJp: string | null;
  }> = [
    {
      code: "B-104",
      layerId: "burst-b-34-layer",
      discId: "burst-disc-12",
      driverId: "burst-driver-volcanic",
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
      code: "B-97",
      layerId: "burst-layer-nightmare-longinus",
      discId: "burst-disc-heavy",
      driverId: "burst-driver-destroy",
      nameEn: "Nightmare Longinus",
      nameJp: "ナイトメアロンギヌス",
    },
    {
      code: "B-127",
      layerId: "burst-layer-cho-z-valkyrie",
      discId: "burst-disc-zenith",
      driverId: "burst-driver-evolution",
      nameEn: "Cho-Z Valkyrie",
      nameJp: "超Zヴァルキリー",
    },
    {
      code: "B-168",
      layerId: "burst-b-168-layer",
      discId: "burst-disc-giga",
      driverId: "burst-driver-revolve",
      nameEn: "Rage Longinus",
      nameJp: "レイジロンギヌス",
    },
  ];`;
if (!text.includes(old)) throw new Error("burstRecipes block not found");
text = text.replace(old, neu);
writeFileSync(path, text);
console.log("build-products.ts patched");
