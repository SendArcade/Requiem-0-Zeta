import { loadRipBeysFeed } from "@/lib/x-feed";


export const dynamic = "force-dynamic";

const HANDLE = (process.env.X_HANDLE || "ripbeysio").replace(/^@/, "");
const PROFILE = `https://x.com/${HANDLE}`;

export async function GET() {
  try {
    const payload = await loadRipBeysFeed();
    return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json(
      { handle: HANDLE, profileUrl: PROFILE, source: "error", fetchedAt: new Date().toISOString(), posts: [] },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
