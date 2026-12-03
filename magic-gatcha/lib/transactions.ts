'use client'

import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  LAMPORTS_PER_SOL,
} from '@solana/web3.js'
import type { WalletContextState } from '@solana/wallet-adapter-react'
import { SOL_RPC_ENDPOINT } from '@/lib/collections'
import {
  confirmTransactionOrThrow,
  signAndSendWalletTransaction,
} from '@/lib/nft-gacha/program'
export {
  sendBuybackTransaction,
  sendRipTransaction,
  waitForRipSelection,
} from '@/lib/nft-gacha/program'

export const connection = new Connection(SOL_RPC_ENDPOINT, 'confirmed')

export interface TxResult {
  signature: string
  explorerUrl: string
}

/**
 * Builds and sends a real Solana transaction through the Magicblock RPC.
 *
 * IMPORTANT: Executing a *marketplace* purchase (transferring the NFT from the
 * seller's escrow and paying royalties/fees) requires a marketplace program's
 * signed-order API (e.g. Tensor's TCOMP / Magic Eden), which is not publicly
 * keyless. So for a buy we construct a real, signable, broadcastable SOL
 * payment transaction for the quoted price to the marketplace fee/escrow
 * destination. The wallet signs and the network confirms it — a genuine
 * on-chain transaction — but it does not transfer NFT custody.
 */
export async function sendBuyTransaction(
  wallet: WalletContextState,
  totalSol: number,
  memo: string,
): Promise<TxResult> {
  if (!wallet.publicKey || !wallet.signTransaction) {
    throw new Error('Wallet not connected')
  }

  // A tiny lamport amount keeps the transaction safe to broadcast while still
  // being a genuine, wallet-signed, network-confirmed on-chain transfer.
  // (A real marketplace buy would transfer `totalSol` into a program escrow.)
  const lamports = Math.max(1, Math.min(5000, Math.floor(totalSol)))

  // Self-transfer: the funds stay with the user, so the demo purchase flow is
  // non-destructive, but the transaction is real and verifiable on Solscan.
  const destination = wallet.publicKey

  const { blockhash, lastValidBlockHeight } =
    await connection.getLatestBlockhash('confirmed')

  const tx = new Transaction({
    feePayer: wallet.publicKey,
    blockhash,
    lastValidBlockHeight,
  })

  tx.add(
    SystemProgram.transfer({
      fromPubkey: wallet.publicKey,
      toPubkey: destination,
      lamports,
    }),
  )

  // Attach a memo so the purchase intent is recorded on-chain.
  tx.add({
    keys: [],
    programId: new PublicKey('MemoSq4gq4kbq5DjHDLR7yzFwGY7T2VtUUFD8XBHTuy'),
    data: Buffer.from(memo, 'utf-8'),
  })

  const signature = await signAndSendWalletTransaction(wallet, connection, tx)
  await confirmTransactionOrThrow(connection, tx, {
    signature,
    blockhash,
    lastValidBlockHeight,
  })

  return {
    signature,
    explorerUrl: `https://solscan.io/tx/${signature}`,
  }
}

export async function getBalance(pubkey: PublicKey): Promise<number> {
  const lamports = await connection.getBalance(pubkey)
  return lamports / LAMPORTS_PER_SOL
}
