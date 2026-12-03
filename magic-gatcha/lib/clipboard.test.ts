import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyTextToClipboard } from '@/lib/clipboard'

function stubDocument(copyResult: boolean) {
  const children: unknown[] = []
  const textarea = {
    value: '',
    readOnly: false,
    style: {} as Record<string, string>,
    setAttribute: vi.fn(),
    select: vi.fn(),
    setSelectionRange: vi.fn(),
    remove: vi.fn(() => children.splice(children.indexOf(textarea), 1)),
  }
  const execCommand = vi.fn().mockReturnValue(copyResult)
  vi.stubGlobal('document', {
    body: {
      children,
      appendChild: vi.fn((element: unknown) => children.push(element)),
    },
    createElement: vi.fn().mockReturnValue(textarea),
    execCommand,
  })
  return { children, execCommand, textarea }
}

describe('copyTextToClipboard', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('uses the Clipboard API when the write succeeds', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })

    await copyTextToClipboard('https://junglefun.io/gacha?r=code')

    expect(writeText).toHaveBeenCalledWith('https://junglefun.io/gacha?r=code')
  })

  it('falls back to a temporary selection when the Clipboard API rejects', async () => {
    vi.stubGlobal('navigator', {
      clipboard: {
        writeText: vi.fn().mockRejectedValue(new Error('NotAllowedError')),
      },
    })
    const { children, execCommand, textarea } = stubDocument(true)

    await copyTextToClipboard('referral link')

    expect(textarea.value).toBe('referral link')
    expect(execCommand).toHaveBeenCalledWith('copy')
    expect(children).toHaveLength(0)
  })

  it('reports failure when neither clipboard path succeeds', async () => {
    vi.stubGlobal('navigator', {
      clipboard: {
        writeText: vi.fn().mockRejectedValue(new Error('NotAllowedError')),
      },
    })
    const { children } = stubDocument(false)

    await expect(copyTextToClipboard('referral link')).rejects.toThrow(
      'browser refused',
    )
    expect(children).toHaveLength(0)
  })
})
