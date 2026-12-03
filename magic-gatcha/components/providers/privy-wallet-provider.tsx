'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { PrivyProvider, usePrivy } from '@privy-io/react-auth'
import {
  useSignTransaction,
  useWallets as usePrivyWallets,
} from '@privy-io/react-auth/solana'
import {
  useWallet as useWalletAdapter,
  type WalletContextState,
} from '@solana/wallet-adapter-react'
import { useWalletModal } from '@solana/wallet-adapter-react-ui'
import {
  createSolanaRpc,
  createSolanaRpcSubscriptions,
} from '@solana/kit'
import {
  PublicKey,
  Transaction,
  VersionedTransaction,
} from '@solana/web3.js'
import {
  AppWalletContext,
  persistPreferredWalletSource,
  usePreferredWalletSource,
  type AppWalletContextValue,
} from '@/components/providers/app-wallet-context'
import { WalletChoiceDialog } from '@/components/wallet-choice-dialog'
import { WalletDepositDialog } from '@/components/wallet-deposit-dialog'
import {
  privySolanaChainForEndpoint,
  resolveActiveWalletSource,
  type PrivySolanaChain,
} from '@/lib/wallet-selection'

function getWebsocketEndpoint(endpoint: string) {
  if (endpoint.startsWith('https://')) return endpoint.replace('https://', 'wss://')
  if (endpoint.startsWith('http://')) return endpoint.replace('http://', 'ws://')
  return endpoint
}

function getExplorerUrl(chain: PrivySolanaChain) {
  if (chain === 'solana:devnet') return 'https://explorer.solana.com/?cluster=devnet'
  if (chain === 'solana:testnet') return 'https://explorer.solana.com/?cluster=testnet'
  return 'https://explorer.solana.com'
}

function serializeTransaction(transaction: Transaction | VersionedTransaction) {
  if (transaction instanceof VersionedTransaction) return transaction.serialize()
  return transaction.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  })
}

function deserializeTransaction<T extends Transaction | VersionedTransaction>(
  original: T,
  serialized: Uint8Array,
): T {
  if (original instanceof VersionedTransaction) {
    return VersionedTransaction.deserialize(serialized) as T
  }
  return Transaction.from(serialized) as T
}

function PrivyWalletBridge({
  children,
  chain,
}: {
  children: React.ReactNode
  chain: PrivySolanaChain
}) {
  const externalWallet = useWalletAdapter()
  const { setVisible } = useWalletModal()
  const { authenticated, login, logout, ready: privyReady } = usePrivy()
  const { ready: privyWalletsReady, wallets: privyWallets } = usePrivyWallets()
  const { signTransaction: signWithPrivy } = useSignTransaction()
  const preferredSource = usePreferredWalletSource()
  const [choiceOpen, setChoiceOpen] = useState(false)
  const [depositOpen, setDepositOpen] = useState(false)
  const promptDepositAfterConnectRef = useRef(false)

  const privyWallet = useMemo(
    () =>
      privyWallets.find((candidate) => candidate.standardWallet.name === 'Privy') ??
      null,
    [privyWallets],
  )
  const hasPrivyWallet = Boolean(authenticated && privyWallet)
  const activeSource = useMemo(
    () =>
      resolveActiveWalletSource({
        preferredSource,
        externalConnected: externalWallet.connected,
        hasPrivyWallet,
      }),
    [externalWallet.connected, hasPrivyWallet, preferredSource],
  )

  const privyPublicKey = useMemo(() => {
    if (!privyWallet?.address) return null
    try {
      return new PublicKey(privyWallet.address)
    } catch {
      return null
    }
  }, [privyWallet])

  const signPrivyTransaction = useCallback(
    async <T extends Transaction | VersionedTransaction,>(transaction: T): Promise<T> => {
      if (!privyWallet) throw new Error('Privy wallet is not ready')
      const { signedTransaction } = await signWithPrivy({
        transaction: serializeTransaction(transaction),
        wallet: privyWallet,
        chain,
      })
      if (signedTransaction.byteLength === 64) {
        throw new Error('Privy returned a signature without the signed transaction')
      }
      return deserializeTransaction(transaction, signedTransaction)
    },
    [chain, privyWallet, signWithPrivy],
  )

  const signAllPrivyTransactions = useCallback(
    async <T extends Transaction | VersionedTransaction,>(transactions: T[]): Promise<T[]> => {
      const signed: T[] = []
      for (const transaction of transactions) {
        signed.push(await signPrivyTransaction(transaction))
      }
      return signed
    },
    [signPrivyTransaction],
  )

  const sendPrivyTransaction: WalletContextState['sendTransaction'] = useCallback(
    async (transaction, connection, options) => {
      const { signers, ...sendOptions } = options ?? {}
      if (signers?.length) {
        if (transaction instanceof VersionedTransaction) transaction.sign(signers)
        else transaction.partialSign(...signers)
      }
      const signed = await signPrivyTransaction(transaction)
      return connection.sendRawTransaction(signed.serialize(), sendOptions)
    },
    [signPrivyTransaction],
  )

  const openDepositModal = useCallback(() => setDepositOpen(true), [])
  const closeDepositModal = useCallback(() => setDepositOpen(false), [])

  useEffect(() => {
    if (!promptDepositAfterConnectRef.current || !hasPrivyWallet) return
    promptDepositAfterConnectRef.current = false
    openDepositModal()
  }, [hasPrivyWallet, openDepositModal])

  const openConnectModal = useCallback(() => setChoiceOpen(true), [])
  const closeConnectModal = useCallback(() => setChoiceOpen(false), [])
  const connectExternalWallet = useCallback(() => {
    promptDepositAfterConnectRef.current = false
    persistPreferredWalletSource('external')
    setChoiceOpen(false)
    if (authenticated) void logout()
    setVisible(true)
  }, [authenticated, logout, setVisible])
  const connectPrivyWallet = useCallback(() => {
    promptDepositAfterConnectRef.current = true
    persistPreferredWalletSource('privy')
    setChoiceOpen(false)
    if (externalWallet.connected) void externalWallet.disconnect()
    login()
  }, [externalWallet, login])
  const disconnect = useCallback(async () => {
    promptDepositAfterConnectRef.current = false
    setDepositOpen(false)
    if (externalWallet.connected) await externalWallet.disconnect()
    if (authenticated) await logout()
    persistPreferredWalletSource(null)
  }, [authenticated, externalWallet, logout])

  const isPrivyActive = activeSource === 'privy'
  const isExternalActive = activeSource === 'external'
  const value = useMemo<AppWalletContextValue>(
    () => ({
      ...externalWallet,
      wallet: isExternalActive ? externalWallet.wallet : null,
      publicKey: isPrivyActive
        ? privyPublicKey
        : isExternalActive
          ? externalWallet.publicKey
          : null,
      connecting:
        isPrivyActive || preferredSource === 'privy'
          ? !privyReady || !privyWalletsReady || (authenticated && !privyWallet)
          : externalWallet.connecting,
      connected: Boolean(
        isPrivyActive
          ? privyPublicKey
          : isExternalActive && externalWallet.connected && externalWallet.publicKey,
      ),
      disconnecting: externalWallet.disconnecting,
      disconnect,
      sendTransaction: isPrivyActive
        ? sendPrivyTransaction
        : externalWallet.sendTransaction,
      signTransaction: isPrivyActive
        ? signPrivyTransaction
        : isExternalActive
          ? externalWallet.signTransaction
          : undefined,
      signAllTransactions: isPrivyActive
        ? signAllPrivyTransactions
        : isExternalActive
          ? externalWallet.signAllTransactions
          : undefined,
      signMessage: isExternalActive ? externalWallet.signMessage : undefined,
      signIn: isExternalActive ? externalWallet.signIn : undefined,
      walletSource: activeSource,
      walletLabel: isPrivyActive
        ? 'Privy wallet'
        : isExternalActive
          ? externalWallet.wallet?.adapter.name ?? null
          : null,
      privyEnabled: true,
      openConnectModal,
      openDepositModal: isPrivyActive ? openDepositModal : null,
    }),
    [
      activeSource,
      authenticated,
      disconnect,
      externalWallet,
      isExternalActive,
      isPrivyActive,
      openConnectModal,
      openDepositModal,
      preferredSource,
      privyPublicKey,
      privyReady,
      privyWallet,
      privyWalletsReady,
      sendPrivyTransaction,
      signAllPrivyTransactions,
      signPrivyTransaction,
    ],
  )

  return (
    <AppWalletContext.Provider value={value}>
      {children}
      <WalletChoiceDialog
        open={choiceOpen}
        privyEnabled
        onClose={closeConnectModal}
        onExternalWallet={connectExternalWallet}
        onPrivyWallet={connectPrivyWallet}
      />
      {privyWallet?.address && (
        <WalletDepositDialog
          address={privyWallet.address}
          chain={chain}
          open={depositOpen}
          onClose={closeDepositModal}
        />
      )}
    </AppWalletContext.Provider>
  )
}

export function PrivyWalletProvider({
  appId,
  children,
  clientId,
  endpoint,
}: {
  appId: string
  children: React.ReactNode
  clientId?: string
  endpoint: string
}) {
  const chain = useMemo(
    () => privySolanaChainForEndpoint(endpoint),
    [endpoint],
  )
  const solana = useMemo(
    () => ({
      rpcs: {
        [chain]: {
          rpc: createSolanaRpc(endpoint),
          rpcSubscriptions: createSolanaRpcSubscriptions(getWebsocketEndpoint(endpoint)),
          blockExplorerUrl: getExplorerUrl(chain),
        },
      },
    }),
    [chain, endpoint],
  )

  return (
    <PrivyProvider
      appId={appId}
      clientId={clientId}
      config={{
        appearance: {
          theme: 'dark',
          accentColor: '#ffc919',
          logo: '/brand/logo-gold.svg',
          walletChainType: 'solana-only',
        },
        embeddedWallets: {
          solana: { createOnLogin: 'users-without-wallets' },
        },
        loginMethods: ['email'],
        solana,
      }}
    >
      <PrivyWalletBridge chain={chain}>{children}</PrivyWalletBridge>
    </PrivyProvider>
  )
}
