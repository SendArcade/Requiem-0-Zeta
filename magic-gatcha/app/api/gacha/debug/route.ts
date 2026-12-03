import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const MAX_EVENT_LENGTH = 80
const MAX_DETAIL_KEYS = 24
const MAX_DETAIL_VALUE_LENGTH = 240

function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null
  const cleaned = value.replace(/[\r\n\t]/g, ' ').trim()
  return cleaned ? cleaned.slice(0, maxLength) : null
}

function redactText(value: string): string {
  return value.replace(
    /([?&](?:api[_-]?key|key|token|auth|authorization)=)[^&\s]+/gi,
    '$1<redacted>',
  )
}

function cleanDetailText(key: string, value: unknown): string | null {
  const cleaned = cleanText(value, MAX_DETAIL_VALUE_LENGTH)
  if (!cleaned) return null
  const redacted = redactText(cleaned)
  if (!/(?:rpc|url|endpoint)/i.test(key)) return redacted

  try {
    const url = new URL(redacted)
    url.username = ''
    url.password = ''
    url.search = ''
    url.hash = ''
    return url.toString()
  } catch {
    return redacted
  }
}

function cleanDetails(value: unknown): Record<string, string | number | boolean | null> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}

  return Object.fromEntries(
    Object.entries(value)
      .slice(0, MAX_DETAIL_KEYS)
      .flatMap(([key, detail]) => {
        const cleanKey = cleanText(key, 60)
        if (!cleanKey) return []
        if (
          typeof detail === 'number' ||
          typeof detail === 'boolean' ||
          detail === null
        ) {
          return [[cleanKey, detail]]
        }
        const cleanValue = cleanDetailText(cleanKey, detail)
        return cleanValue === null ? [] : [[cleanKey, cleanValue]]
      }),
  )
}

export async function POST(request: Request) {
  if (process.env.NODE_ENV !== 'development') {
    return new NextResponse(null, { status: 404 })
  }

  try {
    const body = (await request.json()) as { event?: unknown; details?: unknown }
    const event = cleanText(body.event, MAX_EVENT_LENGTH)
    if (!event) return NextResponse.json({ error: 'Missing event' }, { status: 400 })

    console.info(`[gacha-client] ${event}`, cleanDetails(body.details))
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    console.warn('[gacha-client] invalid trace payload', {
      error: error instanceof Error ? error.message : String(error),
    })
    return NextResponse.json({ error: 'Invalid trace payload' }, { status: 400 })
  }
}
