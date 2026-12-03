import { Buffer } from 'node:buffer'
import { describe, expect, it } from 'vitest'

import {
  decodeMetaplexMetadata,
  jsonStringField,
  resolveMetadataImage,
} from './nft-metadata'

function borshString(value: string): Buffer {
  const bytes = Buffer.from(value)
  const length = Buffer.alloc(4)
  length.writeUInt32LE(bytes.length)
  return Buffer.concat([length, bytes])
}

describe('NFT metadata normalization', () => {
  it('decodes the shared Metaplex identity fields', () => {
    const data = Buffer.concat([
      Buffer.from([4]),
      Buffer.alloc(32),
      Buffer.alloc(32),
      borshString(' On-chain name\0'),
      borshString(' NFT\0'),
      borshString('https://metadata.example/nft.json\0'),
    ])

    expect(decodeMetaplexMetadata(data)).toMatchObject({
      name: 'On-chain name',
      symbol: 'NFT',
      uri: 'https://metadata.example/nft.json',
    })
  })

  it('trims hydrated JSON identity and resolves relative media', () => {
    expect(jsonStringField({ name: ' Hydrated name ' }, 'name'))
      .toBe('Hydrated name')
    expect(resolveMetadataImage(
      '../images/nft.png',
      'https://metadata.example/items/nft.json',
    )).toBe(
      '/api/image-proxy?url=' +
      encodeURIComponent('https://metadata.example/images/nft.png'),
    )
  })
})
