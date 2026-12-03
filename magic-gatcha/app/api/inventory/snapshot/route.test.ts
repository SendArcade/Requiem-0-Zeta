import {
  Keypair,
  PublicKey,
  SystemProgram,
  type AccountInfo,
} from '@solana/web3.js'
import { describe, expect, it } from 'vitest'

import { decodeBucket } from './decode-bucket'

const LEGACY_BUCKET_DISC = Buffer.from('gachabkt')
const TENANT_BUCKET_DISC = Buffer.from('gachabk2')

function bucketAccount(
  discriminator: Buffer,
  tier: number,
  cap: number,
  mints: PublicKey[],
  entrySize: 32 | 64,
): AccountInfo<Buffer> {
  const data = Buffer.alloc(17 + cap * entrySize)
  discriminator.copy(data, 0)
  data[8] = tier
  data.writeUInt32LE(cap, 9)
  data.writeUInt32LE(mints.length, 13)
  mints.forEach((mint, index) => {
    mint.toBuffer().copy(data, 17 + index * entrySize)
    if (entrySize === 64) {
      Keypair.generate().publicKey.toBuffer().copy(data, 49 + index * entrySize)
    }
  })
  return {
    data,
    executable: false,
    lamports: 1,
    owner: SystemProgram.programId,
    rentEpoch: 0,
  }
}

describe('decodeBucket', () => {
  it('preserves legacy 32-byte mint entries', () => {
    const address = Keypair.generate().publicKey
    const mints = [Keypair.generate().publicKey, Keypair.generate().publicKey]

    const decoded = decodeBucket(
      0,
      address,
      bucketAccount(LEGACY_BUCKET_DISC, 0, 3, mints, 32),
    )

    expect(decoded).toMatchObject({
      tier: 0,
      address: address.toBase58(),
      exists: true,
      valid: true,
      cap: 3,
      len: 2,
      mints: mints.map((mint) => mint.toBase58()),
    })
  })

  it('reads only the mint from each 64-byte tenant entry', () => {
    const mints = [Keypair.generate().publicKey, Keypair.generate().publicKey]

    const decoded = decodeBucket(
      1,
      Keypair.generate().publicKey,
      bucketAccount(TENANT_BUCKET_DISC, 1, 2, mints, 64),
    )

    expect(decoded.valid).toBe(true)
    expect(decoded.mints).toEqual(mints.map((mint) => mint.toBase58()))
  })

  it.each([
    ['legacy', LEGACY_BUCKET_DISC, 32],
    ['tenant', TENANT_BUCKET_DISC, 64],
  ] as const)('rejects malformed %s bucket headers', (_, discriminator, entrySize) => {
    const account = bucketAccount(discriminator, 2, 1, [], entrySize)
    account.data.writeUInt32LE(2, 13)

    const decoded = decodeBucket(2, Keypair.generate().publicKey, account)

    expect(decoded).toMatchObject({
      valid: false,
      cap: 1,
      len: 2,
      mints: [],
      error: 'Bucket header exceeds readable account data.',
    })
  })
})
