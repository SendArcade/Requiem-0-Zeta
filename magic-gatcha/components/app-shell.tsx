'use client'

import { usePathname } from 'next/navigation'
import { StatusBar } from '@/components/status-bar'
import { TopNav } from '@/components/top-nav'

export function AppShell({ children }: { children: React.ReactNode }) {
  const isLandingPage = usePathname() === '/'

  if (isLandingPage) {
    return <div className="flex min-h-dvh flex-col">{children}</div>
  }

  return (
    <>
      <div className="flex min-h-dvh flex-col pb-10">
        <TopNav />
        <div className="flex-1">{children}</div>
      </div>
      <StatusBar />
    </>
  )
}
