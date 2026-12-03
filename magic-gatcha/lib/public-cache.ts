export const PUBLIC_COLLECTION_CACHE_SECONDS = 86_400
const PUBLIC_COLLECTION_STALE_SECONDS = 604_800

const sharedCacheDirective =
  `public, max-age=${PUBLIC_COLLECTION_CACHE_SECONDS}, ` +
  `stale-while-revalidate=${PUBLIC_COLLECTION_STALE_SECONDS}, ` +
  `stale-if-error=${PUBLIC_COLLECTION_STALE_SECONDS}`

export const PUBLIC_COLLECTION_CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=0, must-revalidate',
  'CDN-Cache-Control': sharedCacheDirective,
  'Vercel-CDN-Cache-Control': sharedCacheDirective,
} as const
