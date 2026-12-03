import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { Buffer } from 'node:buffer'
import { Keypair, PublicKey } from '@solana/web3.js'

/** @type {import('next').NextConfig} */
const idl = JSON.parse(
  readFileSync(new URL('./lib/nft-gacha/idl.json', import.meta.url), 'utf8'),
)
const gachaProgramId = new PublicKey(idl.address)
const U64_MAX = (1n << 64n) - 1n
const startupPublicOperatorPath = clean(
  process.env.NEXT_PUBLIC_GACHA_OPERATOR_PATH,
)
const startupServerOperatorPath = clean(process.env.GACHA_OPERATOR_PATH)
if (
  startupPublicOperatorPath &&
  startupServerOperatorPath &&
  startupPublicOperatorPath !== startupServerOperatorPath
) {
  throw new Error(
    'GACHA_OPERATOR_PATH and NEXT_PUBLIC_GACHA_OPERATOR_PATH select different operator keypairs.',
  )
}
const startupOperatorPath =
  startupPublicOperatorPath || startupServerOperatorPath
if (startupOperatorPath) {
  // Next reloads this module during a build. Preserve the captured value under
  // a server-only name so later evaluations can still derive the same PDA.
  process.env.GACHA_OPERATOR_PATH = startupOperatorPath
}
// Next 16 collects every NEXT_PUBLIC_* entry. Consume the requested bootstrap
// name before Next can copy this local path into the browser bundle.
delete process.env.NEXT_PUBLIC_GACHA_OPERATOR_PATH

function clean(value) {
  return value?.trim() ?? ''
}

function operatorPath(value) {
  if (value === '~') return homedir()
  if (value.startsWith('~/')) return join(homedir(), value.slice(2))
  return isAbsolute(value) ? value : resolve(value)
}

function readOperatorPublicKey(pathValue) {
  const path = operatorPath(pathValue)
  let contents
  try {
    contents = readFileSync(path, 'utf8')
  } catch (error) {
    throw new Error(
      `Could not read NEXT_PUBLIC_GACHA_OPERATOR_PATH at ${path}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    )
  }
  let bytes
  try {
    bytes = JSON.parse(contents)
  } catch {
    throw new Error(
      'NEXT_PUBLIC_GACHA_OPERATOR_PATH does not contain valid JSON.',
    )
  }
  if (
    !Array.isArray(bytes) ||
    bytes.length !== 64 ||
    bytes.some((byte) => !Number.isInteger(byte) || byte < 0 || byte > 255)
  ) {
    throw new Error(
      'NEXT_PUBLIC_GACHA_OPERATOR_PATH must contain a Solana CLI 64-byte keypair JSON array.',
    )
  }
  try {
    return Keypair.fromSecretKey(Uint8Array.from(bytes)).publicKey
  } catch {
    throw new Error(
      'NEXT_PUBLIC_GACHA_OPERATOR_PATH does not contain a valid Solana keypair.',
    )
  }
}

function parseOperatorPublicKey(value) {
  try {
    return new PublicKey(value)
  } catch {
    throw new Error(
      'NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY is not a valid public key.',
    )
  }
}

function parseNonce(value) {
  if (!/^(0|[1-9]\d*)$/.test(value)) {
    throw new Error('NEXT_PUBLIC_GACHA_NONCE must be an unsigned integer.')
  }
  const nonce = BigInt(value)
  if (nonce > U64_MAX) {
    throw new Error('NEXT_PUBLIC_GACHA_NONCE must fit in u64.')
  }
  return nonce
}

function parseNonceList(value) {
  let list = value.trim()
  if (list.startsWith('[') && list.endsWith(']')) {
    list = list.slice(1, -1)
  }
  const nonces = list.split(',').map((token) => parseNonce(token.trim()))
  if (new Set(nonces.map(String)).size !== nonces.length) {
    throw new Error('NEXT_PUBLIC_GACHA_NONCE must not repeat a nonce.')
  }
  return nonces
}

export function resolveGachaBootstrap(env = process.env) {
  const publicConfig = clean(env.NEXT_PUBLIC_GACHA_CONFIG)
  const serverConfig = clean(env.GACHA_CONFIG)
  const publicPath = clean(env.NEXT_PUBLIC_GACHA_OPERATOR_PATH)
  const serverPath = clean(env.GACHA_OPERATOR_PATH)
  const operatorPublicKey = clean(
    env.NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY,
  )
  const nonceValue = clean(env.NEXT_PUBLIC_GACHA_NONCE)

  if (publicPath && serverPath && publicPath !== serverPath) {
    throw new Error(
      'GACHA_OPERATOR_PATH and NEXT_PUBLIC_GACHA_OPERATOR_PATH select different operator keypairs.',
    )
  }
  const path = publicPath || serverPath
  if (path && operatorPublicKey) {
    throw new Error(
      'NEXT_PUBLIC_GACHA_OPERATOR_PATH and NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY cannot both be set.',
    )
  }
  const hasOperator = Boolean(path || operatorPublicKey)

  if (publicConfig && serverConfig && publicConfig !== serverConfig) {
    throw new Error(
      'GACHA_CONFIG and NEXT_PUBLIC_GACHA_CONFIG select different gacha configs.',
    )
  }

  const explicitConfig = publicConfig || serverConfig
  if (explicitConfig) {
    try {
      new PublicKey(explicitConfig)
    } catch {
      throw new Error('Configured gacha config is not a valid public key.')
    }
  }

  if (hasOperator && !nonceValue) {
    throw new Error(
      'NEXT_PUBLIC_GACHA_NONCE is required with an operator path or public key.',
    )
  }
  if (!hasOperator && nonceValue && !explicitConfig) {
    throw new Error(
      'NEXT_PUBLIC_GACHA_OPERATOR_PATH, NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY, or an explicit gacha config is required with NEXT_PUBLIC_GACHA_NONCE.',
    )
  }
  const nonces = nonceValue ? parseNonceList(nonceValue) : null

  if (explicitConfig && nonces && nonces.length > 1) {
    throw new Error(
      'An explicit gacha config is only supported with a single NEXT_PUBLIC_GACHA_NONCE.',
    )
  }

  let derivedConfigs = []
  let operator = ''
  if (hasOperator) {
    const operatorKey = path
      ? readOperatorPublicKey(path)
      : parseOperatorPublicKey(operatorPublicKey)
    operator = operatorKey.toBase58()
    derivedConfigs = nonces.map((nonce) => {
      const nonceSeed = Buffer.alloc(8)
      nonceSeed.writeBigUInt64LE(nonce)
      return PublicKey.findProgramAddressSync(
        [Buffer.from('config'), operatorKey.toBuffer(), nonceSeed],
        gachaProgramId,
      )[0].toBase58()
    })
  }

  if (
    explicitConfig &&
    derivedConfigs.length &&
    explicitConfig !== derivedConfigs[0]
  ) {
    throw new Error(
      'Explicit gacha config does not match the configured operator and NEXT_PUBLIC_GACHA_NONCE.',
    )
  }

  const configs = derivedConfigs.length
    ? derivedConfigs
    : explicitConfig
      ? [explicitConfig]
      : []
  const nonceStrings = nonces?.map((nonce) => nonce.toString()) ?? ['0']

  return {
    config: configs[0] ?? '',
    nonce: nonceStrings[0],
    configs,
    nonces: configs.length ? nonceStrings : [],
    operator,
  }
}

const gachaBootstrap = resolveGachaBootstrap({
  ...process.env,
  NEXT_PUBLIC_GACHA_OPERATOR_PATH: startupOperatorPath,
})

const nextConfig = {
  env: {
    // Only public derivation results are exposed. The keypair path and secret
    // bytes are consumed here and are never included in the browser bundle.
    NEXT_PUBLIC_GACHA_CONFIG: gachaBootstrap.config,
    NEXT_PUBLIC_GACHA_NONCE: gachaBootstrap.nonce,
    NEXT_PUBLIC_GACHA_CONFIGS: JSON.stringify(gachaBootstrap.configs),
    NEXT_PUBLIC_GACHA_NONCES: JSON.stringify(gachaBootstrap.nonces),
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  async redirects() {
    return [
      {
        source: '/collections',
        destination: '/packs',
        permanent: true,
      },
    ]
  },
  images: {
    unoptimized: true,
  },
}

export default nextConfig
