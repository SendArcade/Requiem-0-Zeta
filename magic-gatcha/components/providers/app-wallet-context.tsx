'use client'

import {
  createContext,
  useContext,
  useSyncExternalStore,
} from 'react'
import type { WalletContextState } from '@solana/wallet-adapter-react'
import type { WalletSource } from '@/lib/wallet-selection'

const ACTIVE_WALLET_STORAGE_KEY = 'beyoracle.active-wallet-source'
const LEGACY_WALLET_STORAGE_KEY = 'junglefun.active-wallet-source'
const ACTIVE_WALLET_EVENT = 'beyoracle:active-wallet-source'

export interface AppWalletContextValue extends WalletContextState {
  walletSource: WalletSource
  walletLabel: string | null
  privyEnabled: boolean
  openConnectModal: () => void
  openDepositModal: (() => void) | null
}

export const AppWalletContext = createContext<AppWalletContextValue | null>(null)

function readPreferredWalletSource(): WalletSource {
  if (typeof window === 'undefined') return null
  const source =
    window.localStorage.getItem(ACTIVE_WALLET_STORAGE_KEY) ??
    window.localStorage.getItem(LEGACY_WALLET_STORAGE_KEY)
  return source === 'external' || source === 'privy' ? source : null
}

function subscribeToPreferredWalletSource(onChange: () => void) {
  if (typeof window === 'undefined') return () => undefined
  window.addEventListener('storage', onChange)
  window.addEventListener(ACTIVE_WALLET_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(ACTIVE_WALLET_EVENT, onChange)
  }
}

export function persistPreferredWalletSource(source: WalletSource) {
  if (typeof window === 'undefined') return
  if (source) window.localStorage.setItem(ACTIVE_WALLET_STORAGE_KEY, source)
  else window.localStorage.removeItem(ACTIVE_WALLET_STORAGE_KEY)
  window.dispatchEvent(new Event(ACTIVE_WALLET_EVENT))
}

export function usePreferredWalletSource() {
  return useSyncExternalStore(
    subscribeToPreferredWalletSource,
    readPreferredWalletSource,
    () => null,
  )
}

export function useAppWallet() {
  const wallet = useContext(AppWalletContext)
  if (!wallet) {
    throw new Error('useAppWallet must be used within WalletConnectionProvider')
  }
  return wallet
}
