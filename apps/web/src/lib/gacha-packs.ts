export type GachaPackId = "oracle" | "shinobi";

export type GachaPack = {
  id: GachaPackId;
  name: string;
  listingId: string;
};

export type GachaPrize = {
  productId: string;
  listingId: string;
};

export const GACHA_PACKS: readonly GachaPack[] = [
  { id: "oracle", name: "Oracle Pack", listingId: "bx-229" },
  { id: "shinobi", name: "Shinobi Pack", listingId: "bx-225" },
] as const;

export const GACHA_PRIZES: readonly GachaPrize[] = [
  { productId: "prod-x-ux-05-complete-loose", listingId: "bx-225" },
  { productId: "prod-x-ux-01-complete-loose", listingId: "bx-229" },
  { productId: "prod-x-ux-11-complete-loose", listingId: "bx-217" },
  { productId: "prod-x-ux-06-complete-loose", listingId: "bx-249" },
  { productId: "prod-x-ux-09-complete-loose", listingId: "bx-254" },
  { productId: "prod-x-bx-31-complete-loose", listingId: "bx-226" },
  { productId: "prod-x-bx-34-complete-loose", listingId: "bx-004" },
  { productId: "prod-x-cx-02-complete-loose", listingId: "bx-009" },
  { productId: "prod-x-cx-03-complete-loose", listingId: "bx-010" },
  { productId: "prod-x-bx-15-complete-loose", listingId: "bx-210" },
  { productId: "prod-x-bx-05-complete-loose", listingId: "bx-205" },
  { productId: "prod-x-bx-13-complete-loose", listingId: "bx-022" },
] as const;

export function packById(id: string): GachaPack | undefined {
  return GACHA_PACKS.find((pack) => pack.id === id);
}

export function drawPrize(): GachaPrize {
  const index = Math.floor(Math.random() * GACHA_PRIZES.length);
  return GACHA_PRIZES[index]!;
}

export type GachaRipResponse = {
  packId: GachaPackId;
  prize: GachaPrize;
  rollId: string;
  rolledAt: string;
};
