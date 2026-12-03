import { PublicKey } from "@solana/web3.js";

/** MagicBlock shared gacha program. Identity from PR #34 (not `main`). */
export const NFT_GACHA_PROGRAM_ID = new PublicKey(
  "GACHAwq4s6Htz8WnCNQGZJT5CrdscojDyiNwY725A6Nk"
);

export const MAX_PRICE_UPDATES_PER_TX = 17;

export const DEFAULT_MAINNET_RPC = "https://rpc.magicblock.app/mainnet-jungle";
export const DEFAULT_DEVNET_RPC = "https://rpc.magicblock.app/devnet";
