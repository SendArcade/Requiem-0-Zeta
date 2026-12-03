import { describe, expect, it, vi } from 'vitest'
import {
  canNativeShareImage,
  copyPngToClipboard,
  openXComposer,
  shouldUseNativeImageShare,
  tryNativeImageShare,
  X_COMPOSER_URL,
} from '@/lib/win-share'

const blob = new Blob(['png'], { type: 'image/png' })
const file = { name: 'beyblade-win.png', type: 'image/png' } as File

describe('native win-card sharing', () => {
  it('shares only the generated image file when supported', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    const canShare = vi.fn().mockReturnValue(true)

    expect(canNativeShareImage({ share, canShare }, file)).toBe(true)
    await expect(tryNativeImageShare({ share, canShare }, file)).resolves.toBe(
      'shared',
    )
    expect(share).toHaveBeenCalledWith({ files: [file] })
    expect(share.mock.calls[0][0]).not.toHaveProperty('text')
    expect(share.mock.calls[0][0]).not.toHaveProperty('url')
  })

  it('reports unavailable when file sharing is unsupported', async () => {
    const share = vi.fn()

    expect(canNativeShareImage({ share, canShare: () => false }, file)).toBe(false)
    await expect(
      tryNativeImageShare({ share, canShare: () => false }, file),
    ).resolves.toBe('unavailable')
    expect(share).not.toHaveBeenCalled()
  })

  it('uses the clipboard fallback on macOS even when native file sharing is advertised', async () => {
    const share = vi.fn()
    const target = {
      share,
      canShare: () => true,
      maxTouchPoints: 0,
      userAgentData: { platform: 'macOS' },
    }

    expect(canNativeShareImage(target, file)).toBe(true)
    expect(shouldUseNativeImageShare(target, file)).toBe(false)
    await expect(tryNativeImageShare(target, file)).resolves.toBe('unavailable')
    expect(share).not.toHaveBeenCalled()
  })

  it('keeps native file sharing on touch-first Apple devices', () => {
    const target = {
      share: vi.fn(),
      canShare: () => true,
      maxTouchPoints: 5,
      userAgent: 'Mozilla/5.0 (Macintosh; CPU OS 18_0 like Mac OS X)',
    }

    expect(shouldUseNativeImageShare(target, file)).toBe(true)
  })

  it('requires canShare so file support is verified', async () => {
    const share = vi.fn()

    expect(canNativeShareImage({ share }, file)).toBe(false)
    await expect(tryNativeImageShare({ share }, file)).resolves.toBe('unavailable')
    expect(share).not.toHaveBeenCalled()
  })

  it('treats a dismissed share sheet as cancellation', async () => {
    const share = vi.fn().mockRejectedValue({ name: 'AbortError' })
    const target = { share, canShare: () => true }

    await expect(tryNativeImageShare(target, file)).resolves.toBe('cancelled')
  })

  it('falls back when the native share rejects the image', async () => {
    const share = vi.fn().mockRejectedValue(new Error('Share failed'))
    const target = { share, canShare: () => true }

    await expect(tryNativeImageShare(target, file)).resolves.toBe('unavailable')
  })
})

describe('win-card clipboard sharing', () => {
  it('copies only the generated PNG image', async () => {
    const item = {} as ClipboardItem
    const createItem = vi.fn().mockReturnValue(item)
    const write = vi.fn().mockResolvedValue(undefined)

    await expect(
      copyPngToClipboard({ clipboard: { write } }, blob, createItem),
    ).resolves.toBe('copied')
    expect(createItem).toHaveBeenCalledWith({ 'image/png': blob })
    expect(write).toHaveBeenCalledWith([item])
  })

  it('reports unavailable when image clipboard access is missing', async () => {
    await expect(
      copyPngToClipboard({}, blob, null),
    ).resolves.toBe('unavailable')
  })

  it('reports unavailable when the clipboard rejects the image', async () => {
    const write = vi.fn().mockRejectedValue(new Error('NotAllowedError'))
    const createItem = vi.fn().mockReturnValue({} as ClipboardItem)

    await expect(
      copyPngToClipboard({ clipboard: { write } }, blob, createItem),
    ).resolves.toBe('unavailable')
  })

  it('opens an empty X composer without text or URL parameters', () => {
    const popup = { opener: {} } as unknown as Window
    const open = vi.fn().mockReturnValue(popup)

    expect(openXComposer({ open })).toBe(true)
    expect(open).toHaveBeenCalledWith(X_COMPOSER_URL, '_blank')
    expect(X_COMPOSER_URL).toBe('https://x.com/intent/post')
    expect(popup.opener).toBeNull()
  })

  it('reports a blocked X popup', () => {
    expect(openXComposer({ open: vi.fn().mockReturnValue(null) })).toBe(false)
  })
})
