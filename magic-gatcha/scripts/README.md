# Scripts

## Mint SMB Test NFTs on Devnet

`mint-smb-devnet.mjs` mints fixed-supply SPL NFTs on devnet by cloning SMB
metadata from a mainnet source mint or from a cached fixture.

Run a dry run first:

```bash
pnpm mint:smb-devnet -- \
  --recipient <devnet-wallet> \
  --count 20 \
  --source-cache scripts/fixtures/smb-596-source.json \
  --dry-run
```

Mint to a wallet:

```bash
pnpm mint:smb-devnet -- \
  --recipient <devnet-wallet> \
  --count 20 \
  --source-cache scripts/fixtures/smb-596-source.json \
  --devnet-rpc https://rpc.magicblock.app/devnet \
  --output /tmp/junglefun-smb-mint-summary.json
```

By default the payer is `~/.config/solana/id.json`. Override it with
`--keypair <path>`. The payer must have enough devnet SOL to create the mint,
metadata, and recipient token accounts.

Useful options:

- `--recipient <pubkey>`: owner wallet for the minted NFTs. Required.
- `--count <n>`: number of NFTs to mint.
- `--source-cache <path>`: cached metadata to clone without mainnet lookups.
- `--source-mint <pubkey>`: mainnet SMB mint to clone. Can be repeated or comma-separated.
- `--devnet-rpc <url>`: devnet RPC used for minting.
- `--mainnet-rpc <url>`: mainnet RPC used when fetching source metadata.
- `--output <path>`: writes the mint summary JSON.
- `--dry-run`: validates inputs and source metadata without sending transactions.
