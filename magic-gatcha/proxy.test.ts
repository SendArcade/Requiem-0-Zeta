import { afterEach, describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import {
  getRedirectUrl,
  unstable_doesMiddlewareMatch,
} from 'next/experimental/testing/server'
import { config, proxy } from '@/proxy'

const originalLandingPageOnly = process.env.LANDING_PAGE_ONLY

afterEach(() => {
  if (originalLandingPageOnly === undefined) {
    delete process.env.LANDING_PAGE_ONLY
  } else {
    process.env.LANDING_PAGE_ONLY = originalLandingPageOnly
  }
})

describe('landing-page-only proxy', () => {
  it.each([
    '/collections',
    '/gacha',
    '/inventory',
    '/trade/monkes',
    '/future-page',
  ])(
    'matches application page %s',
    (url) => {
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true)
    },
  )

  it.each(['/', '/api/gacha/recent', '/_next/static/app.js', '/brand/logo-gold.svg'])(
    'does not match public path %s',
    (url) => {
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false)
    },
  )

  it('redirects matched pages to the landing page when enabled', () => {
    process.env.LANDING_PAGE_ONLY = 'true'

    const response = proxy(new NextRequest('https://jungle.fun/gacha?ref=monke'))

    expect(response.status).toBe(307)
    expect(getRedirectUrl(response)).toBe('https://jungle.fun/')
  })

  it('allows matched pages when disabled', () => {
    process.env.LANDING_PAGE_ONLY = 'false'

    const response = proxy(new NextRequest('https://jungle.fun/gacha'))

    expect(response.headers.get('x-middleware-next')).toBe('1')
    expect(getRedirectUrl(response)).toBeNull()
  })
})
