import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Space_Grotesk } from 'next/font/google'
import Script from 'next/script'
import './globals.css'
import { AppShell } from '@/components/app-shell'
import { WalletConnectionProvider } from '@/components/providers/wallet-provider'
import { ToastProvider } from '@/components/toast'
import { SOL_RPC_ENDPOINT } from '@/lib/collections'

const spaceGrotesk = Space_Grotesk({
  variable: '--font-space-grotesk',
  subsets: ['latin'],
})

const siteDescription =
  'Rip packs to unbox authentic Beyblade X tops, starters, and rare parts with on-chain verifiable randomness.'

const googleAnalyticsId = 'G-S1GSH8NLYC'

const googleAnalyticsInitScript = `
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());

gtag('config', '${googleAnalyticsId}');
`

const themeInitScript = `
(() => {
  try {
    const theme = localStorage.getItem('beyoracle-gacha-theme') || localStorage.getItem('monkepond-theme') || 'dark'
    const isDark = theme !== 'light'
    document.documentElement.classList.toggle('dark', isDark)
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light'
  } catch {
    document.documentElement.classList.add('dark')
  }
})()
`

export const metadata: Metadata = {
  metadataBase: new URL('https://gatcha-production-a07c.up.railway.app'),
  title: {
    default: 'Beyblade X Gacha | Beyoracle',
    template: '%s | Beyoracle Gacha',
  },
  description: siteDescription,
  openGraph: {
    title: 'Beyblade X Gacha | Beyoracle',
    description: siteDescription,
    siteName: 'Beyoracle Gacha',
    type: 'website',
    images: [
      {
        url: '/icon-192x192.png?v=beyblade-preview',
        width: 192,
        height: 192,
        alt: 'Beyoracle Gacha logo',
      },
    ],
  },
  twitter: {
    card: 'summary',
    title: 'Beyblade X Gacha | Beyoracle',
    description: siteDescription,
    images: ['/icon-192x192.png?v=beyblade-preview'],
  },
  icons: {
    icon: [
      { url: '/brand/logo-gold.svg?v=beyblade', type: 'image/svg+xml' },
      {
        url: '/favicon-16x16.png?v=beyblade',
        sizes: '16x16',
        type: 'image/png',
      },
      {
        url: '/favicon-32x32.png?v=beyblade',
        sizes: '32x32',
        type: 'image/png',
      },
      {
        url: '/icon-192x192.png?v=beyblade',
        sizes: '192x192',
        type: 'image/png',
      },
    ],
    shortcut: [
      {
        url: '/favicon.ico?v=beyblade',
        sizes: '32x32',
        type: 'image/x-icon',
      },
    ],
    apple: [
      {
        url: '/apple-icon.png?v=beyblade',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
  },
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F3EFCD' },
    { media: '(prefers-color-scheme: dark)', color: '#0B100D' },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} dark bg-background`}
      suppressHydrationWarning
    >
      <body className="font-sans antialiased">
        <Script
          id="theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: themeInitScript }}
        />
        <ToastProvider>
          <WalletConnectionProvider endpoint={SOL_RPC_ENDPOINT}>
            <AppShell>{children}</AppShell>
          </WalletConnectionProvider>
        </ToastProvider>
        {process.env.NODE_ENV === 'production' && (
          <>
            <Script
              id="google-analytics"
              async
              src={`https://www.googletagmanager.com/gtag/js?id=${googleAnalyticsId}`}
              strategy="afterInteractive"
            />
            <Script
              id="google-analytics-init"
              strategy="afterInteractive"
              dangerouslySetInnerHTML={{ __html: googleAnalyticsInitScript }}
            />
            <Analytics />
          </>
        )}
      </body>
    </html>
  )
}
