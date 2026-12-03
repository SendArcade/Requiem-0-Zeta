#!/usr/bin/env node

import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import {
  Connection,
  Keypair,
  PublicKey,
  SYSVAR_RENT_PUBKEY,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from '@solana/web3.js'

const DEFAULT_COLLECTION = 'solana_monkey_business'
const DEFAULT_DEVNET_RPC = 'https://api.devnet.solana.com'
const DEFAULT_MAINNET_RPC = 'https://api.mainnet-beta.solana.com'
const DEFAULT_KEYPAIR = '~/.config/solana/id.json'
const CURL_BIN = fs.existsSync('/usr/bin/curl') ? '/usr/bin/curl' : 'curl'
const MINT_SIZE = 82
const TOKEN_PROGRAM_ID = new PublicKey(
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
)
const ASSOCIATED_TOKEN_PROGRAM_ID = new PublicKey(
  'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL',
)
const TOKEN_METADATA_PROGRAM_ID = new PublicKey(
  'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s',
)

function usage() {
  console.log(`Usage:
  pnpm mint:smb-devnet -- --recipient <wallet> --count <n>

Options:
  --recipient <pubkey>       Devnet owner wallet for the minted NFTs.
  --count <n>                Number of NFTs to mint. Default: 1.
  --source-mint <pubkey>     Mainnet SMB mint to clone. Repeat or comma-separate.
  --source-cache <path>      JSON file with pre-decoded source metadata.
  --collection <slug>        Magic Eden collection slug. Default: ${DEFAULT_COLLECTION}.
  --mainnet-rpc <url>        Mainnet RPC for source metadata. Default: ${DEFAULT_MAINNET_RPC}.
  --devnet-rpc <url>         Devnet RPC for minting. Default: ${DEFAULT_DEVNET_RPC}.
  --keypair <path>           Payer keypair. Default: ${DEFAULT_KEYPAIR}.
  --output <path>            Optional JSON summary output path.
  --dry-run                  Fetch and decode sources without minting.
  --simulate-only            Build, sign, and simulate mints without sending.

Notes:
  The script copies source name, symbol, URI, seller fee, creator addresses, and
  collection key. Verified creator and collection flags are set to false because
  the original SMB authorities cannot sign devnet metadata.
`)
}

function parseArgs(argv) {
  const out = { sourceMint: [] }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--') continue
    if (arg === '--help' || arg === '-h') {
      out.help = true
      continue
    }
    if (arg === '--dry-run') {
      out.dryRun = true
      continue
    }
    if (arg === '--simulate-only') {
      out.simulateOnly = true
      continue
    }
    if (!arg.startsWith('--')) throw new Error(`Unexpected argument: ${arg}`)
    const key = arg.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase())
    const value = argv[i + 1]
    if (!value || value.startsWith('--')) {
      throw new Error(`Missing value for ${arg}`)
    }
    i += 1
    if (key === 'sourceMint') {
      out.sourceMint.push(
        ...value
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
      )
    } else {
      out[key] = value
    }
  }
  return out
}

function expandHome(value) {
  if (!value) return value
  if (value === '~') return os.homedir()
  if (value.startsWith('~/')) return path.join(os.homedir(), value.slice(2))
  return value
}

function loadKeypair(keypairPath) {
  const fullPath = expandHome(keypairPath)
  const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'))
  return Keypair.fromSecretKey(Uint8Array.from(raw))
}

function readSourceCache(cachePath) {
  const fullPath = expandHome(cachePath)
  const payload = JSON.parse(fs.readFileSync(fullPath, 'utf8'))
  const rawSources = Array.isArray(payload) ? payload : payload.sources
  if (!Array.isArray(rawSources)) {
    throw new Error('--source-cache must contain an array or a { "sources": [] } object.')
  }
  return rawSources.map((source) => ({
    sourceMint: new PublicKey(source.sourceMint),
    decoded: {
      key: source.key ?? null,
      updateAuthority: source.updateAuthority
        ? new PublicKey(source.updateAuthority)
        : null,
      mint: new PublicKey(source.sourceMint),
      name: source.name,
      symbol: source.symbol ?? '',
      uri: source.uri,
      sellerFeeBasisPoints: source.sellerFeeBasisPoints ?? 0,
      creators: source.creators
        ? source.creators.map((creator) => ({
            address: new PublicKey(creator.address),
            verified: !!creator.verified,
            share: creator.share,
          }))
        : null,
      primarySaleHappened: !!source.primarySaleHappened,
      isMutable: source.isMutable ?? true,
      editionNonce: null,
      tokenStandard: null,
      collection: source.collection
        ? {
            verified: !!source.collection.verified,
            key: new PublicKey(source.collection.key),
          }
        : null,
      uses: source.uses
        ? {
            useMethod: source.uses.useMethod,
            remaining: BigInt(source.uses.remaining),
            total: BigInt(source.uses.total),
          }
        : null,
    },
  }))
}

async function requestJson(url, { method = 'GET', body } = {}) {
  let lastError = null
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      return requestJsonCurl(url, { method, body })
    } catch (error) {
      lastError = error
    }
    try {
      return await requestJsonNative(url, { method, body })
    } catch (error) {
      lastError = error
    }
    await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)))
  }
  throw lastError
}

function requestJsonNative(url, { method = 'GET', body } = {}) {
  return new Promise((resolve, reject) => {
    const parsed = url instanceof URL ? url : new URL(url)
    const payload = body ? JSON.stringify(body) : null
    const transport = parsed.protocol === 'http:' ? http : https
    const req = transport.request(
      parsed,
      {
        method,
        headers: payload
          ? {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(payload),
            }
          : undefined,
      },
      (res) => {
        const chunks = []
        res.on('data', (chunk) => chunks.push(chunk))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
            reject(new Error(`HTTP ${res.statusCode}: ${text.slice(0, 200)}`))
            return
          }
          try {
            resolve(JSON.parse(text))
          } catch (error) {
            reject(error)
          }
        })
      },
    )
    req.setTimeout(30_000, () => req.destroy(new Error('HTTP request timed out')))
    req.on('error', (error) => {
      reject(new Error(`${parsed.hostname}: ${error.message}`))
    })
    if (payload) req.write(payload)
    req.end()
  })
}

function requestJsonCurl(url, { method = 'GET', body } = {}) {
  const endpoint = String(url)
  const args = ['-sS', '-X', method]
  if (body) {
    args.push('-H', 'Content-Type: application/json', '--data-binary', JSON.stringify(body))
  }
  args.push(endpoint)
  const result = spawnSync(CURL_BIN, args, { encoding: 'utf8' })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(result.stderr.trim() || `curl exited with ${result.status}`)
  }
  return JSON.parse(result.stdout)
}

async function rpcFetch(url, options = {}) {
  const rawBody = options.body
  const body =
    typeof rawBody === 'string'
      ? JSON.parse(rawBody)
      : rawBody
        ? JSON.parse(Buffer.from(rawBody).toString('utf8'))
        : undefined
  const payload = await requestJson(url, {
    method: options.method ?? 'GET',
    body,
  })
  const text = JSON.stringify(payload)
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => payload,
    text: async () => text,
  }
}

function u8(value) {
  return Buffer.from([value])
}

function bool(value) {
  return u8(value ? 1 : 0)
}

function u16(value) {
  const out = Buffer.alloc(2)
  out.writeUInt16LE(value)
  return out
}

function u32(value) {
  const out = Buffer.alloc(4)
  out.writeUInt32LE(value)
  return out
}

function u64(value) {
  const out = Buffer.alloc(8)
  out.writeBigUInt64LE(BigInt(value))
  return out
}

function coptionPubkey(value) {
  if (!value) return Buffer.concat([u32(0), Buffer.alloc(32)])
  return Buffer.concat([u32(1), new PublicKey(value).toBuffer()])
}

function option(value, encode) {
  if (value === null || value === undefined) return u8(0)
  return Buffer.concat([u8(1), encode(value)])
}

function vec(values, encode) {
  return Buffer.concat([u32(values.length), ...values.map(encode)])
}

function borshString(value) {
  const bytes = Buffer.from(value ?? '', 'utf8')
  return Buffer.concat([u32(bytes.length), bytes])
}

function metadataPda(mint) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from('metadata'), TOKEN_METADATA_PROGRAM_ID.toBuffer(), mint.toBuffer()],
    TOKEN_METADATA_PROGRAM_ID,
  )[0]
}

function associatedTokenAddress(owner, mint) {
  return PublicKey.findProgramAddressSync(
    [owner.toBuffer(), TOKEN_PROGRAM_ID.toBuffer(), mint.toBuffer()],
    ASSOCIATED_TOKEN_PROGRAM_ID,
  )[0]
}

function readSourceMetadata(data) {
  let offset = 0
  const need = (length) => {
    if (offset + length > data.length) {
      throw new Error('Metadata account ended before expected fields.')
    }
  }
  const readU8 = () => {
    need(1)
    const value = data[offset]
    offset += 1
    return value
  }
  const readBool = () => readU8() !== 0
  const readU16 = () => {
    need(2)
    const value = data.readUInt16LE(offset)
    offset += 2
    return value
  }
  const readU32 = () => {
    need(4)
    const value = data.readUInt32LE(offset)
    offset += 4
    return value
  }
  const readU64 = () => {
    need(8)
    const value = data.readBigUInt64LE(offset)
    offset += 8
    return value
  }
  const readPubkey = () => {
    need(32)
    const value = new PublicKey(data.subarray(offset, offset + 32))
    offset += 32
    return value
  }
  const readString = () => {
    const length = readU32()
    need(length)
    const value = data
      .subarray(offset, offset + length)
      .toString('utf8')
      .replace(/\0+$/g, '')
      .trim()
    offset += length
    return value
  }
  const readOption = (reader) => {
    if (offset >= data.length) return null
    const tag = readU8()
    if (tag === 0) return null
    if (tag !== 1) throw new Error(`Unsupported option tag ${tag}.`)
    return reader()
  }

  const key = readU8()
  const updateAuthority = readPubkey()
  const mint = readPubkey()
  const name = readString()
  const symbol = readString()
  const uri = readString()
  const sellerFeeBasisPoints = readU16()
  const creators = readOption(() =>
    Array.from({ length: readU32() }, () => ({
      address: readPubkey(),
      verified: readBool(),
      share: readU8(),
    })),
  )
  const primarySaleHappened = offset < data.length ? readBool() : false
  const isMutable = offset < data.length ? readBool() : true
  const editionNonce = readOption(readU8)
  const tokenStandard = readOption(readU8)
  const collection = readOption(() => ({
    verified: readBool(),
    key: readPubkey(),
  }))
  const uses = readOption(() => ({
    useMethod: readU8(),
    remaining: readU64(),
    total: readU64(),
  }))

  return {
    key,
    updateAuthority,
    mint,
    name,
    symbol,
    uri,
    sellerFeeBasisPoints,
    creators,
    primarySaleHappened,
    isMutable,
    editionNonce,
    tokenStandard,
    collection,
    uses,
  }
}

function encodeCreator(creator, preserveVerification) {
  return Buffer.concat([
    creator.address.toBuffer(),
    bool(preserveVerification && creator.verified),
    u8(creator.share),
  ])
}

function encodeCollection(collection, preserveVerification) {
  return Buffer.concat([
    bool(preserveVerification && collection.verified),
    collection.key.toBuffer(),
  ])
}

function encodeUses(uses) {
  return Buffer.concat([u8(uses.useMethod), u64(uses.remaining), u64(uses.total)])
}

function encodeDataV2(source, preserveVerification) {
  return Buffer.concat([
    borshString(source.name),
    borshString(source.symbol),
    borshString(source.uri),
    u16(source.sellerFeeBasisPoints),
    option(source.creators, (creators) =>
      vec(creators, (creator) => encodeCreator(creator, preserveVerification)),
    ),
    option(source.collection, (collection) =>
      encodeCollection(collection, preserveVerification),
    ),
    option(source.uses, encodeUses),
  ])
}

function createInitializeMintInstruction(mint, mintAuthority) {
  return new TransactionInstruction({
    programId: TOKEN_PROGRAM_ID,
    keys: [
      { pubkey: mint, isSigner: false, isWritable: true },
      { pubkey: SYSVAR_RENT_PUBKEY, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([u8(0), u8(0), mintAuthority.toBuffer(), coptionPubkey(null)]),
  })
}

function createAssociatedTokenAccountIdempotentInstruction(payer, ata, owner, mint) {
  return new TransactionInstruction({
    programId: ASSOCIATED_TOKEN_PROGRAM_ID,
    keys: [
      { pubkey: payer, isSigner: true, isWritable: true },
      { pubkey: ata, isSigner: false, isWritable: true },
      { pubkey: owner, isSigner: false, isWritable: false },
      { pubkey: mint, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
    ],
    data: u8(1),
  })
}

function createMintToInstruction(mint, destination, authority, amount) {
  return new TransactionInstruction({
    programId: TOKEN_PROGRAM_ID,
    keys: [
      { pubkey: mint, isSigner: false, isWritable: true },
      { pubkey: destination, isSigner: false, isWritable: true },
      { pubkey: authority, isSigner: true, isWritable: false },
    ],
    data: Buffer.concat([u8(7), u64(amount)]),
  })
}

function createSetAuthorityInstruction(account, currentAuthority, authorityType, newAuthority) {
  return new TransactionInstruction({
    programId: TOKEN_PROGRAM_ID,
    keys: [
      { pubkey: account, isSigner: false, isWritable: true },
      { pubkey: currentAuthority, isSigner: true, isWritable: false },
    ],
    data: Buffer.concat([u8(6), u8(authorityType), coptionPubkey(newAuthority)]),
  })
}

function createMetadataAccountV3Instruction({
  metadata,
  mint,
  mintAuthority,
  payer,
  updateAuthority,
  source,
  preserveVerification,
}) {
  return new TransactionInstruction({
    programId: TOKEN_METADATA_PROGRAM_ID,
    keys: [
      { pubkey: metadata, isSigner: false, isWritable: true },
      { pubkey: mint, isSigner: false, isWritable: false },
      { pubkey: mintAuthority, isSigner: true, isWritable: false },
      { pubkey: payer, isSigner: true, isWritable: true },
      { pubkey: updateAuthority, isSigner: true, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: SYSVAR_RENT_PUBKEY, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([
      u8(33),
      encodeDataV2(source, preserveVerification),
      bool(true),
      option(null, () => Buffer.alloc(0)),
    ]),
  })
}

function createUpdateMetadataAccountV2Instruction({
  metadata,
  updateAuthority,
  primarySaleHappened,
  isMutable,
}) {
  return new TransactionInstruction({
    programId: TOKEN_METADATA_PROGRAM_ID,
    keys: [
      { pubkey: metadata, isSigner: false, isWritable: true },
      { pubkey: updateAuthority, isSigner: true, isWritable: false },
    ],
    data: Buffer.concat([
      u8(15),
      option(null, () => Buffer.alloc(0)),
      option(null, () => Buffer.alloc(0)),
      option(primarySaleHappened, bool),
      option(isMutable, bool),
    ]),
  })
}

async function fetchMagicEdenMints(collection, count) {
  const found = []
  let offset = 0
  while (found.length < count) {
    const limit = Math.min(20, count - found.length)
    const url = new URL(
      `https://api-mainnet.magiceden.dev/v2/collections/${collection}/listings`,
    )
    url.searchParams.set('offset', String(offset))
    url.searchParams.set('limit', String(limit))
    const listings = await requestJson(url)
    if (!Array.isArray(listings) || listings.length === 0) break
    for (const listing of listings) {
      const mint = listing?.tokenMint ?? listing?.token?.mintAddress
      if (mint && !found.includes(mint)) found.push(mint)
      if (found.length >= count) break
    }
    offset += listings.length
  }
  if (found.length < count) {
    throw new Error(`Only found ${found.length} source mints for ${collection}.`)
  }
  return found
}

async function rpcRequest(endpoint, method, params) {
  const payload = await requestJson(endpoint, {
    method: 'POST',
    body: { jsonrpc: '2.0', id: method, method, params },
  })
  if (payload.error) {
    throw new Error(`RPC ${method} error: ${payload.error.message}`)
  }
  return payload.result
}

async function fetchSourceMetadata(mainnetRpc, mint) {
  const pda = metadataPda(mint)
  let lastError = null
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const account = await rpcRequest(mainnetRpc, 'getAccountInfo', [
        pda.toBase58(),
        { encoding: 'base64', commitment: 'confirmed' },
      ])
      if (!account?.value) {
        throw new Error(`Missing source metadata account for ${mint.toBase58()}`)
      }
      return {
        metadata: pda,
        decoded: readSourceMetadata(Buffer.from(account.value.data[0], 'base64')),
      }
    } catch (error) {
      lastError = error
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)))
    }
  }
  const cliAccount = fetchAccountWithSolanaCli(mainnetRpc, pda)
  if (cliAccount) {
    return {
      metadata: pda,
      decoded: readSourceMetadata(Buffer.from(cliAccount.account.data[0], 'base64')),
    }
  }
  throw lastError
}

function fetchAccountWithSolanaCli(endpoint, account) {
  const result = spawnSync(
    'solana',
    ['--url', endpoint, 'account', account.toBase58(), '--output', 'json'],
    { encoding: 'utf8' },
  )
  if (result.status !== 0) {
    throw new Error(
      result.stderr.trim() || `solana account exited with ${result.status}`,
    )
  }
  return JSON.parse(result.stdout)
}

async function mintClone({
  devnet,
  payer,
  recipient,
  sourceMint,
  source,
  preserveVerification,
  simulateOnly = false,
}) {
  const mint = Keypair.generate()
  const ata = associatedTokenAddress(recipient, mint.publicKey)
  const metadata = metadataPda(mint.publicKey)
  const rentLamports = await devnet.getMinimumBalanceForRentExemption(MINT_SIZE)
  const instructions = [
    SystemProgram.createAccount({
      fromPubkey: payer.publicKey,
      newAccountPubkey: mint.publicKey,
      lamports: rentLamports,
      space: MINT_SIZE,
      programId: TOKEN_PROGRAM_ID,
    }),
    createInitializeMintInstruction(mint.publicKey, payer.publicKey),
    createAssociatedTokenAccountIdempotentInstruction(
      payer.publicKey,
      ata,
      recipient,
      mint.publicKey,
    ),
    createMintToInstruction(mint.publicKey, ata, payer.publicKey, 1n),
    createMetadataAccountV3Instruction({
      metadata,
      mint: mint.publicKey,
      mintAuthority: payer.publicKey,
      payer: payer.publicKey,
      updateAuthority: payer.publicKey,
      source,
      preserveVerification,
    }),
    createUpdateMetadataAccountV2Instruction({
      metadata,
      updateAuthority: payer.publicKey,
      primarySaleHappened: source.primarySaleHappened,
      isMutable: source.isMutable,
    }),
    createSetAuthorityInstruction(mint.publicKey, payer.publicKey, 0, null),
  ]
  const transaction = new Transaction().add(...instructions)
  if (simulateOnly) {
    const latest = await devnet.getLatestBlockhash('confirmed')
    transaction.feePayer = payer.publicKey
    transaction.recentBlockhash = latest.blockhash
    transaction.sign(payer, mint)
    const [simulation, fee] = await Promise.all([
      devnet.simulateTransaction(transaction),
      devnet.getFeeForMessage(transaction.compileMessage(), 'confirmed'),
    ])
    return {
      sourceMint: sourceMint.toBase58(),
      mint: mint.publicKey.toBase58(),
      tokenAccount: ata.toBase58(),
      metadata: metadata.toBase58(),
      signature: null,
      name: source.name,
      symbol: source.symbol,
      uri: source.uri,
      simulation: {
        error: simulation.value.err,
        unitsConsumed: simulation.value.unitsConsumed,
        feeLamports: fee.value,
        logs: simulation.value.logs?.slice(-12) ?? [],
      },
    }
  }
  const latest = await devnet.getLatestBlockhash('confirmed')
  transaction.feePayer = payer.publicKey
  transaction.recentBlockhash = latest.blockhash
  transaction.sign(payer, mint)
  const preflight = await devnet.simulateTransaction(transaction)
  if (preflight.value.err) {
    throw new Error(
      `Mint preflight failed for ${source.name}: ${JSON.stringify(preflight.value.err)}\n${
        preflight.value.logs?.join('\n') ?? ''
      }`,
    )
  }
  const signature = await sendAndConfirmTransaction(devnet, transaction, [payer, mint], {
    commitment: 'confirmed',
  })
  return {
    sourceMint: sourceMint.toBase58(),
    mint: mint.publicKey.toBase58(),
    tokenAccount: ata.toBase58(),
    metadata: metadata.toBase58(),
    signature,
    name: source.name,
    symbol: source.symbol,
    uri: source.uri,
  }
}

async function verifyMint(devnet, item, expected, recipient) {
  const mint = new PublicKey(item.mint)
  const ata = new PublicKey(item.tokenAccount)
  const [mintAccount, tokenBalance, metadataAccount] = await Promise.all([
    devnet.getParsedAccountInfo(mint, 'confirmed'),
    devnet.getTokenAccountBalance(ata, 'confirmed'),
    devnet.getAccountInfo(new PublicKey(item.metadata), 'confirmed'),
  ])

  const parsed = mintAccount.value?.data?.parsed?.info
  if (!parsed) throw new Error(`Mint ${item.mint} is not a parsed SPL mint.`)
  if (parsed.decimals !== 0 || parsed.supply !== '1' || parsed.mintAuthority) {
    throw new Error(`Mint ${item.mint} is not a fixed-supply NFT mint.`)
  }
  if (tokenBalance.value.amount !== '1') {
    throw new Error(`Recipient ATA ${item.tokenAccount} does not hold one token.`)
  }
  if (!metadataAccount) throw new Error(`Missing devnet metadata for ${item.mint}.`)
  const actual = readSourceMetadata(metadataAccount.data)
  if (actual.name !== expected.name || actual.symbol !== expected.symbol || actual.uri !== expected.uri) {
    throw new Error(`Metadata mismatch for minted clone ${item.mint}.`)
  }
  if (!associatedTokenAddress(recipient, mint).equals(ata)) {
    throw new Error(`Unexpected recipient ATA for ${item.mint}.`)
  }
  return true
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    usage()
    return
  }

  const count = Number(args.count ?? '1')
  if (!Number.isInteger(count) || count < 1) {
    throw new Error('--count must be a positive integer.')
  }
  if (!args.recipient) throw new Error('--recipient is required.')

  const recipient = new PublicKey(args.recipient)
  const payer = loadKeypair(args.keypair ?? DEFAULT_KEYPAIR)
  const mainnetRpc = args.mainnetRpc ?? DEFAULT_MAINNET_RPC
  const devnetRpc = args.devnetRpc ?? DEFAULT_DEVNET_RPC
  const devnet = new Connection(devnetRpc, {
    commitment: 'confirmed',
    fetch: rpcFetch,
  })
  const sources = args.sourceCache ? readSourceCache(args.sourceCache) : []
  if (sources.length > count) sources.length = count

  if (sources.length < count) {
    const missing = count - sources.length
    const sourceMintStrings =
      args.sourceMint.length >= missing
        ? args.sourceMint
        : [
            ...args.sourceMint,
            ...(await fetchMagicEdenMints(
              args.collection ?? DEFAULT_COLLECTION,
              missing - args.sourceMint.length,
            )),
          ]
    const sourceMints = sourceMintStrings
      .slice(0, missing)
      .map((mint) => new PublicKey(mint))
    for (const sourceMint of sourceMints) {
      const { decoded } = await fetchSourceMetadata(mainnetRpc, sourceMint)
      sources.push({ sourceMint, decoded })
    }
  }

  if (args.dryRun) {
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          recipient: recipient.toBase58(),
          sources: sources.map(({ sourceMint, decoded }) => ({
            sourceMint: sourceMint.toBase58(),
            name: decoded.name,
            symbol: decoded.symbol,
            uri: decoded.uri,
          })),
        },
        null,
        2,
      ),
    )
    return
  }

  const results = []
  for (const { sourceMint, decoded } of sources) {
    console.log(`Minting ${decoded.name} from ${sourceMint.toBase58()}...`)
    const item = await mintClone({
      devnet,
      payer,
      recipient,
      sourceMint,
      source: decoded,
      preserveVerification: false,
      simulateOnly: args.simulateOnly,
    })
    if (args.simulateOnly) {
      if (item.simulation.error) {
        throw new Error(
          `Mint simulation failed for ${decoded.name}: ${JSON.stringify(item.simulation.error)}`,
        )
      }
    } else {
      await verifyMint(devnet, item, decoded, recipient)
    }
    results.push(item)
    console.log(
      args.simulateOnly
        ? `  simulated ${item.mint} (${item.simulation.unitsConsumed ?? 'unknown'} CU)`
        : `  minted ${item.mint} (${item.signature})`,
    )
  }

  const summary = {
    devnetRpc,
    mainnetRpc,
    payer: payer.publicKey.toBase58(),
    recipient: recipient.toBase58(),
    simulateOnly: !!args.simulateOnly,
    count: results.length,
    minted: results,
  }

  if (args.output) {
    fs.mkdirSync(path.dirname(args.output), { recursive: true })
    fs.writeFileSync(args.output, `${JSON.stringify(summary, null, 2)}\n`)
  }

  console.log(JSON.stringify(summary, null, 2))
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
