import type { GachaResult } from '@/lib/gacha'

const TENSOR_BASE_URL = 'https://www.tensor.trade'
const TENSOR_SLUG_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/
const SOLANA_ADDRESS_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

const TENSOR_COLLECTION_SLUGS: Record<string, string> = {
  'solana-monkey-business': 'solana_monkey_business',
  'smb-gen3': 'smb_gen3',
}

export function tensorCollectionUrl(slug: string): string {
  const tensorSlug = TENSOR_COLLECTION_SLUGS[slug] ?? slug
  return `${TENSOR_BASE_URL}/trade/${encodeURIComponent(tensorSlug)}`
}

export function tensorItemUrl(mint: string): string {
  return `${TENSOR_BASE_URL}/item/${mint}`
}

export function tensorUrlForResult(
  result: Pick<GachaResult, 'collection' | 'mint'>,
): string | null {
  const tensorSlug = (
    result.collection?.tensorSlug ?? (
      result.collection ? TENSOR_COLLECTION_SLUGS[result.collection.slug] : undefined
    )
  )?.trim()
  if (tensorSlug && TENSOR_SLUG_PATTERN.test(tensorSlug)) {
    return `${TENSOR_BASE_URL}/trade/${encodeURIComponent(tensorSlug)}`
  }

  const mint = result.mint.trim()
  if (!SOLANA_ADDRESS_PATTERN.test(mint)) return null
  return tensorItemUrl(mint)
}
