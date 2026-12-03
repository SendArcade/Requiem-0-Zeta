'use client'

import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { useSolPrice } from '@/lib/client'

type Theme = 'dark' | 'light'

const THEME_STORAGE_KEY = 'beyoracle-gacha-theme'
const LEGACY_THEME_STORAGE_KEY = 'monkepond-theme'

function applyTheme(theme: Theme) {
  const isDark = theme === 'dark'
  document.documentElement.classList.toggle('dark', isDark)
  document.documentElement.style.colorScheme = theme
  localStorage.setItem(THEME_STORAGE_KEY, theme)
}

export function StatusBar() {
  const sol = useSolPrice()
  const [theme, setTheme] = useState<Theme>('dark')

  useEffect(() => {
    setTheme(document.documentElement.classList.contains('dark') ? 'dark' : 'light')
  }, [])

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    applyTheme(next)
    setTheme(next)
  }

  return (
    <footer className="fixed bottom-0 left-0 right-0 z-30 flex h-10 items-center justify-between border-t border-border bg-background/95 px-4 text-xs text-muted-foreground backdrop-blur">
      <div className="flex items-center">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          aria-pressed={theme === 'light'}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="-my-1 flex size-10 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {theme === 'dark' ? (
            <Sun className="size-3.5" aria-hidden="true" />
          ) : (
            <Moon className="size-3.5" aria-hidden="true" />
          )}
        </button>
      </div>
      <div className="flex items-center">
        <span className="flex items-center gap-1">
          ≋ SOL: <span className="text-foreground">${sol.toFixed(2)}</span>
        </span>
      </div>
    </footer>
  )
}
