export type PackOpeningPhase =
  | 'cranking'
  | 'dropping'
  | 'wobble'
  | 'bursting'

export type PackOpeningSound = 'crank' | 'drop' | 'burst'

export const PACK_DELIVERY_ANIMATION_DURATION_MS = 3_000

export interface DeliveryFeedRefreshGate {
  openingStarted: () => void
  openingFinished: () => void
  deliveryObserved: () => void
}

export interface SignatureResolutionWaiter<T> {
  promise: Promise<T>
  observe: (signature: string) => void
  close: () => void
}

export function createSignatureResolutionWaiter<T>(
  resolveSignature: (signature: string) => Promise<T | null>,
): SignatureResolutionWaiter<T> {
  let closed = false
  let resolveMatch!: (value: T) => void
  const seen = new Set<string>()
  const promise = new Promise<T>((resolve) => {
    resolveMatch = resolve
  })

  return {
    promise,
    observe: (signature) => {
      if (closed || seen.has(signature)) return
      seen.add(signature)
      void resolveSignature(signature)
        .then((value) => {
          if (closed || value === null) return
          closed = true
          resolveMatch(value)
        })
        .catch(() => undefined)
    },
    close: () => {
      closed = true
    },
  }
}

export function createIndexedSignatureResolutionWaiter<
  T extends { attemptIndex: number },
>(
  expectedCount: number,
  resolveSignature: (signature: string) => Promise<T | null>,
): SignatureResolutionWaiter<T[]> {
  if (!Number.isInteger(expectedCount) || expectedCount < 1) {
    throw new Error('Expected resolution count must be a positive integer')
  }

  let closed = false
  let resolveComplete!: (values: T[]) => void
  const seenSignatures = new Set<string>()
  const byIndex = new Map<number, T>()
  const promise = new Promise<T[]>((resolve) => {
    resolveComplete = resolve
  })

  return {
    promise,
    observe: (signature) => {
      if (closed || seenSignatures.has(signature)) return
      seenSignatures.add(signature)
      void resolveSignature(signature)
        .then((value) => {
          if (
            closed ||
            value === null ||
            value.attemptIndex < 0 ||
            value.attemptIndex >= expectedCount
          ) {
            return
          }
          byIndex.set(value.attemptIndex, value)
          if (byIndex.size !== expectedCount) return
          closed = true
          resolveComplete(
            Array.from({ length: expectedCount }, (_, index) => byIndex.get(index)!),
          )
        })
        .catch(() => undefined)
    },
    close: () => {
      closed = true
    },
  }
}

export function createDeliveryFeedRefreshGate(
  refresh: () => void,
): DeliveryFeedRefreshGate {
  let opening = false
  let refreshPending = false

  return {
    openingStarted: () => {
      opening = true
    },
    openingFinished: () => {
      opening = false
      if (!refreshPending) return
      refreshPending = false
      refresh()
    },
    deliveryObserved: () => {
      if (opening) {
        refreshPending = true
        return
      }
      refresh()
    },
  }
}

export const PACK_OPENING_STEPS: readonly {
  phase: PackOpeningPhase
  durationMs: number
  sound?: PackOpeningSound
}[] = [
  { phase: 'cranking', durationMs: 700, sound: 'crank' },
  { phase: 'dropping', durationMs: 1_100, sound: 'drop' },
  { phase: 'wobble', durationMs: 960 },
  { phase: 'bursting', durationMs: 450, sound: 'burst' },
]

export interface PackOpeningLoop {
  stop: () => void
  done: Promise<void>
}

export function startPackOpeningLoop({
  setPhase,
  playSound,
  wait,
}: {
  setPhase: (phase: PackOpeningPhase) => void
  playSound: (sound: PackOpeningSound) => void
  wait: (durationMs: number) => Promise<void>
}): PackOpeningLoop {
  let stopped = false
  let resolveStop!: () => void
  const stopSignal = new Promise<void>((resolve) => {
    resolveStop = resolve
  })
  const done = (async () => {
    while (!stopped) {
      for (const step of PACK_OPENING_STEPS) {
        if (stopped) return
        setPhase(step.phase)
        if (step.sound) playSound(step.sound)
        const didStop = await Promise.race([
          wait(step.durationMs).then(() => false),
          stopSignal.then(() => true),
        ])
        if (didStop) return
      }
    }
  })()

  return {
    stop: () => {
      if (stopped) return
      stopped = true
      resolveStop()
    },
    done,
  }
}

export async function waitForTransactionSubmission<T>(
  send: (onSubmitted: (result: T) => void) => Promise<T>,
  onSubmitted: (result: T) => void,
): Promise<T> {
  let resolveSubmitted!: (result: T) => void
  const submitted = new Promise<T>((resolve) => {
    resolveSubmitted = resolve
  })
  const completion = send((result) => {
    onSubmitted(result)
    resolveSubmitted(result)
  })
  return Promise.race([submitted, completion])
}

export async function waitForAnimationAndDelivery<T>(
  animation: Promise<void>,
  delivery: Promise<T>,
): Promise<T> {
  const [, result] = await Promise.all([animation, delivery])
  return result
}

export async function waitForOnChainResolution(
  isResolved: () => Promise<boolean>,
  {
    timeoutMs = 90_000,
    pollMs = 1_000,
    wait = (durationMs: number) =>
      new Promise<void>((resolve) => setTimeout(resolve, durationMs)),
    now = Date.now,
    signal,
  }: {
    timeoutMs?: number
    pollMs?: number
    wait?: (durationMs: number) => Promise<void>
    now?: () => number
    signal?: AbortSignal
  } = {},
): Promise<void> {
  const deadline = now() + timeoutMs
  while (now() < deadline) {
    if (signal?.aborted) throw new Error('On-chain resolution wait cancelled')
    try {
      if (await isResolved()) return
    } catch {
      // Transient RPC failures are retried within the same bounded window.
    }
    if (signal?.aborted) throw new Error('On-chain resolution wait cancelled')
    await wait(pollMs)
  }
  throw new Error('Timed out waiting for NFT delivery')
}
