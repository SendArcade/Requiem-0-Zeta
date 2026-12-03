export type WalletSource = 'external' | 'privy' | null
export type PrivySolanaChain =
  | 'solana:mainnet'
  | 'solana:devnet'
  | 'solana:testnet'

export function resolveActiveWalletSource({
  preferredSource,
  externalConnected,
  hasPrivyWallet,
}: {
  preferredSource: WalletSource
  externalConnected: boolean
  hasPrivyWallet: boolean
}): WalletSource {
  if (preferredSource === 'external') {
    return externalConnected ? 'external' : null
  }
  if (preferredSource === 'privy') return hasPrivyWallet ? 'privy' : null
  if (externalConnected) return 'external'
  return hasPrivyWallet ? 'privy' : null
}

export function privySolanaChainForEndpoint(
  endpoint: string,
): PrivySolanaChain {
  const normalized = endpoint.toLowerCase()
  if (normalized.includes('devnet')) return 'solana:devnet'
  if (normalized.includes('testnet')) return 'solana:testnet'
  return 'solana:mainnet'
}

export function solanaNetworkName(chain: PrivySolanaChain) {
  if (chain === 'solana:devnet') return 'Solana Devnet'
  if (chain === 'solana:testnet') return 'Solana Testnet'
  return 'Solana Mainnet'
}
