'use client'

import useSWR from 'swr'

export const fetcher = (url: string) =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error('Request failed')
    return r.json()
  })

export function useSolPrice() {
  const { data } = useSWR<{ usd: number }>('/api/sol-price', fetcher, {
    refreshInterval: 60_000,
  })
  return data?.usd ?? 73.2
}
