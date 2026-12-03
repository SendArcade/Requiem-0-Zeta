import { PublicKey, type AccountInfo } from '@solana/web3.js'

const BUCKET_LAYOUTS = [
  { discriminator: [103, 97, 99, 104, 97, 98, 107, 116], entrySize: 32 },
  { discriminator: [103, 97, 99, 104, 97, 98, 107, 50], entrySize: 64 },
] as const

type TierId = 0 | 1 | 2 | 3

interface BucketSnapshot {
  tier: TierId
  address: string
  exists: boolean
  valid: boolean
  cap: number
  len: number
  dataLength: number
  mints: string[]
  error?: string
}

function readU32Le(data: Uint8Array, offset: number): number {
  return (
    data[offset] |
    (data[offset + 1] << 8) |
    (data[offset + 2] << 16) |
    (data[offset + 3] << 24)
  ) >>> 0
}

export function decodeBucket(
  tier: TierId,
  address: PublicKey,
  account: AccountInfo<Buffer> | null,
): BucketSnapshot {
  if (!account) {
    return {
      tier,
      address: address.toBase58(),
      exists: false,
      valid: false,
      cap: 0,
      len: 0,
      dataLength: 0,
      mints: [],
    }
  }

  const data = account.data
  if (data.length < 17) {
    return {
      tier,
      address: address.toBase58(),
      exists: true,
      valid: false,
      cap: 0,
      len: 0,
      dataLength: data.length,
      mints: [],
      error: 'Account is too small to be an inventory bucket.',
    }
  }

  const layout = BUCKET_LAYOUTS.find(({ discriminator }) =>
    discriminator.every((byte, index) => data[index] === byte),
  )
  if (!layout || data[8] !== tier) {
    return {
      tier,
      address: address.toBase58(),
      exists: true,
      valid: false,
      cap: 0,
      len: 0,
      dataLength: data.length,
      mints: [],
      error: 'Bucket discriminator or tier does not match.',
    }
  }

  const cap = readU32Le(data, 9)
  const len = readU32Le(data, 13)
  const maxReadable = Math.max(
    0,
    Math.floor((data.length - 17) / layout.entrySize),
  )
  if (len > cap || cap > maxReadable) {
    return {
      tier,
      address: address.toBase58(),
      exists: true,
      valid: false,
      cap,
      len,
      dataLength: data.length,
      mints: [],
      error: 'Bucket header exceeds readable account data.',
    }
  }

  const mints = Array.from({ length: len }, (_, index) => {
    const start = 17 + index * layout.entrySize
    return new PublicKey(data.subarray(start, start + 32)).toBase58()
  })

  return {
    tier,
    address: address.toBase58(),
    exists: true,
    valid: true,
    cap,
    len,
    dataLength: data.length,
    mints,
  }
}
