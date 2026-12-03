// Verified Solana collections.
// `baseFloor` seeds the deterministic on-chain-data-derived pricing model.
// The NFT data RPC does not expose live marketplace listings, so floor/volume figures
// are derived deterministically from each collection's real supply + a seed.
// `supply` is the real, fixed mint count (NFT data RPC does not return a reliable
// full-collection count cheaply, so we store the known supply here).

export interface CollectionDef {
  slug: string
  name: string
  address: string
  baseFloor: number // in SOL
  supply: number
  image?: string
  symbol?: string
  twitter?: string
  website?: string
  verified?: boolean
  homeFeatured?: boolean // show on the home page trending table
  raritySlug?: string
  tensorSlug?: string
  metadataAliases?: string[]
}

export const COLLECTIONS: CollectionDef[] = [
  {
    slug: 'mad-lads',
    name: 'Mad Lads',
    address: 'J1S9H3QjnRtBbbuD4HjPV6RpRhwuk4zKbxsnCHuTgh9w',
    baseFloor: 10.99,
    supply: 10000,
    twitter: 'MadLadsNFT',
    website: 'https://madlads.com',
    verified: true,
    homeFeatured: true,
    raritySlug: 'madlads',
  },
  {
    slug: 'solana-monkey-business',
    name: 'SMB Gen2',
    address: 'SMBtHCCC6RYRutFEPb4gZqeBLUZbMNhRKaMKZZLHi7W',
    baseFloor: 16.29,
    supply: 4992,
    image: '/collections/smb-gen2.png',
    twitter: 'SolanaMBS',
    website: 'https://solanamonkey.business',
    verified: true,
    homeFeatured: true,
    raritySlug: 'smb',
    tensorSlug: 'solana_monkey_business',
    metadataAliases: ['Solana Monkey Business'],
  },
  {
    slug: 'smb-gen3',
    name: 'SMB Gen3',
    address: '8Rt3Ayqth4DAiPnW9MDFi63TiQJHmohfTWLMQFHi4KZH',
    baseFloor: 3.24,
    supply: 15000,
    symbol: 'smb_gen3',
    twitter: 'SolanaMBS',
    website: 'https://solanamonkey.business',
    verified: true,
    homeFeatured: true,
    tensorSlug: 'smb_gen3',
  },
  {
    slug: 'degods',
    name: 'DeGods',
    address: '6XxjKYFbcndh2gDcsUrmZgVEsoDxXMnfsaGY6fpTJzNr',
    baseFloor: 4.9,
    supply: 10000,
    twitter: 'DeGodsNFT',
    website: 'https://degods.com',
    verified: true,
    raritySlug: 'degods',
  },
  {
    slug: 'y00ts',
    name: 'y00ts',
    address: '4mKSoDDqApmF1DqXvVTSL6tu2zixrSSNjqMxUnwvVzy2',
    baseFloor: 1.5,
    supply: 15000,
    twitter: 'y00tsNFT',
    website: 'https://y00ts.com',
    verified: true,
    raritySlug: 'y00ts',
  },
  {
    slug: 'okay-bears',
    name: 'Okay Bears',
    address: '3saAedkM9o5g1u5DCqsuMZuC4GRqPB4TuMkvSsSVvGQ3',
    baseFloor: 12.4,
    supply: 10000,
    twitter: 'okay_bears',
    website: 'https://okaybears.com',
    verified: true,
    homeFeatured: true,
    raritySlug: 'okay_bears',
  },
  {
    slug: 'tensorians',
    name: 'Tensorians',
    address: '5PA96eCFHJSFPY9SWFeRJUHrpoNF5XZL6RrE1JADXhxf',
    baseFloor: 3.65,
    supply: 10000,
    twitter: 'tensor_hq',
    website: 'https://tensor.trade',
    verified: true,
    raritySlug: 'tensorians',
  },
  {
    slug: 'famous-fox-federation',
    name: 'Famous Fox Federation',
    address: 'BUjZjAS2vbbb65g7Z1Ca9ZRVYoJscURG5L3AkVvHP9ac',
    baseFloor: 7.1,
    supply: 7777,
    twitter: 'FamousFoxFed',
    website: 'https://famousfoxes.com',
    verified: true,
    homeFeatured: true,
  },
  {
    slug: 'degenerate-ape-academy',
    name: 'Degenerate Ape Academy',
    address: 'DSwfRF1jhhu6HpSuzaig1G19kzP73PfLZBPLofkw6fLD',
    baseFloor: 5.8,
    supply: 10000,
    twitter: 'DegenApeAcademy',
    website: 'https://degenape.academy',
    verified: true,
  },
]

export function getCollection(slug: string): CollectionDef | undefined {
  return COLLECTIONS.find((c) => c.slug === slug)
}

export function getCollectionByAddress(address: string): CollectionDef | undefined {
  return COLLECTIONS.find((c) => c.address === address)
}

export function getCollectionByName(name: string): CollectionDef | undefined {
  const normalized = name.trim().toLowerCase()
  return COLLECTIONS.find(
    (collection) =>
      collection.name.toLowerCase() === normalized ||
      collection.metadataAliases?.some(
        (alias) => alias.toLowerCase() === normalized,
      ),
  )
}

const VISIBLE_COLLECTION_SLUGS = new Set([
  'solana-monkey-business',
  'smb-gen3',
])

// Collections shown in the public browsing surfaces.
export const VISIBLE_COLLECTIONS: CollectionDef[] = COLLECTIONS.filter((c) =>
  VISIBLE_COLLECTION_SLUGS.has(c.slug),
)

export function getVisibleCollection(slug: string): CollectionDef | undefined {
  return VISIBLE_COLLECTIONS.find((c) => c.slug === slug)
}

export const HOME_COLLECTIONS: CollectionDef[] = VISIBLE_COLLECTIONS

export const SOL_RPC_ENDPOINT =
  process.env.NEXT_PUBLIC_SOL_RPC_ENDPOINT ??
  process.env.SOL_RPC_ENDPOINT ??
  'https://rpc.magicblock.app/devnet'
