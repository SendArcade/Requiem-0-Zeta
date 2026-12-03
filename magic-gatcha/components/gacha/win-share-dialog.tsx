'use client'

import { useEffect, useMemo, useState } from 'react'
import { Download, Loader2, Share2, X } from 'lucide-react'
import type { GachaResult } from '@/lib/gacha'
import { createWinShareCard, winShareFilename } from '@/lib/gacha-share'
import {
  copyPngToClipboard,
  openXComposer,
  shouldUseNativeImageShare,
  tryNativeImageShare,
} from '@/lib/win-share'
import { useToast } from '@/components/toast'

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1_000)
}

export function WinShareDialog({
  result,
  packImage,
  onClose,
}: {
  result: GachaResult
  packImage: string
  onClose: () => void
}) {
  const toast = useToast()
  const [blob, setBlob] = useState<Blob | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sharing, setSharing] = useState(false)
  const filename = useMemo(() => winShareFilename(result.nft.name), [result.nft.name])
  const nativeShareSupported = useMemo(() => {
    if (!blob || typeof navigator === 'undefined') return false
    const file = new File([blob], filename, { type: 'image/png' })
    return shouldUseNativeImageShare(navigator, file)
  }, [blob, filename])
  const shareButtonLabel = nativeShareSupported ? 'Share image' : 'Copy image & open X'
  const sharingButtonLabel = nativeShareSupported ? 'Sharing…' : 'Opening X…'

  useEffect(() => {
    let active = true
    let nextPreviewUrl: string | null = null
    void createWinShareCard(result, { packImage })
      .then((nextBlob) => {
        if (!active) return
        nextPreviewUrl = URL.createObjectURL(nextBlob)
        setBlob(nextBlob)
        setPreviewUrl(nextPreviewUrl)
      })
      .catch((reason: unknown) => {
        if (!active) return
        setError(reason instanceof Error ? reason.message : 'Could not generate the share card.')
      })

    return () => {
      active = false
      if (nextPreviewUrl) URL.revokeObjectURL(nextPreviewUrl)
    }
  }, [packImage, result])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const download = () => {
    if (!blob) return
    downloadBlob(blob, filename)
    toast({ kind: 'success', message: 'Win card downloaded.' })
  }

  const share = async () => {
    if (!blob || sharing) return
    setSharing(true)

    try {
      const file = new File([blob], filename, { type: 'image/png' })
      if (shouldUseNativeImageShare(navigator, file)) {
        const nativeOutcome = await tryNativeImageShare(navigator, file)
        if (nativeOutcome === 'shared') {
          toast({ kind: 'success', message: 'Win card shared.' })
          return
        }
        if (nativeOutcome === 'cancelled') return
      }

      const copyResult = copyPngToClipboard(navigator, blob)
      const composerOpened = openXComposer(window)
      const outcome = await copyResult

      if (outcome === 'unavailable') {
        downloadBlob(blob, filename)
        toast({
          kind: 'info',
          message: composerOpened
            ? 'The image could not be copied, so it was downloaded. Upload it in X.'
            : 'The image was downloaded. Open X and upload it to share your win.',
        })
        return
      }
      toast({
        kind: composerOpened ? 'success' : 'info',
        message: composerOpened
          ? 'Image copied. Paste it into the X composer.'
          : 'Image copied. Your browser blocked X, so open it and paste the image.',
      })
    } catch {
      downloadBlob(blob, filename)
      toast({
        kind: 'info',
        message: 'The win card could not be attached, so it was downloaded instead.',
      })
    } finally {
      setSharing(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-win-title"
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 sm:p-6"
    >
      <button
        type="button"
        aria-label="Close share dialog"
        onClick={onClose}
        className="absolute inset-0 bg-background/85 backdrop-blur-md"
      />
      <div className="relative z-10 w-full max-w-3xl rounded-2xl border border-border bg-card p-4 shadow-2xl sm:p-5">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
              Your pull, ready to post
            </p>
            <h2 id="share-win-title" className="mt-1 text-xl font-bold text-foreground">
              Share your win
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full border border-border p-2 text-muted-foreground transition hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl border border-border bg-background">
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt={`Share card for ${result.nft.name}`}
              className="h-full w-full object-contain"
            />
          ) : error ? (
            <p role="alert" className="max-w-sm px-6 text-center text-sm text-sell">
              {error}
            </p>
          ) : (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Creating your card…
            </div>
          )}
        </div>

        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          {nativeShareSupported
            ? 'Choose X from your device share sheet to post the image.'
            : 'The win card will be copied to your clipboard. Paste it into the X composer that opens. If image copying is unavailable, the PNG downloads instead.'}
        </p>

        <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]">
          <button
            type="button"
            onClick={share}
            disabled={!blob || sharing}
            className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-bold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            {sharing ? <Loader2 className="size-4 animate-spin" /> : <Share2 className="size-4" />}
            {sharing ? sharingButtonLabel : shareButtonLabel}
          </button>
          <button
            type="button"
            onClick={download}
            disabled={!blob}
            className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-border px-5 py-3 text-sm font-bold text-foreground transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <Download className="size-4" />
            Download PNG
          </button>
        </div>
      </div>
    </div>
  )
}
