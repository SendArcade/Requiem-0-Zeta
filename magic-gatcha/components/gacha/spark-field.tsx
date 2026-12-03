'use client'

import type { CSSProperties } from 'react'

interface Props {
  color: string
  count?: number
  className?: string
}

type SparkStyle = CSSProperties & {
  '--spark-color': string
  '--spark-size': string
  '--spark-delay': string
  '--spark-duration': string
  '--spark-dx': string
  '--spark-dy': string
  '--spark-spin': string
  '--spark-opacity': string
}

export function SparkField({ color, count = 28, className = '' }: Props) {
  const sparks = Array.from({ length: count }, (_, i) => {
    const left = (i * 37 + 11) % 100
    const top = (i * 53 + 17) % 100
    const size = 7 + ((i * 11) % 13)
    const duration = 620 + ((i * 47) % 220)
    const delay = (i * 29) % 140
    const dx = ((i * 19) % 54) - 27
    const dy = ((i * 23) % 48) - 24
    const spin = i % 2 === 0 ? 320 + i * 7 : -320 - i * 5
    const opacity = 0.22 + ((i * 7) % 18) / 100

    return {
      id: i,
      left,
      top,
      style: {
        '--spark-color': color,
        '--spark-size': `${size}px`,
        '--spark-delay': `${delay}ms`,
        '--spark-duration': `${duration}ms`,
        '--spark-dx': `${dx}vw`,
        '--spark-dy': `${dy}vh`,
        '--spark-spin': `${spin}deg`,
        '--spark-opacity': String(opacity),
      } satisfies SparkStyle,
    }
  })

  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden>
      {sparks.map((spark) => (
        <span
          key={spark.id}
          className="gacha-spark"
          style={{
            left: `${spark.left}%`,
            top: `${spark.top}%`,
            ...spark.style,
          }}
        >
          <span className="gacha-spark-core" />
        </span>
      ))}
    </div>
  )
}
