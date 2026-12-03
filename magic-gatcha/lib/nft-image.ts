export type NftImageVariant = 'thumb' | 'card' | 'reveal' | 'large'

const MANAGED_IMAGE_PATH = /^\/v1\/images\/([0-9a-f]{64})\/(?:thumb|card|reveal|large)$/

function managedImageUrl(value: string): { url: URL; relative: boolean } | null {
  const relative = value.startsWith('/')
  try {
    const url = new URL(value, 'https://nft-image.invalid')
    return MANAGED_IMAGE_PATH.test(url.pathname) ? { url, relative } : null
  } catch {
    return null
  }
}

export function nftImageVariantUrl(
  value: string,
  variant: NftImageVariant,
): string {
  const managed = managedImageUrl(value)
  if (!managed) return value
  managed.url.pathname = managed.url.pathname.replace(
    MANAGED_IMAGE_PATH,
    `/v1/images/$1/${variant}`,
  )
  return managed.relative
    ? `${managed.url.pathname}${managed.url.search}${managed.url.hash}`
    : managed.url.toString()
}

export function nftImageSrcSet(value: string): string | undefined {
  if (!managedImageUrl(value)) return undefined
  return [
    `${nftImageVariantUrl(value, 'thumb')} 128w`,
    `${nftImageVariantUrl(value, 'card')} 512w`,
    `${nftImageVariantUrl(value, 'large')} 1024w`,
  ].join(', ')
}

export async function preloadNftImage(
  value: string | null | undefined,
  variant: NftImageVariant = 'reveal',
): Promise<void> {
  if (!value || typeof Image === 'undefined') return
  const image = new Image()
  image.decoding = 'async'
  image.src = nftImageVariantUrl(value, variant)
  if (typeof image.decode !== 'function') return
  try {
    await image.decode()
  } catch {
    // The visible image retains its normal error/fallback behavior.
  }
}
