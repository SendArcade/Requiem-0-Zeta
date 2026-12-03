import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import {
  OwnedNftCard,
  PackPrizesContent,
} from '@/components/profile/profile-view'

const prize = {
  id: 'mint-address',
  name: 'Monke #1234',
  image: 'https://example.com/monke.png',
  price: 1.2,
  listed: false,
  rank: 42,
  owner: 'wallet-address',
  compressed: false,
  attributes: [],
  collectionSlug: 'gacha-prizes',
  collectionName: 'Pack Prizes',
  shareCollection: null,
  gachaBuyback: {
    value: 0.85,
    referencePrice: 1,
    buybackPct: 85,
    tier: 3,
    config: 'config-address',
    lastDelivered: 1_755_000_000,
    expiresAt: 4_000_000_000,
    status: 'available' as const,
  },
}

describe('profile prize card', () => {
  it('renders the buyback action visibly outside the image hover area', () => {
    const html = renderToStaticMarkup(
      <OwnedNftCard
        item={prize}
        buybackBusy={false}
        buybackError={null}
        onBuyback={vi.fn()}
        onShare={vi.fn()}
      />,
    )

    const imageEnd = html.indexOf('</a>')
    const buybackButton = html.indexOf(
      'aria-label="Accept 0.85 SOL buyback for Monke #1234"',
    )

    expect(imageEnd).toBeGreaterThan(-1)
    expect(buybackButton).toBeGreaterThan(imageEnd)
    expect(html).toContain('Buyback · 0.85 SOL')
    expect(html).not.toContain('opacity-0')
  })

  it('replaces an expired buyback action with a clear status tag', () => {
    const html = renderToStaticMarkup(
      <OwnedNftCard
        item={{
          ...prize,
          gachaBuyback: {
            ...prize.gachaBuyback,
            status: 'expired',
          },
        }}
        buybackBusy={false}
        buybackError={null}
        onBuyback={vi.fn()}
        onShare={vi.fn()}
      />,
    )

    expect(html).toContain('Buyback window expired')
    expect(html).not.toContain('aria-label="Accept 0.85 SOL buyback')
    expect(html).not.toContain('Discounted buyback 85%')
    expect(html).toContain('Share Win')
  })

  it('shows active and expired prizes together without a section availability tag', () => {
    const html = renderToStaticMarkup(
      <PackPrizesContent
        items={[
          prize,
          {
            ...prize,
            id: 'expired-mint-address',
            name: 'Monke #5678',
            gachaBuyback: {
              ...prize.gachaBuyback,
              status: 'expired',
            },
          },
        ]}
        buybackMint={null}
        buybackErrors={{}}
        onBuyback={vi.fn()}
        onShare={vi.fn()}
      />,
    )

    expect(html).toContain('2 held by this wallet')
    expect(html).toContain('Monke #1234')
    expect(html).toContain('Monke #5678')
    expect(html).toContain('Buyback · 0.85 SOL')
    expect(html).toContain('Buyback window expired')
    expect(html).not.toContain('Buyback available')
  })
})
