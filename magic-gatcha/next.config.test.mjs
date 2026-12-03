import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Buffer } from 'node:buffer'
import { execFileSync } from 'node:child_process'
import { Keypair, PublicKey } from '@solana/web3.js'
import { afterEach, describe, expect, it } from 'vitest'
import nextConfig, { resolveGachaBootstrap } from './next.config.mjs'
import idl from './lib/nft-gacha/idl.json'

const temporaryDirectories = []

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

function writeKeypair(keypair = Keypair.generate()) {
  const directory = mkdtempSync(join(tmpdir(), 'gacha-operator-'))
  temporaryDirectories.push(directory)
  const path = join(directory, 'id.json')
  writeFileSync(path, JSON.stringify(Array.from(keypair.secretKey)))
  return { keypair, path }
}

describe('gacha environment bootstrap', () => {
  it('derives the tenant config from a CLI keypair path and u64 nonce', () => {
    const { keypair, path } = writeKeypair()
    const nonce = 42n
    const resolved = resolveGachaBootstrap({
      NEXT_PUBLIC_GACHA_OPERATOR_PATH: path,
      NEXT_PUBLIC_GACHA_NONCE: nonce.toString(),
    })
    const nonceSeed = Buffer.alloc(8)
    nonceSeed.writeBigUInt64LE(nonce)
    const expected = PublicKey.findProgramAddressSync(
      [Buffer.from('config'), keypair.publicKey.toBuffer(), nonceSeed],
      new PublicKey(idl.address),
    )[0]

    expect(resolved).toEqual({
      config: expected.toBase58(),
      nonce: nonce.toString(),
      configs: [expected.toBase58()],
      nonces: [nonce.toString()],
      operator: keypair.publicKey.toBase58(),
    })
  })

  it('derives the tenant config from an operator public key and u64 nonce', () => {
    const operator = Keypair.generate().publicKey
    const nonce = 42n
    const resolved = resolveGachaBootstrap({
      NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY: operator.toBase58(),
      NEXT_PUBLIC_GACHA_NONCE: nonce.toString(),
    })
    const nonceSeed = Buffer.alloc(8)
    nonceSeed.writeBigUInt64LE(nonce)
    const expected = PublicKey.findProgramAddressSync(
      [Buffer.from('config'), operator.toBuffer(), nonceSeed],
      new PublicKey(idl.address),
    )[0]

    expect(resolved).toEqual({
      config: expected.toBase58(),
      nonce: nonce.toString(),
      configs: [expected.toBase58()],
      nonces: [nonce.toString()],
      operator: operator.toBase58(),
    })
  })

  it('derives one config per nonce from a list-shaped NEXT_PUBLIC_GACHA_NONCE', () => {
    const operator = Keypair.generate().publicKey
    const derive = (nonce) => {
      const nonceSeed = Buffer.alloc(8)
      nonceSeed.writeBigUInt64LE(nonce)
      return PublicKey.findProgramAddressSync(
        [Buffer.from('config'), operator.toBuffer(), nonceSeed],
        new PublicKey(idl.address),
      )[0].toBase58()
    }

    for (const form of ['0,7', '[0,7]', ' [ 0 , 7 ] ']) {
      const resolved = resolveGachaBootstrap({
        NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY: operator.toBase58(),
        NEXT_PUBLIC_GACHA_NONCE: form,
      })
      expect(resolved).toEqual({
        config: derive(0n),
        nonce: '0',
        configs: [derive(0n), derive(7n)],
        nonces: ['0', '7'],
        operator: operator.toBase58(),
      })
    }
  })

  it('rejects duplicate nonces and explicit config with multiple nonces', () => {
    const operator = Keypair.generate().publicKey
    expect(() =>
      resolveGachaBootstrap({
        NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY: operator.toBase58(),
        NEXT_PUBLIC_GACHA_NONCE: '[1,1]',
      }),
    ).toThrow(/must not repeat/)
    expect(() =>
      resolveGachaBootstrap({
        NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY: operator.toBase58(),
        NEXT_PUBLIC_GACHA_NONCE: '[0,1]',
        NEXT_PUBLIC_GACHA_CONFIG: Keypair.generate().publicKey.toBase58(),
      }),
    ).toThrow(/only supported with a single/)
  })

  it('consumes the requested public path before Next can expose it', () => {
    const { keypair, path } = writeKeypair()
    const nonce = 9n
    const configUrl = new URL(
      `./next.config.mjs?operator-path-test=${Date.now()}`,
      import.meta.url,
    ).href
    const output = execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `const { default: config } = await import(${JSON.stringify(configUrl)});
         console.log(JSON.stringify({
           config: config.env.NEXT_PUBLIC_GACHA_CONFIG,
           publicPath: process.env.NEXT_PUBLIC_GACHA_OPERATOR_PATH ?? null,
           exposedPath: Object.values(config.env).includes(${JSON.stringify(path)}),
         }));`,
      ],
      {
        cwd: process.cwd(),
        encoding: 'utf8',
        env: {
          ...process.env,
          NEXT_PUBLIC_GACHA_OPERATOR_PATH: path,
          NEXT_PUBLIC_GACHA_NONCE: nonce.toString(),
          NEXT_PUBLIC_GACHA_CONFIG: '',
          GACHA_CONFIG: '',
        },
      },
    )
    const result = JSON.parse(output.trim())
    const nonceSeed = Buffer.alloc(8)
    nonceSeed.writeBigUInt64LE(nonce)
    const expected = PublicKey.findProgramAddressSync(
      [Buffer.from('config'), keypair.publicKey.toBuffer(), nonceSeed],
      new PublicKey(idl.address),
    )[0]

    expect(result).toEqual({
      config: expected.toBase58(),
      publicPath: null,
      exposedPath: false,
    })
    expect(nextConfig.env).not.toHaveProperty(
      'NEXT_PUBLIC_GACHA_OPERATOR_PATH',
    )
  })

  it('rejects missing or invalid nonces and malformed keypairs', () => {
    const { path } = writeKeypair()
    expect(() =>
      resolveGachaBootstrap({ NEXT_PUBLIC_GACHA_OPERATOR_PATH: path }),
    ).toThrow(/GACHA_NONCE is required/)
    expect(() =>
      resolveGachaBootstrap({
        NEXT_PUBLIC_GACHA_OPERATOR_PATH: path,
        NEXT_PUBLIC_GACHA_NONCE: '-1',
      }),
    ).toThrow(/unsigned integer/)
    expect(() =>
      resolveGachaBootstrap({
        NEXT_PUBLIC_GACHA_CONFIG: Keypair.generate().publicKey.toBase58(),
        NEXT_PUBLIC_GACHA_NONCE: 'invalid',
      }),
    ).toThrow(/unsigned integer/)
    expect(() =>
      resolveGachaBootstrap({
        NEXT_PUBLIC_GACHA_OPERATOR_PATH: path,
        NEXT_PUBLIC_GACHA_NONCE: (1n << 64n).toString(),
      }),
    ).toThrow(/fit in u64/)

    const wrongLength = writeKeypair().path
    writeFileSync(wrongLength, '[1,2,3]')
    expect(() =>
      resolveGachaBootstrap({
        NEXT_PUBLIC_GACHA_OPERATOR_PATH: wrongLength,
        NEXT_PUBLIC_GACHA_NONCE: '0',
      }),
    ).toThrow(/64-byte keypair/)

    const malformed = writeKeypair().path
    const secretSentinel = 'DO_NOT_PRINT_KEYPAIR_BYTES'
    writeFileSync(malformed, `[1,2,${secretSentinel}`)
    let message = ''
    try {
      resolveGachaBootstrap({
        NEXT_PUBLIC_GACHA_OPERATOR_PATH: malformed,
        NEXT_PUBLIC_GACHA_NONCE: '0',
      })
    } catch (error) {
      message = error instanceof Error ? error.message : String(error)
    }
    expect(message).toMatch(/does not contain valid JSON/)
    expect(message).not.toContain(secretSentinel)
  })

  it('rejects invalid or conflicting operator public key configuration', () => {
    const { path } = writeKeypair()
    expect(() =>
      resolveGachaBootstrap({
        NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY: 'not-a-public-key',
        NEXT_PUBLIC_GACHA_NONCE: '0',
      }),
    ).toThrow(/not a valid public key/)
    expect(() =>
      resolveGachaBootstrap({
        NEXT_PUBLIC_GACHA_OPERATOR_PATH: path,
        NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY:
          Keypair.generate().publicKey.toBase58(),
        NEXT_PUBLIC_GACHA_NONCE: '0',
      }),
    ).toThrow(/cannot both be set/)
  })

  it('rejects an explicit config that disagrees with the keypair derivation', () => {
    const { path } = writeKeypair()
    expect(() =>
      resolveGachaBootstrap({
        NEXT_PUBLIC_GACHA_CONFIG: Keypair.generate().publicKey.toBase58(),
        NEXT_PUBLIC_GACHA_OPERATOR_PATH: path,
        NEXT_PUBLIC_GACHA_NONCE: '0',
      }),
    ).toThrow(/does not match/)
  })
})
