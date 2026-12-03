import { readFileSync } from "node:fs";
import { PublicKey } from "@solana/web3.js";

export interface NftProductMapEntry {
  mint: string;
  productId: string;
  note?: string;
}

export interface NftProductMap {
  entries: NftProductMapEntry[];
}

export function loadNftProductMap(path: string): NftProductMap {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(
      `Could not read NFT product map at ${path}: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as NftProductMap).entries)) {
    throw new Error(`NFT product map at ${path} must contain an "entries" array.`);
  }
  const entries = (raw as NftProductMap).entries;
  const seenMints = new Set<string>();
  for (const entry of entries) {
    if (!entry.mint?.trim() || !entry.productId?.trim()) {
      throw new Error("Each map entry needs mint and productId.");
    }
    try {
      new PublicKey(entry.mint.trim());
    } catch {
      throw new Error(`Invalid mint in product map: ${entry.mint}`);
    }
    const mint = entry.mint.trim();
    if (seenMints.has(mint)) {
      throw new Error(`Duplicate mint in product map: ${mint}`);
    }
    seenMints.add(mint);
  }
  return { entries };
}

export function mapByMint(entries: NftProductMapEntry[]): Map<string, string> {
  return new Map(entries.map((e) => [e.mint.trim(), e.productId.trim()]));
}
