import { describe, expect, it } from 'vitest'

import {
  inventorySnapshotRequest,
  mergeRecoveredInventoryMetadata,
  needsInventoryMetadataHydration,
} from './inventory-cache'

describe('inventorySnapshotRequest', () => {
  it('uses the shared cache on ordinary page loads', () => {
    expect(inventorySnapshotRequest('config-key', false, 123)).toEqual({
      url: '/api/inventory/snapshot?config=config-key',
    })
  })

  it('cache-busts explicit refreshes after inventory mutations', () => {
    expect(inventorySnapshotRequest('config-key', true, 123)).toEqual({
      url: '/api/inventory/snapshot?config=config-key&refresh=123',
      init: { cache: 'no-store' },
    })
  })
})

describe('mergeRecoveredInventoryMetadata', () => {
  it('merges only a recovered image into richer backend metadata', () => {
    expect(mergeRecoveredInventoryMetadata({
      mint: {
        name: 'Backend name',
        symbol: 'BACK',
        uri: 'https://backend.example/metadata.json',
        image: null,
      },
    }, {
      mint: {
        name: 'Hydrated name',
        symbol: 'HYDR',
        uri: 'https://hydrated.example/metadata.json',
        image: 'https://hydrated.example/image.png',
      },
    })).toEqual({
      mint: {
        name: 'Backend name',
        symbol: 'BACK',
        uri: 'https://backend.example/metadata.json',
        image: 'https://hydrated.example/image.png',
      },
    })
  })

  it('replaces stale display fields with live recovery data', () => {
    expect(mergeRecoveredInventoryMetadata({
      mint: {
        name: 'Stale name',
        symbol: 'STALE',
        image: '/stale.png',
        cacheStatus: 'STALE',
      },
    }, {
      mint: {
        name: 'Live name',
        symbol: 'LIVE',
        image: '/live.png',
      },
    })).toEqual({
      mint: {
        name: 'Live name',
        symbol: 'LIVE',
        image: '/live.png',
        cacheStatus: 'STALE',
      },
    })
  })
})

describe('needsInventoryMetadataHydration', () => {
  it('hydrates absent and image-null metadata entries', () => {
    expect(needsInventoryMetadataHydration(undefined)).toBe(true)
    expect(needsInventoryMetadataHydration(null)).toBe(true)
    expect(needsInventoryMetadataHydration({ image: null })).toBe(true)
    expect(needsInventoryMetadataHydration({ image: '' })).toBe(true)
  })

  it('keeps entries that already have an image', () => {
    expect(needsInventoryMetadataHydration({ image: '/cached.png' })).toBe(false)
  })

  it('hydrates stale entries even when they still have a cached image', () => {
    expect(needsInventoryMetadataHydration({
      image: '/cached.png',
      cacheStatus: 'STALE',
    })).toBe(true)
  })
})
