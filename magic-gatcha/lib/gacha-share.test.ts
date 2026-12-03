import { describe, expect, it } from 'vitest'
import {
  shareCardLowerLayout,
  winShareFilename,
} from '@/lib/gacha-share'

describe('gacha win sharing', () => {
  it('creates a safe, recognizable PNG filename', () => {
    expect(winShareFilename('SMB #1234 / Legendary')).toBe(
      'beyblade-smb-1234-legendary-win.png',
    )
  })

  it('moves and scales the lower card cluster below wrapped names', () => {
    expect(shareCardLowerLayout(1, 65)).toEqual({
      lastNameBaseline: 238,
      collectionY: 280,
      packY: 330,
      packHeight: 270,
      tierY: 482,
    })

    const wrapped = shareCardLowerLayout(2, 51)
    expect(wrapped).toEqual({
      lastNameBaseline: 289,
      collectionY: 331,
      packY: 381,
      packHeight: 219,
      tierY: 508,
    })
    expect(wrapped.collectionY).toBeGreaterThan(wrapped.lastNameBaseline)
    expect(wrapped.packY + wrapped.packHeight).toBeLessThanOrEqual(600)
  })

  it('shrinks the pack below a wrapped collection name', () => {
    const singleLineCollection = shareCardLowerLayout(2, 51, 1)
    const wrappedCollection = shareCardLowerLayout(2, 51, 2)

    expect(wrappedCollection).toEqual({
      lastNameBaseline: 289,
      collectionY: 331,
      packY: 413,
      packHeight: 187,
      tierY: 524,
    })
    expect(wrappedCollection.packY).toBeGreaterThan(singleLineCollection.packY)
    expect(wrappedCollection.packHeight).toBeLessThan(singleLineCollection.packHeight)
    expect(wrappedCollection.packY + wrappedCollection.packHeight).toBe(600)
  })

  it('moves the pack up when the collection is omitted', () => {
    expect(shareCardLowerLayout(1, 65, 0, false)).toEqual({
      lastNameBaseline: 238,
      collectionY: 280,
      packY: 280,
      packHeight: 270,
      tierY: 432,
    })
  })
})
