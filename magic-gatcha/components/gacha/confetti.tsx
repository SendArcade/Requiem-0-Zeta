'use client'

import { useMemo } from 'react'

interface Props {
  count?: number
  colors: string[]
}

/** Lightweight CSS confetti burst — rendered only on epic/legendary pulls. */
export function Confetti({ count = 60, colors }: Props) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }).map((_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 0.5,
        duration: 1.6 + Math.random() * 1.4,
        size: 5 + Math.random() * 7,
        color: colors[i % colors.length],
        rounded: Math.random() > 0.5,
      })),
    [count, colors],
  )

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {pieces.map((p) => (
        <span
          key={p.id}
          className="absolute top-0 block"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size * 1.4,
            background: p.color,
            borderRadius: p.rounded ? '9999px' : '2px',
            animation: `confetti-fall ${p.duration}s linear ${p.delay}s forwards`,
          }}
        />
      ))}
    </div>
  )
}
