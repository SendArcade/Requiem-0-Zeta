export const X_COMPOSER_URL = 'https://x.com/intent/post'

export interface NativeImageShareTarget {
  share?: (data: ShareData) => Promise<void>
  canShare?: (data: ShareData) => boolean
  maxTouchPoints?: number
  userAgent?: string
  userAgentData?: {
    platform?: string
  }
}

export interface ImageClipboardTarget {
  clipboard?: {
    write?: (items: ClipboardItem[]) => Promise<void>
  }
}

export type NativeImageShareResult = 'shared' | 'cancelled' | 'unavailable'
export type ImageClipboardResult = 'copied' | 'unavailable'
export type ClipboardItemFactory = (
  items: Record<string, Blob>,
) => ClipboardItem

export function canNativeShareImage(
  target: NativeImageShareTarget,
  file: File,
): boolean {
  if (!target.share || !target.canShare) return false

  try {
    return target.canShare({ files: [file] })
  } catch {
    return false
  }
}

export function shouldUseNativeImageShare(
  target: NativeImageShareTarget,
  file: File,
): boolean {
  const platform = target.userAgentData?.platform ?? target.userAgent ?? ''
  const isMacOs = /mac/i.test(platform) && (target.maxTouchPoints ?? 0) < 2
  return !isMacOs && canNativeShareImage(target, file)
}

export async function tryNativeImageShare(
  target: NativeImageShareTarget,
  file: File,
): Promise<NativeImageShareResult> {
  if (!shouldUseNativeImageShare(target, file)) return 'unavailable'

  try {
    await target.share?.({ files: [file] })
    return 'shared'
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'name' in error &&
      error.name === 'AbortError'
    ) {
      return 'cancelled'
    }
    return 'unavailable'
  }
}

export async function copyPngToClipboard(
  target: ImageClipboardTarget,
  blob: Blob,
  createItem: ClipboardItemFactory | null =
    typeof ClipboardItem === 'undefined'
      ? null
      : (items) => new ClipboardItem(items),
): Promise<ImageClipboardResult> {
  if (!target.clipboard?.write || !createItem) return 'unavailable'

  try {
    await target.clipboard.write([
      createItem({ 'image/png': blob }),
    ])
    return 'copied'
  } catch {
    return 'unavailable'
  }
}

export function openXComposer(target: Pick<Window, 'open'>): boolean {
  try {
    const popup = target.open(X_COMPOSER_URL, '_blank')
    if (!popup) return false
    try {
      popup.opener = null
    } catch {
      // The composer still opened even if the browser protects this property.
    }
    return true
  } catch {
    return false
  }
}
