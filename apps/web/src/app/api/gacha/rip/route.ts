import { ApiInputError } from "@/lib/api-input";
import { withApiErrors } from "@/lib/api-input";
import { drawPrize, packById, type GachaRipResponse } from "@/lib/gacha-packs";

export const dynamic = "force-dynamic";

export const POST = withApiErrors(async (req: Request) => {
  const body = (await req.json().catch(() => null)) as { packId?: unknown } | null;
  if (!body || typeof body !== "object" || typeof body.packId !== "string") {
    throw new ApiInputError("packId is required", 400);
  }
  const pack = packById(body.packId);
  if (!pack) throw new ApiInputError("Unknown pack", 404);

  const payload: GachaRipResponse = {
    packId: pack.id,
    prize: drawPrize(),
    rollId: crypto.randomUUID(),
    rolledAt: new Date().toISOString(),
  };
  return Response.json(payload);
});
