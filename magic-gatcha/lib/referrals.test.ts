import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Keypair, PublicKey } from '@solana/web3.js'
import {
  decodeReferralCode,
  encodeReferralCode,
  referralUrl,
  resolveReferrerForRip,
  storeReferrerFromSearch,
  REFERRAL_STORAGE_KEY,
} from '@/lib/referrals'
import type { GachaConfigRef } from '@/lib/nft-gacha/program'

// The vitest env pins NEXT_PUBLIC_GACHA_CONFIGS to this single tenant.
const ACTIVE_CONFIG = new PublicKey('GACHAwq4s6Htz8WnCNQGZJT5CrdscojDyiNwY725A6Nk')

const REFS: GachaConfigRef[] = [
  { config: ACTIVE_CONFIG },
  { config: Keypair.generate().publicKey },
]

function stubWindow() {
  const store = new Map<string, string>()
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    },
  })
  return store
}

describe('referral codes', () => {
  it('round-trips referrer and config for every tenant index', () => {
    const referrer = Keypair.generate().publicKey
    for (const ref of REFS) {
      const code = encodeReferralCode(referrer, ref.config, REFS)
      expect(code).toHaveLength(44)
      expect(code).toMatch(/^[A-Za-z0-9_-]+$/)
      const decoded = decodeReferralCode(code!, REFS)
      expect(decoded?.referrer.equals(referrer)).toBe(true)
      expect(decoded?.config.equals(ref.config)).toBe(true)
    }
  })

  it('treats a missing config as the default referral tenant', () => {
    const referrer = Keypair.generate().publicKey
    const code = encodeReferralCode(referrer, null, REFS)
    expect(decodeReferralCode(code!, REFS)?.config.equals(REFS[0].config)).toBe(
      true,
    )
  })

  it('refuses to encode a config outside the tenant list', () => {
    const referrer = Keypair.generate().publicKey
    expect(
      encodeReferralCode(referrer, Keypair.generate().publicKey, REFS),
    ).toBeNull()
  })

  it('rejects malformed codes', () => {
    const referrer = Keypair.generate().publicKey
    const code = encodeReferralCode(referrer, ACTIVE_CONFIG, REFS)!
    expect(decodeReferralCode('not base64url!!', REFS)).toBeNull()
    expect(decodeReferralCode(code.slice(0, 20), REFS)).toBeNull()
    // Tenant index beyond the configured list.
    const outOfRange = Buffer.from([9, ...referrer.toBytes()])
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')
    expect(decodeReferralCode(outOfRange, REFS)).toBeNull()
  })
})

describe('referralUrl', () => {
  it('emits a single short r parameter for a known config', () => {
    const referrer = Keypair.generate().publicKey
    const url = new URL(referralUrl('https://monke.fun/', referrer, ACTIVE_CONFIG))
    expect(url.pathname).toBe('/gacha')
    expect([...url.searchParams.keys()]).toEqual(['r'])
    expect(url.searchParams.get('r')).toHaveLength(44)
  })

  it('falls back to the legacy form for an unknown config', () => {
    const referrer = Keypair.generate().publicKey
    const foreignConfig = Keypair.generate().publicKey
    const url = new URL(referralUrl('https://monke.fun', referrer, foreignConfig))
    expect(url.searchParams.get('ref')).toBe(referrer.toBase58())
    expect(url.searchParams.get('config')).toBe(foreignConfig.toBase58())
  })
})

describe('storeReferrerFromSearch', () => {
  beforeEach(() => {
    stubWindow()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const storageKey = `${REFERRAL_STORAGE_KEY}.${ACTIVE_CONFIG.toBase58()}`

  it('accepts a short r link and stores the referrer under the link config', () => {
    const referrer = Keypair.generate().publicKey
    const code = encodeReferralCode(referrer, ACTIVE_CONFIG, [
      { config: ACTIVE_CONFIG },
    ])!
    const saved = storeReferrerFromSearch(`?r=${code}`, null, ACTIVE_CONFIG)
    expect(saved?.equals(referrer)).toBe(true)
    expect(window.localStorage.getItem(storageKey)).toBe(referrer.toBase58())
  })

  it('still accepts a legacy ref/config link', () => {
    const referrer = Keypair.generate().publicKey
    const saved = storeReferrerFromSearch(
      `?ref=${referrer.toBase58()}&config=${ACTIVE_CONFIG.toBase58()}`,
      null,
      ACTIVE_CONFIG,
    )
    expect(saved?.equals(referrer)).toBe(true)
    expect(window.localStorage.getItem(storageKey)).toBe(referrer.toBase58())
  })

  it('drops self-referrals from short links', () => {
    const referrer = Keypair.generate().publicKey
    const code = encodeReferralCode(referrer, ACTIVE_CONFIG, [
      { config: ACTIVE_CONFIG },
    ])!
    const saved = storeReferrerFromSearch(`?r=${code}`, referrer, ACTIVE_CONFIG)
    expect(saved).toBeNull()
    expect(window.localStorage.getItem(storageKey)).toBeNull()
  })

  it('resolves the URL directly at rip time before mount storage runs', () => {
    const referrer = Keypair.generate().publicKey
    const recipient = Keypair.generate().publicKey
    const code = encodeReferralCode(referrer, ACTIVE_CONFIG, [
      { config: ACTIVE_CONFIG },
    ])!

    expect(window.localStorage.getItem(storageKey)).toBeNull()
    expect(
      resolveReferrerForRip(`?r=${code}`, recipient, ACTIVE_CONFIG)?.equals(
        referrer,
      ),
    ).toBe(true)
    expect(window.localStorage.getItem(storageKey)).toBe(referrer.toBase58())
  })

  it('falls back to the stored referrer after the URL is removed', () => {
    const referrer = Keypair.generate().publicKey
    const recipient = Keypair.generate().publicKey
    window.localStorage.setItem(storageKey, referrer.toBase58())

    expect(
      resolveReferrerForRip('', recipient, ACTIVE_CONFIG)?.equals(referrer),
    ).toBe(true)
  })
})
