'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import useSWRInfinite from 'swr/infinite'
import { Filter, LayoutGrid, Grid2x2, Grid3x3, RefreshCw } from 'lucide-react'
import { fetcher } from '@/lib/client'
import { cn } from '@/lib/utils'
import { tensorCollectionUrl, tensorItemUrl } from '@/lib/tensor'
import { CollectionHeader } from './collection-header'
import { FiltersPanel, type FilterState } from './filters-panel'
import { TradeSidebar } from './trade-sidebar'
import { NftCard } from './nft-card'
import { ItemModal } from './item-modal'
import type { CollectionDetail, ItemsResponse, NftItem } from '@/lib/types'

const PAGE_SIZE = 24

export function TradeView({
  detail,
  initialItems,
}: {
  detail: CollectionDetail
  initialItems?: ItemsResponse
}) {
  const [filters, setFilters] = useState<FilterState>({
    onlyListed: false,
    minPrice: '',
    maxPrice: '',
    traits: {},
  })
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<'price-asc' | 'price-desc' | 'rank'>('price-asc')
  const [active, setActive] = useState<NftItem | null>(null)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [cols, setCols] = useState(6)
  const [showFilters, setShowFilters] = useState(true)
  const collectionTensorUrl = tensorCollectionUrl(detail.slug)

  const getKey = (index: number, prev: ItemsResponse | null) => {
    if (prev && !prev.hasMore) return null
    return `/api/collection/${detail.slug}/items?page=${index + 1}&limit=${PAGE_SIZE}`
  }

  const fallbackData = useMemo(
    () => (initialItems ? [initialItems] : undefined),
    [initialItems],
  )

  const { data, size, setSize, isValidating, mutate, error } = useSWRInfinite<ItemsResponse>(
    getKey,
    fetcher,
    {
      dedupingInterval: 3_600_000,
      fallbackData,
      revalidateFirstPage: false,
      revalidateIfStale: false,
      revalidateOnMount: fallbackData ? false : undefined,
      revalidateOnFocus: false,
      shouldRetryOnError: false,
    },
  )

  const hasMore = data ? data[data.length - 1]?.hasMore : true
  const hasActiveFilters = useMemo(
    () =>
      filters.onlyListed ||
      !!filters.minPrice ||
      !!filters.maxPrice ||
      Object.keys(filters.traits).length > 0 ||
      !!search.trim(),
    [filters, search],
  )
  const canAutoLoadMore = hasMore && !hasActiveFilters && !error
  const isLoadingMore = !!data && canAutoLoadMore && size > data.length && isValidating

  const sortedItems = useMemo(() => {
    const query = search.toLowerCase()
    const min = parseFloat(filters.minPrice)
    const max = parseFloat(filters.maxPrice)
    const traitKeys = Object.keys(filters.traits)

    return (data ?? []).flatMap((page) => {
      let list = page.items
      if (filters.onlyListed) list = list.filter((item) => item.listed)
      if (query) {
        list = list.filter((item) => item.name.toLowerCase().includes(query))
      }
      if (!Number.isNaN(min)) list = list.filter((item) => item.price >= min)
      if (!Number.isNaN(max)) list = list.filter((item) => item.price <= max)
      if (traitKeys.length) {
        list = list.filter((item) =>
          traitKeys.every((trait) =>
            item.attributes.some(
              (attribute) =>
                attribute.trait_type === trait &&
                filters.traits[trait].has(String(attribute.value)),
            ),
          ),
        )
      }

      const sorted = [...list]
      if (sort === 'price-asc') {
        sorted.sort((a, b) => listedPrice(a) - listedPrice(b))
      } else if (sort === 'price-desc') {
        sorted.sort((a, b) => listedPrice(b) - listedPrice(a))
      } else {
        sorted.sort((a, b) => a.rank - b.rank)
      }
      return sorted
    })
  }, [data, search, filters, sort])

  // Infinite scroll sentinel.
  const sentinel = useRef<HTMLDivElement>(null)
  const canAutoLoadMoreRef = useRef(canAutoLoadMore)
  const pageFetchPendingRef = useRef(false)
  const loadMoreArmedRef = useRef(true)

  useEffect(() => {
    canAutoLoadMoreRef.current = canAutoLoadMore
    if (canAutoLoadMore) loadMoreArmedRef.current = true
  }, [canAutoLoadMore])

  useEffect(() => {
    pageFetchPendingRef.current = !!data && size > data.length && !error
  }, [data, error, size])

  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry.isIntersecting) {
          loadMoreArmedRef.current = true
          return
        }
        if (
          !loadMoreArmedRef.current ||
          !canAutoLoadMoreRef.current ||
          pageFetchPendingRef.current
        ) {
          return
        }
        loadMoreArmedRef.current = false
        pageFetchPendingRef.current = true
        setSize((s) => s + 1)
      },
      { rootMargin: '320px 0px' },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [setSize])

  const refresh = useCallback(async () => {
    setIsRefreshing(true)
    try {
      await mutate()
    } finally {
      setIsRefreshing(false)
    }
  }, [mutate])

  const colClass =
    cols === 4
      ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
      : cols === 6
        ? 'grid-cols-3 sm:grid-cols-4 lg:grid-cols-6'
        : 'grid-cols-4 sm:grid-cols-6 lg:grid-cols-8'

  return (
    <div className="flex">
      {/* Left trade + filters column */}
      <aside className="hidden w-72 shrink-0 flex-col border-r border-border lg:flex">
        <TradeSidebar
          detail={detail}
          tensorCollectionUrl={collectionTensorUrl}
        />
        {showFilters && (
          <div className="flex-1 overflow-y-auto px-3 pb-8">
            <FiltersPanel detail={detail} filters={filters} onChange={setFilters} />
          </div>
        )}
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <CollectionHeader detail={detail} />

        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
          <button
            type="button"
            onClick={() => setShowFilters((s) => !s)}
            className="flex items-center gap-1 rounded border border-border bg-secondary px-2 py-1.5 text-xs text-foreground"
          >
            <Filter className="h-3.5 w-3.5" /> Filters
          </button>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search NFTs by name"
            placeholder="Search NFTs by name"
            className="h-10 min-w-40 flex-1 rounded border border-border bg-input px-3 text-base text-foreground outline-none focus:border-accent lg:h-8 lg:text-xs"
          />
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setCols(4)}
              aria-label="Large grid"
              className={cn('rounded p-1.5', cols === 4 ? 'text-accent' : 'text-muted-foreground')}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCols(6)}
              aria-label="Medium grid"
              className={cn('rounded p-1.5', cols === 6 ? 'text-accent' : 'text-muted-foreground')}
            >
              <Grid2x2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCols(8)}
              aria-label="Small grid"
              className={cn('rounded p-1.5', cols === 8 ? 'text-accent' : 'text-muted-foreground')}
            >
              <Grid3x3 className="h-4 w-4" />
            </button>
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
            aria-label="Sort NFTs"
            className="h-10 rounded border border-border bg-input px-2 text-base text-foreground outline-none lg:h-8 lg:text-xs"
          >
            <option value="price-asc">price (low to high)</option>
            <option value="price-desc">price (high to low)</option>
            <option value="rank">rarity rank</option>
          </select>
          <button
            type="button"
            onClick={refresh}
            aria-label="Refresh"
            className="rounded p-1.5 text-muted-foreground hover:text-foreground"
          >
            <RefreshCw className={cn('h-4 w-4', isRefreshing && 'animate-spin')} />
          </button>
        </div>

        <div className="p-3">
          {error && (
            <div
              role="alert"
              className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm"
            >
              <span>NFT data is temporarily unavailable. Some items may be missing.</span>
              <button
                type="button"
                onClick={refresh}
                disabled={isRefreshing}
                className="rounded-md border border-border bg-background px-3 py-2 font-semibold hover:bg-secondary disabled:opacity-60"
              >
                {isRefreshing ? 'Retrying…' : 'Retry'}
              </button>
            </div>
          )}
          {!data && error ? (
            <div className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
              No collection items could be loaded yet.
            </div>
          ) : !data ? (
            <div className={cn('grid gap-2', colClass)}>
              {Array.from({ length: 18 }).map((_, i) => (
                <div key={i} className="aspect-square animate-pulse rounded-lg bg-muted" />
              ))}
            </div>
          ) : (
            <div className={cn('grid gap-2', colClass)}>
              {sortedItems.map((item) => (
                <NftCard
                  key={item.id}
                  item={item}
                  fallbackImage={detail.image}
                  onOpen={setActive}
                  tensorUrl={tensorItemUrl(item.id)}
                />
              ))}
            </div>
          )}
          <div ref={sentinel} className="flex h-16 items-center justify-center">
            <p
              aria-hidden={!isLoadingMore}
              className={cn(
                'text-xs text-muted-foreground transition-opacity',
                isLoadingMore ? 'opacity-100' : 'opacity-0',
              )}
            >
              Loading more…
            </p>
          </div>
        </div>
      </div>

      <ItemModal
        item={active}
        onClose={() => setActive(null)}
        tensorUrl={active ? tensorItemUrl(active.id) : ''}
      />
    </div>
  )
}

function listedPrice(i: NftItem) {
  return i.listed ? i.price : Number.POSITIVE_INFINITY
}
