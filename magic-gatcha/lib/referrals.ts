import { Buffer } from 'buffer'
import { PublicKey } from '@solana/web3.js'
import { resolveConfigRefs, type GachaConfigRef } from '@/lib/nft-gacha/program'

export const REFERRAL_STORAGE_KEY = 'beyoracle.referrer'
export const LEGACY_REFERRAL_STORAGE_KEY = 'monkepond.referrer'

function referralStorageKey(config?: PublicKey | string | null) {
  if (!config) return REFERRAL_STORAGE_KEY
  const value = typeof config === 'string' ? config : config.toBase58()
  return `${REFERRAL_STORAGE_KEY}.${value}`
}

function legacyReferralStorageKey(config?: PublicKey | string | null) {
  if (!config) return LEGACY_REFERRAL_STORAGE_KEY
  const value = typeof config === 'string' ? config : config.toBase58()
  return `${LEGACY_REFERRAL_STORAGE_KEY}.${value}`
}

function parsePublicKey(value: string | null | undefined): PublicKey | null {
  if (!value) return null
  try {
    return new PublicKey(value)
  } catch {
    return null
  }
}

function samePublicKey(a: PublicKey | string | null | undefined, b: PublicKey) {
  if (!a) return false
  return (typeof a === 'string' ? a : a.toBase58()) === b.toBase58()
}

function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

function fromBase64Url(value: string): Buffer | null {
  // Buffer's base64 parser silently skips invalid characters, so reject them
  // up front to keep the length check meaningful.
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null
  return Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64')
}

/**
 * Packs `[tenant index (1 byte)][referrer pubkey (32 bytes)]` as base64url —
 * a fixed 44-character code. The tenant index points into the build-time
 * config list, which is what keeps the link short: the 44-char config PDA
 * never travels. A `null` config means the default referral tenant (index 0).
 * Returns `null` when the config isn't in `refs`.
 */
export function encodeReferralCode(
  referrer: PublicKey,
  config: PublicKey | null,
  refs: GachaConfigRef[],
): string | null {
  const index = config ? refs.findIndex((ref) => ref.config.equals(config)) : 0
  if (index < 0 || index > 255 || !refs[index]) return null
  return toBase64Url(new Uint8Array([index, ...referrer.toBytes()]))
}

/** Reverse of {@link encodeReferralCode}; `null` on any malformed input. */
export function decodeReferralCode(
  value: string,
  refs: GachaConfigRef[],
): { referrer: PublicKey; config: PublicKey } | null {
  const bytes = fromBase64Url(value)
  if (!bytes || bytes.length !== 33) return null
  const config = refs[bytes[0]]?.config
  if (!config) return null
  try {
    return { referrer: new PublicKey(bytes.subarray(1)), config }
  } catch {
    return null
  }
}

export function referralUrl(
  origin: string,
  referrer: PublicKey | string,
  config?: PublicKey | string | null,
) {
  const base = origin.replace(/\/$/, '')
  const referrerKey =
    typeof referrer === 'string' ? parsePublicKey(referrer) : referrer
  const configKey =
    typeof config === 'string' ? parsePublicKey(config) : config ?? null
  const code = referrerKey
    ? encodeReferralCode(referrerKey, configKey, resolveConfigRefs())
    : null
  if (code) return `${base}/gacha?r=${code}`

  // Long legacy form, kept for configs outside the build-time tenant list.
  const ref = typeof referrer === 'string' ? referrer : referrer.toBase58()
  const params = new URLSearchParams({ ref })
  if (config) {
    params.set('config', typeof config === 'string' ? config : config.toBase58())
  }
  return `${base}/gacha?${params.toString()}`
}

export function readStoredReferrer(
  currentWallet?: PublicKey | string | null,
  config?: PublicKey | string | null,
): PublicKey | null {
  if (typeof window === 'undefined') return null
  const storageKey = referralStorageKey(config)
  const legacyKey = legacyReferralStorageKey(config)
  const referrer =
    parsePublicKey(window.localStorage.getItem(storageKey)) ??
    parsePublicKey(window.localStorage.getItem(legacyKey))
  if (!referrer) {
    window.localStorage.removeItem(storageKey)
    window.localStorage.removeItem(legacyKey)
    return null
  }
  if (samePublicKey(currentWallet, referrer)) {
    window.localStorage.removeItem(storageKey)
    window.localStorage.removeItem(legacyKey)
    return null
  }
  return referrer
}

export function storeReferrerFromSearch(
  search: string,
  currentWallet?: PublicKey | string | null,
  activeConfig?: PublicKey | string | null,
): PublicKey | null {
  if (typeof window === 'undefined') return null
  const params = new URLSearchParams(search)

  let referrer: PublicKey
  let linkConfig: PublicKey | null
  const code = params.get('r')
  const decoded = code ? decodeReferralCode(code, resolveConfigRefs()) : null
  if (decoded) {
    referrer = decoded.referrer
    linkConfig = decoded.config
  } else {
    // Legacy `ref`/`config` links keep working alongside the short `r` code.
    const rawReferrer = params.get('ref')
    if (!rawReferrer) return readStoredReferrer(currentWallet, activeConfig)
    const parsedReferrer = parsePublicKey(rawReferrer)
    if (!parsedReferrer) return null
    referrer = parsedReferrer

    const rawConfig = params.get('config')
    linkConfig = rawConfig ? parsePublicKey(rawConfig) : null
    if (rawConfig && !linkConfig) return null
  }

  const storageKey = referralStorageKey(linkConfig)
  if (samePublicKey(currentWallet, referrer)) {
    window.localStorage.removeItem(storageKey)
    return null
  }
  window.localStorage.setItem(storageKey, referrer.toBase58())

  const activeScope = activeConfig
    ? typeof activeConfig === 'string'
      ? activeConfig
      : activeConfig.toBase58()
    : null
  return (linkConfig?.toBase58() ?? null) === activeScope ? referrer : null
}

/**
 * Resolves the referrer immediately before a rip is built.
 *
 * Re-reading the current URL closes the timing gap where a user can start a
 * rip before the mount effect has persisted the referral to local storage.
 * When the URL has no referral for the active config, the stored value remains
 * the fallback.
 */
export function resolveReferrerForRip(
  search: string,
  currentWallet: PublicKey | string,
  activeConfig: PublicKey | string,
): PublicKey | null {
  return (
    storeReferrerFromSearch(search, currentWallet, activeConfig) ??
    readStoredReferrer(currentWallet, activeConfig)
  )
}
