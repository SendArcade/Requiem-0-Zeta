# Gacha mainnet setup — step by step

Operate a **Beyoracle gacha tenant** on MagicBlock’s shared mainnet program. Beyoracle computes marks; **you** apply `update_prize_price` from a connected wallet.

Program: `GACHAwq4s6Htz8WnCNQGZJT5CrdscojDyiNwY725A6Nk`  
Source identity: [magic-gatcha PR #34](https://github.com/magicblock-labs/magic-gatcha/pull/34) (`chore/rotate-program-id-gacha`).

## Keys stay in the wallet — not on your Mac disk or Railway

Do **not** create `solana-keygen` JSON files for mainnet, and do **not** put a Solana secret in Railway variables, `.env`, or git.

| Role | Where the secret lives | What servers get |
|------|------------------------|------------------|
| **Tenant admin** | Phantom / Backpack / **Ledger** | Public key or config PDA only |
| **Users** | Their wallets / optional Privy embed | Nothing |
| **Oracle** | Railway Postgres (marks) | `DATABASE_URL` — not a Solana key |

Admin already signs `initialize_config`, deposits, and `update_prize_price` in `/inventory`. Picco’s operator model still works later if you want a **Turnkey / Squads / Ledger-policy** signer — those keep keys in HSM or hardware, not a JSON file on a laptop.

Railway worker `GACHA_SYNC_PRICES=1` is **read-only**: it prints which prizes should move. You apply them in the UI.

---

## Step 1 — Use an existing wallet (Ledger preferred)

1. Create or pick a dedicated **admin** account in Phantom/Backpack, or a Ledger account.
2. Copy its **public key** (never the seed).
3. Fund it with mainnet SOL for rent + NFT deposits (not sitting in a CLI keypair file).

No second “operator keypair file” is required. Admin can reprice prizes on-chain. Optional: later **Add operator** with a Turnkey/Squads pubkey if you want a non-admin signer.

---

## Step 2 — Frontend env (tenant bootstrap)

Copy `magic-gatcha/env.mainnet.example` → `magic-gatcha/.env.local` for local dev, or use Railway — see [GACHA_RAILWAY.md](./GACHA_RAILWAY.md).

```bash
# Public key only — next.config derives the tenant PDA. Secret never touches the server.
NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY=<your_admin_wallet_pubkey>
NEXT_PUBLIC_GACHA_NONCE=0
NEXT_PUBLIC_SOL_RPC_ENDPOINT=https://rpc.magicblock.app/mainnet-jungle
SOL_COLLECTIONS_RPC_ENDPOINT=https://mainnet.helius-rpc.com/?api-key=YOUR_KEY
NFT_CACHE_API_URL=https://das.magicblock.app
NFT_CACHE_CLUSTER=mainnet
```

Do **not** set `NEXT_PUBLIC_GACHA_OPERATOR_PATH` on Railway or in production — that path is for reading a 64-byte keypair file (unsafe).

```bash
pnpm gatcha:dev
```

---

## Step 3 — Initialize tenant (admin wallet)

1. Open http://localhost:3000/inventory  
2. Connect **admin** wallet  
3. **Initialize** — set pack name (e.g. `Beyoracle Pack`), price, odds  
4. **Init + grow** all 4 buckets  
5. **Deposit** mainnet Beyblade NFTs  

Copy the **config PDA** from the inventory sidebar.

---

## Step 4 — (Optional) Grant a pricing operator

Skip this unless you have a **non-exportable** signer (Turnkey, Squads vault, Ledger policy).

On `/inventory` → **Add operator** → paste that **public key**.

Admin can already `update_prize_price` without this. A hot `solana-keygen` JSON operator is worse than no operator.

---

## Step 5 — NFT → product mapping

Edit `packages/gacha-operator/data/nft-product-map.json`:

```json
{
  "entries": [
    {
      "mint": "YOUR_NFT_MINT",
      "productId": "prod-burst-b-34-starter",
      "note": "optional"
    }
  ]
}
```

Product IDs match Beyoracle catalog (`/api/product/:id`).

---

## Step 6 — Price-proposal env + setup check

Worker / local dry-run needs **no Solana secret**:

```bash
GACHA_CONFIG=<your_config_pda_from_step_3>
GACHA_CLUSTER=mainnet
GACHA_RPC=https://rpc.magicblock.app/mainnet-jungle
DATABASE_URL=<railway_postgres_url>
GACHA_PRICE_MIN_DELTA_BPS=500
```

```bash
pnpm gacha:setup-check
```

Expect `readyForDryRun: true` and `secretKeyOnThisMachine: false`.

---

## Step 7 — Dry-run price proposals

```bash
pnpm gacha:sync-prices --dry-run
```

Review `wouldUpdate` — JPY mark, current vs target SOL lamports.

On Railway: `GACHA_SYNC_PRICES=1` on the worker (always dry-run; send is blocked).

---

## Step 8 — Apply on-chain (connected wallet)

Open `/inventory` while connected as **admin** (Phantom/Ledger). Use the existing batch **reference price** controls to write `update_prize_price` for the mints in the dry-run report.

Do **not** run `pnpm gacha:sync-prices --send` on Railway or with a JSON keypair on your laptop.

Later automation (optional): Turnkey or Squads as operator, Railway holds an API token that cannot export the Solana seed — not a 64-byte key array.

---

## Checklist

| Step | Done when |
|------|-----------|
| 1 | Admin pubkey in a wallet/Ledger, funded, seed never written to disk for this project |
| 2 | Frontend env uses `NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY` (or config PDA) |
| 3 | Config PDA exists, buckets grown, NFTs deposited |
| 4 | Skipped, or operator is Turnkey/Squads — not a JSON file |
| 5 | `nft-product-map.json` has entries |
| 6 | `pnpm gacha:setup-check` → `secretKeyOnThisMachine: false` |
| 7 | Dry-run `wouldUpdate` looks correct |
| 8 | Prices applied from `/inventory` with the connected wallet |
