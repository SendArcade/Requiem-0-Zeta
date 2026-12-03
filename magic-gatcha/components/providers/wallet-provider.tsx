'use client'

import { Buffer } from 'buffer'
import dynamic from 'next/dynamic'
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react'
import {
  ConnectionProvider,
  WalletProvider,
  useWallet as useWalletAdapter,
} from '@solana/wallet-adapter-react'
import { WalletModalProvider, useWalletModal } from '@solana/wallet-adapter-react-ui'
import type { Adapter } from '@solana/wallet-adapter-base'
import {
  AppWalletContext,
  persistPreferredWalletSource,
  type AppWalletContextValue,
} from '@/components/providers/app-wallet-context'
import { WalletChoiceDialog } from '@/components/wallet-choice-dialog'
import '@solana/wallet-adapter-react-ui/styles.css'

export { useAppWallet } from '@/components/providers/app-wallet-context'

const PrivyWalletProvider = dynamic(
  () =>
    import('@/components/providers/privy-wallet-provider').then(
      (module) => module.PrivyWalletProvider,
    ),
  { ssr: false },
)

// Polyfill Buffer for @solana/web3.js in the browser.
if (typeof globalThis !== 'undefined' && !globalThis.Buffer) {
  globalThis.Buffer = Buffer
}

const DEFAULT_RPC_ENDPOINT = 'https://rpc.magicblock.app/devnet'

function ExternalWalletBridge({ children }: { children: React.ReactNode }) {
  const wallet = useWalletAdapter()
  const { setVisible } = useWalletModal()
  const [choiceOpen, setChoiceOpen] = useState(false)
  const openConnectModal = useCallback(() => setChoiceOpen(true), [])
  const closeConnectModal = useCallback(() => setChoiceOpen(false), [])
  const connectExternalWallet = useCallback(() => {
    persistPreferredWalletSource('external')
    setChoiceOpen(false)
    setVisible(true)
  }, [setVisible])

  const value = useMemo<AppWalletContextValue>(
    () => ({
      ...wallet,
      walletSource: wallet.connected ? 'external' : null,
      walletLabel: wallet.wallet?.adapter.name ?? null,
      privyEnabled: false,
      openConnectModal,
      openDepositModal: null,
    }),
    [openConnectModal, wallet],
  )

  return (
    <AppWalletContext.Provider value={value}>
      {children}
      <WalletChoiceDialog
        open={choiceOpen}
        privyEnabled={false}
        onClose={closeConnectModal}
        onExternalWallet={connectExternalWallet}
        onPrivyWallet={() => undefined}
      />
    </AppWalletContext.Provider>
  )
}

export function WalletConnectionProvider({
  children,
  endpoint = DEFAULT_RPC_ENDPOINT,
}: {
  children: React.ReactNode
  endpoint?: string
}) {
  // Phantom, Solflare, Backpack, etc. all implement the Wallet Standard and
  // are auto-detected. Passing an empty adapters array avoids duplicate/
  // conflicting registrations that can break the connect flow.
  const wallets = useMemo<Adapter[]>(() => [], [])
  const privyAppId = process.env.NEXT_PUBLIC_PRIVY_APP_ID?.trim()
  const privyClientId = process.env.NEXT_PUBLIC_PRIVY_CLIENT_ID?.trim()

  useEffect(() => {
    const labelCloseButton = () => {
      const closeButton = document.querySelector(
        '.wallet-adapter-modal-button-close',
      )
      if (closeButton && !closeButton.getAttribute('aria-label')) {
        closeButton.setAttribute('aria-label', 'Close wallet selector')
      }
    }

    labelCloseButton()
    const observer = new MutationObserver(labelCloseButton)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])

  return (
    <ConnectionProvider endpoint={endpoint} config={{ commitment: 'confirmed' }}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>
          {privyAppId ? (
            <PrivyWalletProvider
              appId={privyAppId}
              clientId={privyClientId}
              endpoint={endpoint}
            >
              {children}
            </PrivyWalletProvider>
          ) : (
            <ExternalWalletBridge>{children}</ExternalWalletBridge>
          )}
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  )
}
