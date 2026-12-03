import type { Metadata } from 'next'
import { GachaView } from '@/components/gacha/gacha-view'
import {
  createNftGachaProgram,
  fetchBucketLen,
  fetchConfig,
  resolveTenants,
  TIER_COMMON,
} from '@/lib/nft-gacha/program'
import {
  gachaConfigView,
  type GachaConfigViews,
} from '@/lib/gacha-config-view'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Open Beyblade Packs',
  description:
    'Enter the stadium and open packs containing authentic Beyblades with verifiable on-chain randomness.',
}

async function loadInitialConfigViews(): Promise<GachaConfigViews> {
  const program = createNftGachaProgram()
  const results = await Promise.allSettled(
    resolveTenants().map(async ({ ref }) => {
      const [config, commonLen] = await Promise.all([
        fetchConfig(program, ref.config),
        fetchBucketLen(TIER_COMMON, ref),
      ])
      return [ref.config.toBase58(), gachaConfigView(config, commonLen)] as const
    }),
  )

  return Object.fromEntries(
    results.flatMap((result) =>
      result.status === 'fulfilled' ? [result.value] : [],
    ),
  )
}

export default async function GachaPage({
  searchParams,
}: {
  searchParams: Promise<{ pack?: string | string[] }>
}) {
  const [{ pack }, initialConfigViews] = await Promise.all([
    searchParams,
    loadInitialConfigViews(),
  ])
  return (
    <GachaView
      initialPackId={Array.isArray(pack) ? pack[0] : pack}
      initialConfigViews={initialConfigViews}
    />
  )
}
