export function fmtSol(n: number, digits = 2): string {
  return n.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

/** Preserve lamport-level precision for small on-chain SOL amounts. */
export function fmtSolPrecise(n: number): string {
  return n.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 9,
  })
}

export function lamportsToSolNumber(
  lamports: bigint | number | string,
): number {
  return Number(lamports) / 1_000_000_000
}

export function formatWalletSolBalance(
  lamports: number | null | undefined,
): string {
  if (lamports === undefined) return 'Loading…'
  if (lamports === null) return 'Unavailable'
  return `${fmtSolPrecise(lamportsToSolNumber(lamports))} SOL`
}

export function fmtNum(n: number): string {
  return n.toLocaleString('en-US')
}

export function fmtCompact(n: number): string {
  return Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(n)
}

export function shortAddr(addr: string, chars = 4): string {
  if (!addr) return ''
  return `${addr.slice(0, chars)}…${addr.slice(-chars)}`
}

export function formatPct(n: number, digits = 2): string {
  const sign = n > 0 ? '+' : ''
  return `${sign}${n.toFixed(digits)}%`
}

// Friendly aliases used across UI components.
export const formatSol = fmtSol
export const formatNumber = fmtNum
export const formatCompact = fmtCompact
