'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Archive, LibraryBig, PackageOpen, Trophy } from 'lucide-react'
import { ConnectWalletButton } from '@/components/connect-wallet-button'
import { HowItWorksDialog } from '@/components/how-it-works-dialog'

const NAV_ITEMS = [
  {
    href: '/packs',
    label: 'Packs',
    mobileLabel: 'Packs',
    Icon: LibraryBig,
  },
  {
    href: '/gacha',
    label: 'Gacha',
    mobileLabel: 'Gacha',
    Icon: PackageOpen,
  },
  {
    href: '/leaderboard',
    label: 'Leaderboard',
    mobileLabel: 'Leaders',
    Icon: Trophy,
  },
  {
    href: '/inventory',
    label: 'Inventory',
    mobileLabel: 'Inventory',
    Icon: Archive,
  },
] as const

function BeybladeBrandMark() {
  return (
    <Link
      href="/"
      aria-label="Beyoracle Gacha home"
      className="flex min-h-10 shrink-0 items-center gap-2.5 rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <span className="relative size-8 shrink-0" aria-hidden="true">
        <Image
          src="/brand/logo-black.svg"
          alt=""
          fill
          priority
          className="object-contain dark:hidden"
        />
        <Image
          src="/brand/logo-gold.svg"
          alt=""
          fill
          priority
          className="hidden object-contain dark:block"
        />
      </span>
      <div className="flex items-baseline gap-1">
        <span className="text-lg font-black tracking-[-0.03em] text-foreground">
          BEYBLADE
        </span>
        <span className="text-lg font-black tracking-[-0.03em] text-[#E6007E]">
          X
        </span>
      </div>
    </Link>
  )
}

export function TopNav() {
  const pathname = usePathname()
  const isActive = (href: string) => pathname.startsWith(href)

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
      <div className="flex h-14 items-center justify-between gap-3 px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-7">
          <BeybladeBrandMark />
          <nav className="hidden items-center gap-5 text-xs font-bold uppercase tracking-wider md:flex">
            {NAV_ITEMS.map(({ href, label, Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={isActive(href) ? 'page' : undefined}
                className={`flex items-center gap-1.5 transition ${
                  isActive(href)
                    ? 'text-primary'
                    : 'text-foreground hover:text-primary'
                }`}
              >
                <Icon className="size-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
                {label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <HowItWorksDialog />
          <ConnectWalletButton />
        </div>
      </div>

      <nav className="grid grid-cols-4 gap-1 border-t border-border px-2 py-1.5 text-xs font-bold uppercase tracking-wide md:hidden">
        {NAV_ITEMS.map(({ href, mobileLabel, Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={isActive(href) ? 'page' : undefined}
            className={`flex min-h-10 flex-col items-center justify-center gap-0.5 rounded-md px-1 transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
              isActive(href)
                ? 'text-primary'
                : 'text-foreground hover:text-primary'
            }`}
          >
            <Icon className="size-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
            <span className="max-w-full truncate">{mobileLabel}</span>
          </Link>
        ))}
      </nav>
    </header>
  )
}
