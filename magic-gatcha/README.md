# JungleFun (Magic Gatcha Frontend)

Vendored from [magicblock-labs/magic-gatcha](https://github.com/magicblock-labs/magic-gatcha) `chore/rotate-program-id-gacha` ([PR #34](https://github.com/magicblock-labs/magic-gatcha/pull/34) `@ 241776ac`, do not merge). Program: `GACHAwq4s6Htz8WnCNQGZJT5CrdscojDyiNwY725A6Nk`. Operator logic: `packages/gacha-operator/`. Upstream `anchor/` and `api/` are not copied.

Run from repo root: `pnpm gatcha:dev` — or from this folder: `pnpm dev`.

---

JungleFun is a MonkeDAO-themed, on-chain NFT gacha and collection experience powered by MagicBlock.

Gatcha as a service

## RPC configuration

Configure the Solana RPCs in `.env.local`:

```bash
NEXT_PUBLIC_SOL_RPC_ENDPOINT=https://rpc.magicblock.app/devnet
SOL_COLLECTIONS_RPC_ENDPOINT=<DAS_RPC_ENDPOINT>
NFT_CACHE_API_URL=http://127.0.0.1:8787
NFT_CACHE_CLUSTER=devnet
```

`NEXT_PUBLIC_SOL_RPC_ENDPOINT` is the general Solana JSON-RPC endpoint used by
the browser wallet connection, gacha account reads, and transactions. It must
point to the cluster containing the configured gacha program and tenant. The
value is public and included in the browser bundle, so do not put a private
credential in it. If it is unset, the app falls back to `SOL_RPC_ENDPOINT` and
then `https://rpc.magicblock.app/devnet`.

`SOL_COLLECTIONS_RPC_ENDPOINT` is the server-only NFT data endpoint used for
collection pages, wallet NFT profiles, and NFT enrichment. It must support the
Metaplex DAS methods `getAsset`, `getAssetsByGroup`, and `getAssetsByOwner`; a
standard Solana JSON-RPC endpoint without DAS support is not sufficient. This
value is required when building the collection trade pages. It can contain an
`{apiKey}` placeholder populated from `NFT_DATA_API_KEY`.

`NFT_CACHE_API_URL` points inventory metadata hydration and the recent-opening
feed at the Cloudflare Worker in `api/`. The on-chain gacha buckets define the inventory
mint list, which the Worker resolves through R2 first and populates only on
cache misses. The request is a public, config-scoped GET; the Worker must set
`GACHA_CONFIG_ALLOWLIST` so callers cannot select arbitrary configs. DAS is
consulted only when the Worker is unavailable or cannot recover an image.
Winner reads pass the same config so the Worker can prove the mint has an
on-chain prize record before filling a missing cache entry.
Origin images are first resized and compressed through Cloudflare Image
Transformations before their content-addressed bytes are persisted in R2. For
reliable compression of large arbitrary NFT origins, the Cloudflare account
serving `api/` must enable Image Transformations and configure its remote
Sources policy for those origins (typically Any origin, or an exhaustive
allowlist). If a transformation fails, the Worker retries the validated origin
without transformation; that raw fallback only supports images within the
16 MiB cache limit.
Recent openings are read from the Worker's finalized `PrizeDelivered` D1 index
and joined with already-cached R2 metadata; that feed path never calls DAS or
scans transaction history per request. The Worker still returns the NFT's
on-chain name, symbol, and metadata URI when an off-chain image cannot be
fetched; cached images are served from `GET /v1/nfts/{mint}/image`. Set
`NFT_CACHE_CLUSTER` to the cluster containing the inventory. When omitted, the
app infers the cluster from the canonical application RPC, whose default is
`https://rpc.magicblock.app/devnet`.

## Landing-page-only mode

Set the server-only flag to show the replenishment landing page while the gacha
machine is unavailable:

```bash
LANDING_PAGE_ONLY=true
```

When enabled, `/` renders the replenishment message and every non-root
application page redirects to it. API routes, Next.js internals, and public
assets remain available. Leave the variable unset or set it to `false` to serve
the packs page at `/` and expose the complete application. Restart or redeploy
the server after changing it.

## Gacha config

A gacha config (tenant) is required: the build derives it from an operator key
and nonce, or accepts an explicit config PDA. Startup fails when neither is
configured.

### Bootstrap a new tenant locally

Create `.env.local` with the public key of the wallet that will become the
tenant admin and a numeric `u64` nonce:

```bash
NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY=<ADMIN_WALLET_PUBLIC_KEY>
NEXT_PUBLIC_GACHA_NONCE=0
```

For local development, the public key can instead be read from a Solana CLI
keypair file:

```bash
NEXT_PUBLIC_GACHA_OPERATOR_PATH=~/.config/solana/id.json
NEXT_PUBLIC_GACHA_NONCE=0
```

Set exactly one operator source. At `pnpm dev` or build startup,
`next.config.mjs` derives the tenant config PDA from
`["config", operator_public_key, nonce]`. When a keypair path is used, it reads
the 64-byte Solana CLI keypair JSON and derives its public key. The filesystem
path and secret key bytes are never added to the browser environment or bundle.
`~/`, absolute paths, and paths relative to the project directory are
supported.

The configured operator is used only for derivation; it does not sign browser
transactions. Open `http://localhost:3000/inventory`, connect the matching
wallet, and click **Initialize**. That signer becomes the immutable tenant
admin. The nonce field is prefilled from the environment. A different operator
or nonce is rejected because it derives a different config PDA.

Restart the dev server after changing either value. A different nonce lets the
same operator create another isolated tenant.

### Multiple tenants in one UI

`NEXT_PUBLIC_GACHA_NONCE` also accepts a nonce list — `[0,1]` or `0,1` — to
surface several tenants of the same operator in a single deployment:

```bash
NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY=<ADMIN_WALLET_PUBLIC_KEY>
NEXT_PUBLIC_GACHA_NONCE=[0,1]
```

The build derives one config PDA per nonce (duplicates are rejected) and
injects two JSON arrays alongside the existing scalars:
`NEXT_PUBLIC_GACHA_CONFIGS` (config PDAs in nonce order) and
`NEXT_PUBLIC_GACHA_NONCES`. The scalar `NEXT_PUBLIC_GACHA_CONFIG` stays equal
to the first entry, which remains the default tenant whenever an API request
omits `config`.

With more than one tenant configured:

- The gacha tab shows one pack per tenant. Each pack card displays that
  tenant's on-chain name, price, odds, and buyback; opening a pack and the
  recent-openings feed follow the selected pack.
- The inventory admin gains a tenant selector in the sidebar; every form and
  the snapshot operate on the selected tenant, including initializing a tenant
  that does not exist yet.
- Leaderboard, profile points, and the wallet dropdown sum points per user
  across all configured tenants. Referral links stay pinned to the first
  tenant.

Each tenant's display name lives on-chain in its `Config` account (up to 32
bytes): it is set by **Initialize** and can be changed later from the Config
Controls form, which issues the `update_config` instruction.

With a single nonce, everything behaves exactly as a single-tenant deployment;
no selector is rendered. An explicit `GACHA_CONFIG` /
`NEXT_PUBLIC_GACHA_CONFIG` is only supported with a single nonce.

### Use an existing tenant

If the tenant config is already known, set its PDA directly instead:

```bash
GACHA_CONFIG=<TENANT_CONFIG_PDA>
NEXT_PUBLIC_GACHA_CONFIG=<TENANT_CONFIG_PDA>
```

`GACHA_CONFIG` is a build-time alias that is exposed to all browser and server
flows as `NEXT_PUBLIC_GACHA_CONFIG`. Runtime-only changes to `GACHA_CONFIG` are
ignored so a deployed browser and its APIs cannot select different tenants. If
both variables are set during the build, they must match. If an explicit config
is set together with an operator and nonce, it must equal the derived PDA or
startup fails.

Inventory, prize, treasury, profile, points, referral, and leaderboard state are
then scoped to that config. Legacy referral links omit `config`; tenant referral
links include it and use tenant-specific browser storage.

## Optional Privy wallet onboarding

JungleFun keeps its existing Wallet Standard flow for Phantom, Solflare,
Backpack, and other installed Solana wallets. To also let users continue without
an extension, configure a Solana-enabled Privy app:

```bash
NEXT_PUBLIC_PRIVY_APP_ID=<PRIVY_APP_ID>
# Optional when using a Privy app client:
NEXT_PUBLIC_PRIVY_CLIENT_ID=<PRIVY_CLIENT_ID>
```

The connect dialog then offers an email login. Privy creates an embedded
Solana wallet only for users who do not already have one. After a new embedded
wallet connection, JungleFun opens a direct deposit modal containing the wallet's
Solana address and QR code. Users can reopen it later with **Deposit SOL** from
the connected-wallet menu. The modal identifies the configured cluster and warns
users to send only native SOL on that network. Direct same-network deposits do
not require Privy Account Funding providers or an onramp.

The same wallet client boundary powers gacha, profile, referral, buyback, and
inventory transactions. Transactions remain user-approved and user-funded; this
integration does not enable gas sponsorship or an application signer. Without
the app ID, installed wallets keep working and the embedded-wallet option is
visibly disabled.

## Mint test NFTs on devnet

The repository includes a script that creates fixed-supply SPL NFTs on devnet
using Solana Monkey Business metadata cloned from mainnet. After installing the
project dependencies, validate the inputs and source metadata without sending a
transaction:

```bash
pnpm mint:smb-devnet -- \
  --recipient <DEVNET_WALLET> \
  --count 1 \
  --source-cache scripts/fixtures/smb-596-source.json \
  --dry-run
```

Then mint the NFT:

```bash
pnpm mint:smb-devnet -- \
  --recipient <DEVNET_WALLET> \
  --count 1 \
  --source-cache scripts/fixtures/smb-596-source.json \
  --devnet-rpc https://rpc.magicblock.app/devnet \
  --output /tmp/junglefun-smb-mint-summary.json
```

The payer defaults to `~/.config/solana/id.json`; pass `--keypair <PATH>` to use
another keypair. The payer needs enough devnet SOL for the mint, metadata, and
recipient token accounts. Increase `--count` to mint more NFTs. Cloned creator
and collection verification flags are unset because the original mainnet
authorities cannot sign the devnet metadata. See [scripts/README.md](scripts/README.md)
for all available options.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

## Marks → on-chain prices (three layers)

Gacha does not stream a live oracle into the program. Sold-comp marks live off-chain; lamports are written with `update_prize_price` / `deposit_prize`. That split matches the textbook RWA stack in [QuillAudits — RWA System Design](https://www.quillaudits.com/research/rwa-development/developer/rwa-system-design): off-chain books, an oracle/messaging layer, then on-chain enforcement.

```text
Off-chain                         Oracle / messaging                    On-chain
─────────────────────           ─────────────────────────             ────────────
Fund admin NAV / our marks      sign, schedule, or SQL join           vault / gacha
Custodian attestations          DON, CRE, Switchboard, worker         mint, LTV, buyback
```

| QuillAudits layer | What it does | This repo |
|-------------------|--------------|-----------|
| **Off-chain** | Legal/accounting truth: NAV, reserves, settlement | Railway Postgres `product_oracle_snapshots` (JPY or USD, `n_comps >= 3`); mint → SKU map |
| **Oracle / messaging** | Move verified data without the chain fetching URLs | Railway worker + SQL join (admin UI may use `GET /api/product/:id`); JPY/USD → lamports with SOL/USD at write time |
| **On-chain** | Immutable rules that consume the last published number | MagicBlock program `GACHAwq4s…`: `price_lamports` (rip) and `reference_price` (buyback) |

QuillAudits also names four **flow** types (same article). We only need the first for v1:

| Flow | Their example | Gacha |
|------|----------------|--------|
| **Push** | Scheduled NAV/reserve updates (e.g. daily cron) | BullMQ / worker cron proposes or writes prize prices |
| **Pull** | Contract asks eligibility before mint/transfer | Not used for marks; inventory HTTP is for operators, not the rip tx |
| **Async** | T+1 … T+30 settlement then confirm on-chain | Comp ingest already lags listings; do not treat a mark as instant |
| **Cross-chain** | Attestations copied to another chain | Out of scope until a second cluster |

We are the **asset manager** in their participant table (we compute the published mark). We are not a tokenized fund: no SPV, KYC hooks, or Proof of Reserve unless we later attest escrow inventory. Players must read **on-chain** `reference_price`, not Postgres.

Longer pricing notes: [docs/BEYORACLE_GACHA_INTEGRATION.md](../docs/BEYORACLE_GACHA_INTEGRATION.md).

## Event-driven gacha price proposals

Set `GACHA_EVENT_SYNC=1` on the Railway worker to enqueue one
`gacha.price-sync` job per product after a precise sale is recomputed. BullMQ
deduplicates repeated active events; the operator reads each affected product
once, fans out to mapped prize mints, and uses bounded parallel reads/writes.
Its on-chain delta check makes unchanged marks no-ops, and it does not poll
gacha prices while idle.

The worker is proposal-only by design. It never stores a Solana secret and
`GACHA_DRY_RUN=0` is blocked. Review the emitted lamport proposals and apply
them with the authorized admin/Squads signing flow.

## Learn More

To learn more, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.
- [v0 Documentation](https://v0.app/docs) - learn about v0 and how to use it.
