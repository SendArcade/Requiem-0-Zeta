# Beyoracle × Magic Gatcha — mainnet tenant & pricing architecture

Goal: operate a **mainnet gacha tenant** on MagicBlock’s shared program while using **Beyoracle sold-comp marks** (JPY) to set prize reference prices and pack economics.

## How gatcha handles “pricing” today (no external oracle)

Gatcha does **not** pull live oracle data on-chain. Economics are set at two explicit points:

| Layer | Field | Unit | When set | Used for |
|-------|--------|------|----------|----------|
| Tenant config | `price_lamports` | lamports | `initialize_config` / `update_config` | Cost to rip a pack |
| Per prize | `reference_price` | lamports | `deposit_prize` / `update_prize_price` | Buyback payout, profit/EV accounting |

Off-chain helpers (JungleFun defaults):

| Surface | File | Source today |
|---------|------|--------------|
| Deposit auto-fill | `lib/nft-enrichment.ts` | DAS metadata + HowRare rank + **latest parsed NFT sale** (SOL) |
| Trade / collection UI | `lib/pricing.ts` | **Deterministic hash mock** from `collections.ts` baseFloor |
| Pack display | `lib/gacha-config-view.ts` | On-chain config only |

**Beyoracle is not wired anywhere yet.**

## Beyoracle data (what we have)

| Source | Access | Returns |
|--------|--------|---------|
| Railway Postgres | `DATABASE_URL` (worker/web) | `product_oracle_snapshots`, `oracle_snapshots` |
| Public HTTP | `GET /api/product/:id` | `oracle.value` (JPY), comps, confidence |
| Public HTTP | `GET /api/search?q=` | Product/part hits with `oracleValue` |
| Public HTTP | `GET /api/asset/:id` | Part-level mark |

Marks require **≥3 sold comps** to publish; currency is **JPY** (landed marketplace comps).

## Recommended architecture

```
┌─────────────────────────────────────────────────────────────┐
│ magic-gatcha (Next.js app)                                  │
│  /inventory admin ──► nft-enrich API ──► pricing adapter    │
│  /gacha, /profile ◄── on-chain config + reference_price     │
└───────────────┬─────────────────────────────┬───────────────┘
                │ HTTP (server-only)            │ Solana RPC
                ▼                               ▼
┌───────────────────────────┐     ┌──────────────────────────┐
│ Beyoracle web API         │     │ MagicBlock gacha program │
│ /api/product/:id (JPY)    │     │ GACHAwq4s… (mainnet)     │
└───────────────────────────┘     └──────────────────────────┘
                │
                ▼
        Railway Postgres (system of record)
```

### Design principles

1. **On-chain stays authoritative for gacha** — Beyoracle informs *what you write* at deposit/init time; it does not stream into the program.
2. **Server-only oracle calls** — never expose Railway DB credentials to the browser; proxy via Next API routes.
3. **Explicit mint ↔ catalog mapping** — NFT metadata alone rarely equals `prod-*` IDs; maintain a mapping table.
4. **JPY → SOL at enrichment time** — convert with live SOL/USD (existing `/api/sol-price` pattern) + JPY/USD FX (`@beyoracle/shared` FX helpers or Frankfurter).
5. **Graceful fallback** — if oracle has no mark (`nComps < 3`), fall back to manual price or block deposit with a clear error.

### Event-driven price propagation

The production path is intentionally idle between sales. Marketplace discovery
still runs on its configured ingest schedule, but a matched sale does not create
a gacha update by itself. The sequence is:

```text
precise sale
  → persist match
  → recompute product snapshot
  → enqueue gacha.price-sync for ingest-touched products
  → read affected prize records in parallel
  → delta-check and emit bounded 17-instruction transaction proposals
```

`oracle.recompute` accepts both `partIds` and `productIds`; product-only jobs are
valid. `GACHA_EVENT_SYNC=1` enables the post-recompute trigger. The gacha sync
job deduplicates product IDs, fetches all requested marks in one indexed SQL
query, and uses bounded prize-record read/write concurrency
(`GACHA_PRICE_READ_CONCURRENCY`, default 16;
`GACHA_PRICE_WRITE_CONCURRENCY`, default 2). One changed product can fan out to
many mapped NFT mints, while independent products can be processed in parallel.
The on-chain delta threshold turns a sale that does not move the mark into a
no-op. Enqueuing the touched product on retry makes Redis failures recoverable
without trusting process memory.

Railway remains proposal-only: the worker never receives a Solana secret and
`GACHA_DRY_RUN=0` is blocked. The proposal report is the handoff to the
admin/Squads signer. This keeps the event path fast without turning a Redis
stream or a hot worker key into the pricing source of truth.

### New modules (planned)

```
magic-gatcha/
  lib/beyoracle/
    client.ts          # fetchProductMark, searchByCode
    convert.ts         # jpyMarkToLamports(solUsd, jpyValue)
    resolve-product.ts # mint/attributes → productId via mapping
  data/
    nft-product-map.json   # { "mint": "...", "productId": "prod-..." }
  app/api/inventory/nft-enrich/route.ts  # extend: sources.beyoracle
```

Optional later: `packages/gacha-pricing` shared package if `apps/web` also needs the same adapter.

### Integration points (priority order)

| # | Touch point | Change |
|---|-------------|--------|
| 1 | `enrichNftDeposit()` | After DAS read, resolve `productId` → Beyoracle mark → `referencePriceSol` |
| 2 | `nft-enrich` API route | Expose `sources.price: 'beyoracle'` in response |
| 3 | Inventory admin EV panel | Show oracle-backed EV vs rip price before deposit |
| 4 | `lib/pricing.ts` / trade pages | Replace hash mock with Beyoracle collection proxy (or hide trade until mapped) |
| 5 | `initialize_config` helper | Suggest `price_lamports` from target RTP × pool EV |
| 6 | Event-driven worker | `gacha.price-sync` when the published mark changes |

### Mint → Beyblade product mapping strategies

Pick one (can combine):

1. **Metadata trait** — `"product_code": "BX-00"` in NFT JSON → search `/api/search?q=BX-00`
2. **Static map** — `data/nft-product-map.json` for devnet test mints
3. **Collection + name parse** — regex on DAS `metadata.name` against catalog aliases
4. **Manual admin** — operator confirms product ID in deposit form (safest for v1)

### Mainnet tenant checklist

- [ ] Dedicated mainnet admin keypair (funded SOL)
- [ ] Copy `.env.mainnet.example` → `.env.local`
- [ ] `pnpm gatcha:dev` → `/inventory` → **Initialize**
- [ ] Init + grow all 4 buckets
- [ ] Deposit mainnet NFTs with oracle-backed `reference_price`
- [ ] Request MagicBlock add config to `GACHA_CONFIG_ALLOWLIST` on `das.magicblock.app` (for public cache/recent feed)
- [ ] Replace `pack-catalog.ts` art/copy for Beyblade branding

### Program constants (mainnet)

| Item | Value |
|------|--------|
| Program | `GACHAwq4s6Htz8WnCNQGZJT5CrdscojDyiNwY725A6Nk` ([PR #34](https://github.com/magicblock-labs/magic-gatcha/pull/34) `@ 241776ac`) |
| RPC | `https://rpc.magicblock.app/mainnet-jungle` |
| NFT cache API | `https://das.magicblock.app` |
| VRF queue | `Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh` |

## What we do *not* recommend

- Putting Beyoracle DB credentials in the gacha frontend bundle
- Auto-ripping pack price from oracle on every page load (on-chain price is fixed until `update_config`)
- Using part-level marks for sealed-product gacha without a clear SKU policy
- Skipping mapping review on mainnet deposits (wrong product ID → wrong buyback)

## Next implementation slice

1. `lib/beyoracle/client.ts` + env vars
2. Extend `enrichNftDeposit` with optional Beyoracle path
3. Seed `data/nft-product-map.json` for first devnet/mainnet test mints
4. Admin UI hint showing oracle JPY + converted SOL on auto-fill

See also: `magic-gatcha/env.mainnet.example`, `packages/gacha-operator/`, `blueprint/` Beyoracle oracle docs.
