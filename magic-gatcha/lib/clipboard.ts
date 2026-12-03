export async function copyTextToClipboard(text: string): Promise<void> {
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.clipboard?.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text)
      return
    } catch {
      // Safari can expose the Clipboard API while rejecting the write. Fall
      // through to the selection-based copy path while handling the same click.
    }
  }

  if (typeof document === 'undefined' || !document.body) {
    throw new Error('Clipboard access is unavailable.')
  }

  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.readOnly = true
  textarea.setAttribute('aria-hidden', 'true')
  textarea.style.position = 'fixed'
  textarea.style.inset = '0 auto auto -9999px'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  textarea.setSelectionRange(0, text.length)

  try {
    if (!document.execCommand('copy')) {
      throw new Error('The browser refused the clipboard write.')
    }
  } finally {
    textarea.remove()
  }
}
