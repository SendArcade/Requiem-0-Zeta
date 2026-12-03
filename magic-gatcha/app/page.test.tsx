import { afterEach, describe, expect, it } from 'vitest'
import PacksPage from '@/app/packs/page'
import HomePage from '@/app/page'

const originalLandingPageOnly = process.env.LANDING_PAGE_ONLY

afterEach(() => {
  if (originalLandingPageOnly === undefined) {
    delete process.env.LANDING_PAGE_ONLY
  } else {
    process.env.LANDING_PAGE_ONLY = originalLandingPageOnly
  }
})

describe('home page', () => {
  it('serves the packs page by default', () => {
    delete process.env.LANDING_PAGE_ONLY

    expect(HomePage().type).toBe(PacksPage)
  })

  it('serves the replenishment landing page when enabled', () => {
    process.env.LANDING_PAGE_ONLY = 'true'

    expect(HomePage().type).toBe('main')
  })
})
