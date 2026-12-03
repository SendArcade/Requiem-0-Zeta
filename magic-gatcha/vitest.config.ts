import { fileURLToPath } from 'node:url'
import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('.', import.meta.url)),
    },
  },
  test: {
    // `api/` is a separate package with its own lockfile, deps and vitest
    // config — `yarn --cwd api test` runs those.
    exclude: [...configDefaults.exclude, 'api/**', 'anchor/**'],
    // Components resolve the active gacha config at module load, so tests that
    // import them need a configured config public key.
    env: {
      NEXT_PUBLIC_GACHA_CONFIG: 'GACHAwq4s6Htz8WnCNQGZJT5CrdscojDyiNwY725A6Nk',
      NEXT_PUBLIC_GACHA_CONFIGS:
        '["GACHAwq4s6Htz8WnCNQGZJT5CrdscojDyiNwY725A6Nk"]',
      NEXT_PUBLIC_GACHA_NONCES: '["0"]',
    },
  },
})
