export type DepositTierId = 0 | 1 | 2 | 3

export function deriveTierFromRank(
  rank: number | null | undefined,
  supply: number | null | undefined,
): DepositTierId | null {
  if (
    typeof rank !== 'number' ||
    typeof supply !== 'number' ||
    !Number.isFinite(rank) ||
    !Number.isFinite(supply) ||
    rank < 1 ||
    supply < 1
  ) {
    return null
  }

  const percentile = rank / supply
  if (percentile <= 0.01) return 3
  if (percentile <= 0.1) return 2
  if (percentile <= 0.35) return 1
  return 0
}

export function lamportsToSolString(lamports: bigint | number | string): string {
  const value = BigInt(lamports)
  const lamportsPerSol = BigInt(1_000_000_000)
  const whole = value / lamportsPerSol
  const fraction = (value % lamportsPerSol).toString().padStart(9, '0')
  const trimmed = fraction.replace(/0+$/, '')
  return trimmed ? `${whole.toString()}.${trimmed}` : whole.toString()
}

export function formatReferenceSol(value: number): string | null {
  if (!Number.isFinite(value) || value <= 0) return null
  return value.toFixed(9).replace(/\.?0+$/, '')
}
