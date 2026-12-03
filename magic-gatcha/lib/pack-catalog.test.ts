import { describe, expect, it } from 'vitest'
import {
  PACK_PRESENTATIONS,
  packIndexFromId,
  packPresentationForTenant,
} from '@/lib/pack-catalog'

describe('pack catalogue', () => {
  it('keeps the published pack copy associated with the correct pack', () => {
    expect(PACK_PRESENTATIONS[0].description).toEqual([
      'Enter the Xtreme Stadium.',
      'Rip open a booster pack to unbox rare blades, ratchets, and metal-coated bits.',
      'Will you pull a Legendary Cobalt Drake?',
    ])
    expect(PACK_PRESENTATIONS[1].description).toEqual([
      'Enter the Xtreme Stadium.',
      'Open a pack to unbox authentic Beyblade X starters, custom ratchets, and high-performance bits.',
      'Will you pull a Legendary Bahamut Blitz?',
    ])
    expect(PACK_PRESENTATIONS[0].tagline).toBe(
      'Rare Beyblade X Booster Edition with competition-grade parts.',
    )
    expect(PACK_PRESENTATIONS[1].tagline).toBe(
      'Official Beyblade X Starter Pack with BK1-50I ratchet and bit.',
    )
  })

  it('keeps each opening animation associated with the correct pack', () => {
    expect(PACK_PRESENTATIONS[0].animation).toBe(
      '/gacha/animations/five-years-waiting.mp4',
    )
    expect(PACK_PRESENTATIONS[1].animation).toBe(
      '/gacha/animations/junglefun-waiting.mp4',
    )
  })

  it('maps the live tenant order to the correct pack artwork', () => {
    expect(packPresentationForTenant(0)).toMatchObject({
      id: 'anniversary-pack',
      image: '/brand/packs/cx-13-bahamut-blitz.webp',
      animation: '/gacha/animations/junglefun-waiting.mp4',
    })
    expect(packPresentationForTenant(1)).toMatchObject({
      id: 'booster-pack',
      image: '/brand/packs/bx-00-cobalt-drake.webp',
      animation: '/gacha/animations/five-years-waiting.mp4',
    })
  })

  it('resolves a known pack when its tenant is configured', () => {
    expect(packIndexFromId('anniversary-pack', 2)).toBe(0)
    expect(packIndexFromId('booster-pack', 2)).toBe(1)
  })

  it('falls back to the first tenant for unavailable or unknown packs', () => {
    expect(packIndexFromId('booster-pack', 1)).toBe(0)
    expect(packIndexFromId('unknown', 2)).toBe(0)
    expect(packIndexFromId(undefined, 2)).toBe(0)
  })

  it('cycles artwork for additional tenant indexes', () => {
    expect(packPresentationForTenant(2).id).toBe('anniversary-pack')
  })
})
