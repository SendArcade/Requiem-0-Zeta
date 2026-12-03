export function inventorySnapshotRequest(
  config: string,
  force = false,
  now = Date.now(),
): { url: string; init?: RequestInit } {
  const params = new URLSearchParams({ config })
  if (!force) return { url: `/api/inventory/snapshot?${params.toString()}` }

  params.set('refresh', String(now))
  return {
    url: `/api/inventory/snapshot?${params.toString()}`,
    init: { cache: 'no-store' },
  }
}

export function needsInventoryMetadataHydration(
  metadata: { image?: string | null; cacheStatus?: string | null } | null | undefined,
): boolean {
  return !metadata?.image || metadata.cacheStatus === 'STALE'
}

export function mergeRecoveredInventoryMetadata<
  T extends { image?: string | null; cacheStatus?: string | null },
>(
  current: Record<string, T | null>,
  recovered: Record<string, T | null>,
): Record<string, T | null> {
  const merged = { ...current }
  for (const [mint, recovery] of Object.entries(recovered)) {
    if (!recovery) continue
    const existing = merged[mint]
    if (!existing) {
      merged[mint] = recovery
      continue
    }
    if (existing.cacheStatus === 'STALE') {
      const recoveredFields = Object.fromEntries(
        Object.entries(recovery).filter(([, value]) => value !== null && value !== undefined),
      ) as Partial<T>
      merged[mint] = {
        ...existing,
        ...recoveredFields,
        cacheStatus: existing.cacheStatus,
      }
      continue
    }
    merged[mint] = {
      ...existing,
      image: recovery.image || existing.image || null,
    }
  }
  return merged
}
