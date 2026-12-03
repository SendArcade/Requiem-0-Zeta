import { readFileSync, writeFileSync } from "node:fs";

const path = "packages/catalog/scripts/generate-products-burst.mjs";
let text = readFileSync(path, "utf8");

const oldStarterFn = `function starterSkus(code, nameEn, nameJp, partIds, attrs = {}) {
  for (const skuType of ["starter", "complete_loose", "complete_sealed"]) {
`;

const newStarterFn = `function packSkus(code, nameEn, nameJp, partIds, attrs = {}, skuTypes = ["starter", "complete_loose", "complete_sealed"]) {
  for (const skuType of skuTypes) {
`;

if (!text.includes(oldStarterFn)) throw new Error("starterSkus fn not found");
text = text.replace(oldStarterFn, newStarterFn);

text = text.replace(
  `for (const s of STARTERS) {
  starterSkus(s.code, s.nameEn, s.nameJp, s.partIds, { combo: s.combo });
}
`,
  `function starterSkus(code, nameEn, nameJp, partIds, attrs = {}) {
  packSkus(code, nameEn, nameJp, partIds, attrs, ["starter", "complete_loose", "complete_sealed"]);
}

function boosterSkus(code, nameEn, nameJp, partIds, attrs = {}) {
  packSkus(code, nameEn, nameJp, partIds, attrs, ["complete_loose", "complete_sealed"]);
}

for (const s of STARTERS) {
  starterSkus(s.code, s.nameEn, s.nameJp, s.partIds, { combo: s.combo });
}

for (const s of BOOSTERS) {
  boosterSkus(s.code, s.nameEn, s.nameJp, s.partIds, { combo: s.combo, pack: "booster" });
}
`
);

const oldB01 = `  {
    code: "B-01",
    nameEn: "Valkyrie",
    nameJp: null,
    combo: "Boost Variable",
    partIds: ["burst-layer-valkyrie", "burst-disc-boost", "burst-driver-variable"],
  },`;

const newB01 = `  {
    code: "B-01",
    nameEn: "Valkyrie Wing Accel DX",
    nameJp: "ヴァルキリー",
    combo: "Wing Accel",
    partIds: ["burst-layer-valkyrie", "burst-disc-wing", "burst-driver-accel"],
  },`;

if (!text.includes(oldB01)) throw new Error("B-01 not found");
text = text.replace(oldB01, newB01);

const oldMajors = `  {
    code: "B-34",
    nameEn: "Winning Valkyrie",
    nameJp: "ウィニングヴァルキリー",
    combo: "12 Variable",
    partIds: ["burst-b-34-layer", "burst-disc-12", "burst-driver-variable"],
  },
  {
    code: "B-86",
    nameEn: "Cho-Z Achilles",
    nameJp: null,
    combo: "0 Zeta",
    partIds: ["burst-layer-cho-z-achilles", "burst-0-disc", "burst-driver-zeta"],
  },
  {
    code: "B-97",
    nameEn: "Heaven Pegasus",
    nameJp: "ヘブンペガサス",
    combo: "10 Atomic",
    partIds: ["burst-b-97-layer", "burst-disc-10", "burst-driver-atomic"],
  },
  {
    code: "B-102",
    nameEn: "Dead Phoenix",
    nameJp: null,
    combo: "0 Friction",
    partIds: ["burst-layer-dead-phoenix", "burst-0-disc", "burst-driver-friction"],
  },
  {
    code: "B-110",
    nameEn: "Spriggan Requiem",
    nameJp: null,
    combo: "0 Evolution",
    partIds: [
      "burst-layer-spriggan-requiem",
      "burst-0-disc",
      "burst-driver-evolution",
    ],
  },
  {
    code: "B-115",
    nameEn: "Geist Fafnir",
    nameJp: null,
    combo: "1 Eternal",
    partIds: ["burst-layer-geist-fafnir", "burst-disc-1", "burst-driver-eternal"],
  },
  {
    code: "B-127",
    nameEn: "Cho-Z Spriggan",
    nameJp: "超Zスプリガン",
    combo: "13 Accel",
    partIds: ["burst-b-127-layer", "burst-disc-13", "burst-driver-accel"],
  },
  {
    code: "B-168",
    nameEn: "Dynamite Belial",
    nameJp: "ダイナマイトベリアル",
    combo: "Over Power",
    partIds: ["burst-b-168-layer", "burst-disc-over", "burst-driver-power"],
  },
];`;

const newMajors = `  // Mint B-104 Winning first so renaming B-34 to Victory does not drop Winning.
  {
    code: "B-104",
    nameEn: "Winning Valkyrie",
    nameJp: "ウィニングヴァルキリー",
    combo: "12 Variable",
    partIds: ["burst-b-34-layer", "burst-disc-12", "burst-driver-variable"],
  },
  {
    code: "B-34",
    nameEn: "Victory Valkyrie",
    nameJp: "ビクトリーヴァルキリー",
    combo: "Boost Variable",
    partIds: ["burst-layer-victory-valkyrie", "burst-disc-boost", "burst-driver-variable"],
  },
  {
    code: "B-86",
    nameEn: "Legend Spriggan",
    nameJp: "レジェンドスプリガン",
    combo: "7 Merge",
    partIds: ["burst-layer-legend-spriggan", "burst-disc-7", "burst-driver-merge"],
  },
  {
    code: "B-97",
    nameEn: "Nightmare Longinus",
    nameJp: "ナイトメアロンギヌス",
    combo: "Destroy",
    partIds: ["burst-layer-nightmare-longinus", "burst-disc-heavy", "burst-driver-destroy"],
  },
  {
    code: "B-110",
    nameEn: "Bloody Longinus",
    nameJp: "ブラッディロンギヌス",
    combo: "13 Jolt",
    partIds: ["burst-layer-bloody-longinus", "burst-disc-13", "burst-driver-jolt"],
  },
  {
    code: "B-115",
    nameEn: "Geist Fafnir",
    nameJp: null,
    combo: "1 Eternal",
    partIds: ["burst-layer-geist-fafnir", "burst-disc-1", "burst-driver-eternal"],
  },
  {
    code: "B-127",
    nameEn: "Cho-Z Valkyrie",
    nameJp: "超Zヴァルキリー",
    combo: "Z Evolution",
    partIds: ["burst-layer-cho-z-valkyrie", "burst-disc-z", "burst-driver-evolution"],
  },
];

/** Boosters: complete_loose + complete_sealed only (no starter). */
const BOOSTERS = [
  {
    code: "B-102",
    nameEn: "Twin Nemesis",
    nameJp: "ツインネメシス",
    combo: "3 Unite",
    partIds: ["burst-layer-twin-nemesis", "burst-disc-3", "burst-driver-unite"],
  },
  {
    code: "B-168",
    nameEn: "Rage Longinus",
    nameJp: "レイジロンギヌス",
    combo: "Giga Revolve",
    partIds: ["burst-layer-rage-longinus", "burst-disc-giga", "burst-driver-revolve"],
  },
];`;

if (!text.includes(oldMajors)) throw new Error("majors block not found");
text = text.replace(oldMajors, newMajors);

writeFileSync(path, text);
console.log("patched", path);
