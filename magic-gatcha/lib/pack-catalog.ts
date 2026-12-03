export interface PackPresentation {
  id: string
  tenantIndex: number
  name: string
  description: readonly string[]
  /** One-line subtitle shown under the pack title on /gacha. */
  tagline: string
  image: string
  animation: string
}

export const PACK_PRESENTATIONS: readonly PackPresentation[] = [
  {
    id: 'booster-pack',
    tenantIndex: 1,
    name: 'BX-00 Cobalt Drake Pack',
    description: [
      'Enter the Xtreme Stadium.',
      'Rip open a booster pack to unbox rare blades, ratchets, and metal-coated bits.',
      'Will you pull a Legendary Cobalt Drake?',
    ],
    tagline: 'Rare Beyblade X Booster Edition with competition-grade parts.',
    image: '/brand/packs/bx-00-cobalt-drake.webp',
    animation: '/gacha/animations/five-years-waiting.mp4',
  },
  {
    id: 'anniversary-pack',
    tenantIndex: 0,
    name: 'CX-13 Bahamut Blitz Pack',
    description: [
      'Enter the Xtreme Stadium.',
      'Open a pack to unbox authentic Beyblade X starters, custom ratchets, and high-performance bits.',
      'Will you pull a Legendary Bahamut Blitz?',
    ],
    tagline: 'Official Beyblade X Starter Pack with BK1-50I ratchet and bit.',
    image: '/brand/packs/cx-13-bahamut-blitz.webp',
    animation: '/gacha/animations/junglefun-waiting.mp4',
  },
] as const

export const DEFAULT_PACK_PRESENTATION = PACK_PRESENTATIONS[1]

export function packPresentationForTenant(
  tenantIndex: number,
): PackPresentation {
  const presentationIndex = tenantIndex % PACK_PRESENTATIONS.length
  return (
    PACK_PRESENTATIONS.find(
      (presentation) => presentation.tenantIndex === presentationIndex,
    ) ?? PACK_PRESENTATIONS[0]
  )
}

export function packIndexFromId(
  id: string | null | undefined,
  tenantCount: number,
): number {
  const match = PACK_PRESENTATIONS.find((pack) => pack.id === id)
  return match && match.tenantIndex < tenantCount ? match.tenantIndex : 0
}
