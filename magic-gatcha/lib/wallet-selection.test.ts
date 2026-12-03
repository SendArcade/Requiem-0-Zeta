import { describe, expect, it } from 'vitest'
import {
  privySolanaChainForEndpoint,
  resolveActiveWalletSource,
  solanaNetworkName,
} from '@/lib/wallet-selection'

describe('wallet selection', () => {
  it('keeps the explicitly selected wallet source while it restores', () => {
    expect(
      resolveActiveWalletSource({
        preferredSource: 'privy',
        externalConnected: true,
        hasPrivyWallet: false,
      }),
    ).toBeNull()
    expect(
      resolveActiveWalletSource({
        preferredSource: 'privy',
        externalConnected: true,
        hasPrivyWallet: true,
      }),
    ).toBe('privy')
  })

  it('defaults to an external wallet before an embedded wallet', () => {
    expect(
      resolveActiveWalletSource({
        preferredSource: null,
        externalConnected: true,
        hasPrivyWallet: true,
      }),
    ).toBe('external')
    expect(
      resolveActiveWalletSource({
        preferredSource: null,
        externalConnected: false,
        hasPrivyWallet: true,
      }),
    ).toBe('privy')
  })

  it('maps configured RPC endpoints to Privy Solana clusters', () => {
    expect(privySolanaChainForEndpoint('https://rpc.magicblock.app/devnet')).toBe(
      'solana:devnet',
    )
    expect(privySolanaChainForEndpoint('https://api.testnet.solana.com')).toBe(
      'solana:testnet',
    )
    expect(privySolanaChainForEndpoint('https://rpc.magicblock.app/mainnet')).toBe(
      'solana:mainnet',
    )
  })

  it('labels the active Solana deposit network', () => {
    expect(solanaNetworkName('solana:mainnet')).toBe('Solana Mainnet')
    expect(solanaNetworkName('solana:devnet')).toBe('Solana Devnet')
    expect(solanaNetworkName('solana:testnet')).toBe('Solana Testnet')
  })
})
