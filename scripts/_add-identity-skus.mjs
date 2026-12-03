import { readFileSync, writeFileSync } from "node:fs";
const path = "packages/catalog/scripts/generate-products-burst.mjs";
let text = readFileSync(path, "utf8");

const extraStarters = `  {
    code: "B-100",
    nameEn: "Spriggan Requiem",
    nameJp: "スプリガンレクイエム",
    combo: "0 Zeta",
    partIds: ["burst-layer-spriggan-requiem", "burst-0-disc", "burst-driver-zeta"],
  },
  {
    code: "B-128",
    nameEn: "Cho-Z Spriggan",
    nameJp: "超Zスプリガン",
    combo: "0 Atomic",
    partIds: ["burst-b-127-layer", "burst-0-disc", "burst-driver-atomic"],
  },
  {
    code: "B-131",
    nameEn: "Dead Phoenix",
    nameJp: "デッドフェニックス",
    combo: "0 Friction",
    partIds: ["burst-layer-dead-phoenix", "burst-0-disc", "burst-driver-friction"],
  },
  {
    code: "B-148",
    nameEn: "Heaven Pegasus",
    nameJp: "ヘブンペガサス",
    combo: "10 Atomic",
    partIds: ["burst-b-97-layer", "burst-disc-10", "burst-driver-atomic"],
  },
  {
    code: "B-180",
    nameEn: "Dynamite Belial",
    nameJp: "ダイナマイトベリアル",
    combo: "Over Power",
    partIds: ["burst-b-180-layer", "burst-disc-over", "burst-driver-power"],
  },
];`;

if (!text.includes('code: "B-100"')) {
  text = text.replace(
    `    partIds: ["burst-layer-cho-z-valkyrie", "burst-disc-zenith", "burst-driver-evolution"],
  },
];`,
    `    partIds: ["burst-layer-cho-z-valkyrie", "burst-disc-zenith", "burst-driver-evolution"],
  },
` + extraStarters
  );
}

if (!text.includes("burst-disc-zenith")) {
  throw new Error("expected zenith disc after prior patch");
}

writeFileSync(path, text);
console.log("added extra identity SKUs");
