import { describe, expect, it } from "vitest";
import { deltaBps, jpyMarkToLamports } from "./mark-to-lamports.js";

describe("mark-to-lamports", () => {
  it("converts JPY mark to lamports via SOL/USD", () => {
    // 3000 JPY @ ~149 JPY/USD and 150 USD/SOL → ~0.0134 SOL
    const lamports = jpyMarkToLamports(3000, 150);
    expect(lamports).toBeGreaterThan(0n);
    expect(Number(lamports)).toBeGreaterThan(10_000_000);
  });

  it("computes delta bps", () => {
    expect(deltaBps(1_000_000_000n, 1_050_000_000n)).toBe(500);
    expect(deltaBps(0n, 1n)).toBe(10_000);
  });
});
