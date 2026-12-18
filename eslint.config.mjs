import { defineConfig } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

const database = ['pg', 'drizzle-orm', 'drizzle-orm/*', '**/server/db/*', '!**/server/db/env.mjs']

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ['src/**'],
    ignores: ['src/server/data/**', 'src/server/db/**', '**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: database, message: 'Only the data layer, src/server/data, reaches the database.' }] },
      ],
    },
  },
  {
    files: ['src/domain/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [...database, 'next', 'next/*', 'react', 'react/*', 'react-dom', 'react-dom/*', '**/server/**'],
              message: 'src/domain holds pure rules: nothing from Next.js, React, the database or src/server.',
            },
          ],
        },
      ],
    },
  },
])
