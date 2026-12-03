# Magic Gatcha on Railway

Host the `magic-gatcha/` Next.js app as a **separate Railway service** alongside `web` and `worker`.

## 1. Create the service

In the **oracle** Railway project:

1. **New Service** → GitHub repo `SendArcade/Requiem-0-Zeta`
2. Settings → **Config file path**: `railway.gatcha.toml`  
   — or set variable `RAILWAY_DOCKERFILE_PATH=magic-gatcha/Dockerfile`
3. Name the service `gatcha` (or `magic-gatcha`)

## 2. Build variables (required)

`next.config.mjs` bakes tenant config at **build** time. Set before first deploy:

```bash
# After /inventory Initialize — use your config PDA:
GACHA_CONFIG=<tenant_config_pda>
NEXT_PUBLIC_GACHA_CONFIG=<tenant_config_pda>
```

Or derive from admin pubkey + nonce (before init):

```bash
NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY=<admin_wallet_pubkey>
NEXT_PUBLIC_GACHA_NONCE=0
```

Redeploy after changing tenant config — runtime-only changes to `GACHA_CONFIG` are ignored.

## 3. Runtime variables

| Variable | Example |
|----------|---------|
| `NEXT_PUBLIC_SOL_RPC_ENDPOINT` | `https://rpc.magicblock.app/mainnet-jungle` |
| `SOL_COLLECTIONS_RPC_ENDPOINT` | `https://mainnet.helius-rpc.com/?api-key={apiKey}` |
| `NFT_DATA_API_KEY` | Helius key (if using `{apiKey}` placeholder) |
| `NFT_CACHE_API_URL` | `https://das.magicblock.app` |
| `NFT_CACHE_CLUSTER` | `mainnet` |
| `LANDING_PAGE_ONLY` | `true` until ready to open packs |
| `NEXT_PUBLIC_PRIVY_APP_ID` | optional embedded wallet |

**Do not** put Solana private keys on the gatcha service or the worker. Tenant admin signs in the browser (Phantom / Ledger). Oracle price sync on Railway is **dry-run only** — apply diffs from `/inventory`.

For event-driven proposals, set these on the existing `worker` service:

```bash
GACHA_EVENT_SYNC=1
GACHA_CONFIG=<tenant_config_pda>
GACHA_PRICE_READ_CONCURRENCY=16
GACHA_PRICE_WRITE_CONCURRENCY=2
```

After a precise sale changes a published product mark, the worker enqueues one
deduplicated `gacha.price-sync` job per product. BullMQ runs independent
products concurrently; the operator batches mapped mints into at most 17
instructions per transaction. No gacha price work runs while marks are
unchanged. `GACHA_SYNC_PRICES=1` remains available for a manual full-map
proposal run.

## 4. Deploy

```bash
railway service link gatcha
railway up --detach
railway domain  # generate *.up.railway.app URL
railway logs --service gatcha
```

Or push to GitHub if the service has deploy-on-push enabled.

## 5. Verify

- `GET /` — packs or landing (if `LANDING_PAGE_ONLY`)
- `/inventory` — admin (connect wallet)
- `/gacha` — pack UI reads on-chain config

Healthcheck: `/` (configured in `railway.gatcha.toml`).

## 6. Local parity

```bash
cp magic-gatcha/env.mainnet.example magic-gatcha/.env.local
pnpm gatcha:dev
```

## Related

- Tenant setup: [GACHA_MAINNET_SETUP.md](./GACHA_MAINNET_SETUP.md)
- Operator price **proposals** (no signing): `packages/gacha-operator/` + worker `GACHA_SYNC_PRICES=1`
- Beyoracle web (separate service): [CURRENT_STATE.md](./CURRENT_STATE.md)
