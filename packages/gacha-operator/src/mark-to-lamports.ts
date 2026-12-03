import { convertCurrency } from "@beyoracle/shared";

const COINGECKO_SOL_USD =
  "https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd";

/** JPY oracle mark → SOL lamports for on-chain reference_price. */
export function jpyMarkToLamports(jpyValue: number, solUsd: number): bigint {
  if (jpyValue <= 0 || solUsd <= 0) return 0n;
  const usd = convertCurrency(jpyValue, "JPY", "USD");
  const sol = usd / solUsd;
  if (!Number.isFinite(sol) || sol <= 0) return 0n;
  return BigInt(Math.round(sol * 1_000_000_000));
}

export async function fetchSolUsdPrice(): Promise<number> {
  const res = await fetch(COINGECKO_SOL_USD, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`CoinGecko SOL/USD failed: HTTP ${res.status}`);
  }
  const json = (await res.json()) as { solana?: { usd?: number } };
  const usd = json.solana?.usd;
  if (!usd || usd <= 0) {
    throw new Error("CoinGecko returned invalid SOL/USD price.");
  }
  return usd;
}

export async function resolveSolUsdPrice(
  override: number | null
): Promise<number> {
  if (override != null && override > 0) return override;
  return fetchSolUsdPrice();
}

export function lamportsToSolString(lamports: bigint): string {
  return (Number(lamports) / 1_000_000_000).toFixed(9).replace(/\.?0+$/, "");
}

export function deltaBps(current: bigint, next: bigint): number {
  if (current === 0n) return next === 0n ? 0 : 10_000;
  const cur = Number(current);
  const nxt = Number(next);
  return Math.round((Math.abs(nxt - cur) / cur) * 10_000);
}
