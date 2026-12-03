import { describe, expect, it, vi } from 'vitest'
import {
  PACK_DELIVERY_ANIMATION_DURATION_MS,
  PACK_OPENING_STEPS,
  createIndexedSignatureResolutionWaiter,
  createSignatureResolutionWaiter,
  createDeliveryFeedRefreshGate,
  startPackOpeningLoop,
  waitForAnimationAndDelivery,
  waitForOnChainResolution,
  waitForTransactionSubmission,
} from '@/lib/gacha-opening'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve
    reject = onReject
  })
  return { promise, resolve, reject }
}

describe('pack opening animation', () => {
  it('uses the three-second delivery animation window', () => {
    expect(PACK_DELIVERY_ANIMATION_DURATION_MS).toBe(3_000)
  })

  it('loops the pre-PR #20 phases until wallet submission stops it', async () => {
    const events: string[] = []
    const waits: ReturnType<typeof deferred<void>>[] = []

    const loop = startPackOpeningLoop({
      setPhase: (phase) => events.push(`phase:${phase}`),
      playSound: (sound) => events.push(`sound:${sound}`),
      wait: (durationMs) => {
        events.push(`wait:${durationMs}`)
        const pending = deferred<void>()
        waits.push(pending)
        return pending.promise
      },
    })

    expect(PACK_OPENING_STEPS.reduce((total, step) => total + step.durationMs, 0))
      .toBe(3_210)
    waits[0].resolve()
    await vi.waitFor(() => expect(waits).toHaveLength(2))
    waits[1].resolve()
    await vi.waitFor(() => expect(waits).toHaveLength(3))
    waits[2].resolve()
    await vi.waitFor(() => expect(waits).toHaveLength(4))
    waits[3].resolve()
    await vi.waitFor(() => expect(waits).toHaveLength(5))

    expect(events).toEqual([
      'phase:cranking',
      'sound:crank',
      'wait:700',
      'phase:dropping',
      'sound:drop',
      'wait:1100',
      'phase:wobble',
      'wait:960',
      'phase:bursting',
      'sound:burst',
      'wait:450',
      'phase:cranking',
      'sound:crank',
      'wait:700',
    ])
    loop.stop()
    await loop.done
  })

  it('stops the wallet animation immediately during a phase', async () => {
    const setPhase = vi.fn()
    const wait = deferred<void>()
    const loop = startPackOpeningLoop({
      setPhase,
      playSound: vi.fn(),
      wait: () => wait.promise,
    })

    expect(setPhase).toHaveBeenCalledTimes(1)
    loop.stop()
    await loop.done
    expect(setPhase).toHaveBeenCalledTimes(1)
  })

  it('waits for delivery that completes after the video', async () => {
    const animation = deferred<void>()
    const delivery = deferred<string>()
    const observed = waitForAnimationAndDelivery(
      animation.promise,
      delivery.promise,
    )

    animation.resolve()
    await Promise.resolve()
    delivery.resolve('prize')

    await expect(observed).resolves.toBe('prize')
  })

  it('waits for the video when delivery completes first', async () => {
    const animation = deferred<void>()
    const delivery = deferred<string>()
    const observed = waitForAnimationAndDelivery(
      animation.promise,
      delivery.promise,
    )

    delivery.resolve('prize')
    await Promise.resolve()
    animation.resolve()

    await expect(observed).resolves.toBe('prize')
  })

  it('starts the animation at submission without waiting for confirmation', async () => {
    const confirmation = deferred<string>()
    let notifySubmitted!: (result: string) => void
    const onSubmitted = vi.fn()
    const observed = waitForTransactionSubmission(
      async (notify) => {
        notifySubmitted = notify
        return confirmation.promise
      },
      onSubmitted,
    )

    notifySubmitted('signature')

    await expect(observed).resolves.toBe('signature')
    expect(onSubmitted).toHaveBeenCalledWith('signature')
    confirmation.resolve('confirmed')
  })

  it('surfaces failures that happen before submission', async () => {
    await expect(
      waitForTransactionSubmission(
        async () => {
          throw new Error('wallet rejected')
        },
        vi.fn(),
      ),
    ).rejects.toThrow('wallet rejected')
  })

  it('surfaces a failed delivery for the submitted-flow caller to silence', async () => {
    const animation = deferred<void>()
    const delivery = deferred<string>()
    const observed = waitForAnimationAndDelivery(
      animation.promise,
      delivery.promise,
    )

    delivery.reject(new Error('delivery failed'))
    animation.resolve()

    await expect(observed).rejects.toThrow('delivery failed')
  })

  it('polls until on-chain delivery is confirmed', async () => {
    const isResolved = vi
      .fn<() => Promise<boolean>>()
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error('temporary RPC failure'))
      .mockResolvedValueOnce(true)
    const wait = vi.fn().mockResolvedValue(undefined)
    let currentTime = 0

    await waitForOnChainResolution(isResolved, {
      timeoutMs: 10_000,
      pollMs: 1_000,
      wait: async (durationMs) => {
        currentTime += durationMs
        await wait(durationMs)
      },
      now: () => currentTime,
    })

    expect(isResolved).toHaveBeenCalledTimes(3)
    expect(wait).toHaveBeenCalledTimes(2)
  })

  it('bounds an unresolved delivery wait', async () => {
    let currentTime = 0

    await expect(
      waitForOnChainResolution(async () => false, {
        timeoutMs: 2_000,
        pollMs: 1_000,
        wait: async (durationMs) => {
          currentTime += durationMs
        },
        now: () => currentTime,
      }),
    ).rejects.toThrow('Timed out waiting for NFT delivery')
  })
})

describe('delivery feed refresh gate', () => {
  it('refreshes immediately when no opening is active', () => {
    const refresh = vi.fn()
    const gate = createDeliveryFeedRefreshGate(refresh)

    gate.deliveryObserved()

    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('coalesces delivery refreshes until the winning modal is ready', () => {
    const refresh = vi.fn()
    const gate = createDeliveryFeedRefreshGate(refresh)

    gate.openingStarted()
    gate.deliveryObserved()
    gate.deliveryObserved()
    expect(refresh).not.toHaveBeenCalled()

    gate.openingFinished()
    expect(refresh).toHaveBeenCalledTimes(1)

    gate.openingFinished()
    expect(refresh).toHaveBeenCalledTimes(1)
  })
})

describe('delivery signature waiter', () => {
  it('resolves only the first matching delivery and deduplicates signatures', async () => {
    const matching = deferred<string | null>()
    const resolveSignature = vi
      .fn<(signature: string) => Promise<string | null>>()
      .mockResolvedValueOnce(null)
      .mockReturnValueOnce(matching.promise)
    const waiter = createSignatureResolutionWaiter(resolveSignature)

    waiter.observe('someone-else')
    waiter.observe('our-delivery')
    waiter.observe('our-delivery')
    matching.resolve('selected-mint')

    await expect(waiter.promise).resolves.toBe('selected-mint')
    expect(resolveSignature).toHaveBeenCalledTimes(2)
    expect(resolveSignature).toHaveBeenNthCalledWith(1, 'someone-else')
    expect(resolveSignature).toHaveBeenNthCalledWith(2, 'our-delivery')
  })

  it('collects indexed resolutions in order and ignores duplicates', async () => {
    const resolveSignature = vi.fn(async (signature: string) => {
      const attemptIndex = Number(signature.replace('attempt-', ''))
      return Number.isInteger(attemptIndex)
        ? { attemptIndex, value: signature }
        : null
    })
    const waiter = createIndexedSignatureResolutionWaiter(3, resolveSignature)

    waiter.observe('attempt-2')
    waiter.observe('attempt-0')
    waiter.observe('attempt-2')
    waiter.observe('unrelated')
    waiter.observe('attempt-1')

    await expect(waiter.promise).resolves.toEqual([
      { attemptIndex: 0, value: 'attempt-0' },
      { attemptIndex: 1, value: 'attempt-1' },
      { attemptIndex: 2, value: 'attempt-2' },
    ])
    expect(resolveSignature).toHaveBeenCalledTimes(4)
  })
})
