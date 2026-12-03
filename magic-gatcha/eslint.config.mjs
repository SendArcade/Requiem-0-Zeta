import next from '@next/eslint-plugin-next'
import stylistic from '@stylistic/eslint-plugin'
import { defineConfig, globalIgnores } from 'eslint/config'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

// One config for every package in the repo:
//   .            Next.js app (React, single quotes, no semicolons)
//   api/         Hono worker on Cloudflare (double quotes, semicolons)
//   anchor/      Rust program plus a single deploy script
//
// `eslint-config-next` is deliberately not used: it pins eslint-plugin-react,
// -jsx-a11y and -import, none of which support ESLint 10 yet. The Next.js and
// React Hooks plugins underneath it do, so they are wired up directly.
const APP = ['**/*.{ts,tsx}']
const NOT_APP = ['api/**', 'anchor/**']
const API = ['api/**/*.ts']

export default defineConfig([
  globalIgnores([
    '**/node_modules/**',
    '.next/**',
    'anchor/target/**',
    'api/.wrangler/**',
    'next-env.d.ts',
    'public/**',
  ]),

  // Baseline TypeScript rules for every package.
  {
    files: ['**/*.{ts,tsx,mts,cts}'],
    extends: [tseslint.configs.recommended],
  },

  // Next.js and React Hooks rules, app only.
  {
    files: APP,
    ignores: NOT_APP,
    extends: [
      next.configs['core-web-vitals'],
      reactHooks.configs.flat['recommended-latest'],
    ],
    rules: {
      // react-hooks v7 added these three; they flag ~19 pre-existing spots under
      // components/. Kept as warnings so CI can gate on the rest of the ruleset
      // today; drop these overrides once the components are cleaned up.
      'react-hooks/purity': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
    },
  },

  // `api/` keeps its own house style: double quotes, semicolons, 2-space indent.
  {
    files: API,
    extends: [
      stylistic.configs['disable-legacy'],
      stylistic.configs.customize({
        indent: 2,
        quotes: 'double',
        semi: true,
        braceStyle: '1tbs',
        commaDangle: 'always-multiline',
        severity: 'error',
      }),
    ],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': 'error',
    },
  },
])
