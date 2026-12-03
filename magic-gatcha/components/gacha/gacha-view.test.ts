import { Keypair, type Connection } from '@solana/web3.js'
import { describe, expect, it, vi } from 'vitest'

import type { OpeningEntry } from '@/components/gacha/recent-openings'
import {
  observeTicketResolutions,
  prizeDeliveredToOpening,
  sameOpening,
  withOptimisticOpening,
  withOptimisticOpenings,
} from '@/components/gacha/gacha-view'
import {
  bestTurboShareResult,
  type GachaResult,
  type TurboOpenOutcome,
} from '@/lib/gacha'
import type { SignatureResolutionWaiter } from '@/lib/gacha-opening'

function opening(id: string, mint = id): OpeningEntry {
  return {
    id,
    mint,
    who: 'user',
    ago: 'just now',
    name: id,
    image: null,
    tier: 'common',
    value: 1,
  }
}

describe('recent openings optimistic entry', () => {
  it('prepends the just-opened NFT immediately and keeps ten entries', () => {
    const current = Array.from({ length: 10 }, (_, index) => opening(`old-${index}`))
    const latest = opening('latest')

    expect(withOptimisticOpening(current, latest)).toEqual([latest, ...current.slice(0, 9)])
  })

  it('maps a PrizeDelivered event into an immediately appendable feed entry', () => {
    const config = Keypair.generate().publicKey
    const user = Keypair.generate().publicKey
    const mint = Keypair.generate().publicKey

    expect(prizeDeliveredToOpening({
      config,
      user,
      mint,
      tier: 2,
      referencePrice: { toString: () => '1250000000' },
    }, 'delivery-signature', 'https://rpc.magicblock.app/devnet')).toMatchObject({
      id: `delivery-signature:${mint.toBase58()}`,
      mint: mint.toBase58(),
      who: user.toBase58(),
      tier: 'epic',
      value: 1.25,
      signature: 'delivery-signature',
      explorerUrl: 'https://solscan.io/tx/delivery-signature?cluster=devnet',
    })
  })

  it('keeps the optimistic NFT while a cached feed does not contain it', () => {
    const latest = opening('latest')
    const cached = [opening('old-1'), opening('old-2')]

    expect(withOptimisticOpening(cached, latest)[0]).toBe(latest)
  })

  it('deduplicates the confirmed feed by mint', () => {
    const latest = opening('optimistic', 'same-mint')
    const confirmed = opening('confirmed', 'same-mint')

    expect(sameOpening(latest, confirmed)).toBe(true)
    expect(withOptimisticOpening([confirmed], latest)).toEqual([confirmed])
  })

  it('keeps every Turbo delivery until each one reaches the feed', () => {
    const first = opening('first')
    const second = opening('second')
    const confirmedFirst = opening('confirmed-first', 'first')

    expect(
      withOptimisticOpenings([confirmedFirst, opening('old')], [first, second]),
    ).toEqual([second, confirmedFirst, opening('old')])
  })
})

describe('ticket resolution observer', () => {
  it('subscribes to the submitted ticket and forwards only matching instructions', () => {
    let callback: Parameters<Connection['onLogs']>[1] | null = null
    const connection = {
      onLogs: vi.fn((_, onLogs) => {
        callback = onLogs
        return 42
      }),
      removeOnLogsListener: vi.fn().mockResolvedValue(undefined),
    } as unknown as Connection
    const ticket = Keypair.generate().publicKey
    const waiter = {
      promise: new Promise<string>(() => undefined),
      observe: vi.fn(),
      close: vi.fn(),
    } satisfies SignatureResolutionWaiter<string>
    const observer = observeTicketResolutions({
      connection,
      ticket,
      instructionNames: ['TurboDeliver', 'TurboPayout'],
      waiter,
    })

    expect(connection.onLogs).toHaveBeenCalledWith(
      ticket,
      expect.any(Function),
      'confirmed',
    )
    callback!({
      err: null,
      logs: ['Program log: Instruction: SettleTurbo'],
      signature: 'settlement',
    }, { slot: 1 })
    callback!({
      err: null,
      logs: ['Program log: Instruction: TurboPayout'],
      signature: 'resolution',
    }, { slot: 2 })

    expect(waiter.observe).toHaveBeenCalledOnce()
    expect(waiter.observe).toHaveBeenCalledWith('resolution')
    observer.close()
    observer.close()
    expect(waiter.close).toHaveBeenCalledOnce()
    expect(connection.removeOnLogsListener).toHaveBeenCalledOnce()
    expect(connection.removeOnLogsListener).toHaveBeenCalledWith(42)
  })
})

describe('best shareable kept turbo result', () => {
  it('uses the highest-rarity resolved prize instead of the latest prize', () => {
    const legendary = { mint: 'legendary', value: 1 } as GachaResult
    const latest = { mint: 'latest', value: 10 } as GachaResult
    const outcome = {
      attempts: [
        { index: 0, kind: 'deliver', tier: 'legendary', result: legendary, payoutSol: 0 },
        { index: 1, kind: 'buyback', tier: 'rare', result: null, payoutSol: 1 },
        { index: 2, kind: 'deliver', tier: 'epic', result: latest, payoutSol: 0 },
      ],
    } as TurboOpenOutcome

    expect(bestTurboShareResult(outcome)).toBe(legendary)
  })

  it('uses the highest-value kept prize to break rarity ties', () => {
    const lowerValue = { mint: 'lower', value: 1 } as GachaResult
    const higherValue = { mint: 'higher', value: 2 } as GachaResult
    const outcome = {
      attempts: [
        { index: 0, kind: 'deliver', tier: 'epic', result: lowerValue, payoutSol: 0 },
        { index: 1, kind: 'deliver', tier: 'epic', result: higherValue, payoutSol: 0 },
      ],
    } as TurboOpenOutcome

    expect(bestTurboShareResult(outcome)).toBe(higherValue)
  })

  it('does not share a higher-rarity prize that was bought back', () => {
    const kept = { mint: 'kept', value: 1 } as GachaResult
    const boughtBack = { mint: 'bought-back', value: 10 } as GachaResult
    const outcome = {
      attempts: [
        { index: 0, kind: 'deliver', tier: 'rare', result: kept, payoutSol: 0 },
        { index: 1, kind: 'buyback', tier: 'legendary', result: boughtBack, payoutSol: 8.5 },
      ],
    } as TurboOpenOutcome

    expect(bestTurboShareResult(outcome)).toBe(kept)
  })

  it('keeps the earliest prize when rarity and value are tied', () => {
    const first = { mint: 'first', value: 1 } as GachaResult
    const second = { mint: 'second', value: 1 } as GachaResult
    const outcome = {
      attempts: [
        { index: 0, kind: 'deliver', tier: 'rare', result: first, payoutSol: 0 },
        { index: 1, kind: 'deliver', tier: 'rare', result: second, payoutSol: 0 },
      ],
    } as TurboOpenOutcome

    expect(bestTurboShareResult(outcome)).toBe(first)
  })

  it('returns null when no prize metadata resolved', () => {
    expect(bestTurboShareResult({ attempts: [] } as unknown as TurboOpenOutcome)).toBeNull()
  })

  it('returns null when every resolved prize was bought back', () => {
    const boughtBack = { mint: 'bought-back', value: 10 } as GachaResult
    const outcome = {
      attempts: [
        { index: 0, kind: 'buyback', tier: 'legendary', result: boughtBack, payoutSol: 8.5 },
      ],
    } as TurboOpenOutcome

    expect(bestTurboShareResult(outcome)).toBeNull()
  })
})
