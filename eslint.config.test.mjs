import { ESLint } from 'eslint'
import { expect, test } from 'vitest'

const eslint = new ESLint({ cwd: import.meta.dirname })

async function refusals(filePath, line) {
  const [result] = await eslint.lintText(`${line}\n`, { filePath })
  return result.messages.filter((message) => message.ruleId === 'no-restricted-imports')
}

test.each([
  ['src/app/api/ready/route.ts', "import { getDb } from '../../../server/db/client'"],
  ['src/features/home/HomeView.tsx', "import { products } from '../../server/db/schema'"],
  ['src/app/[locale]/page.tsx', "import pg from 'pg'"],
  ['src/proxy.ts', "import { sql } from 'drizzle-orm'"],
  ['src/i18n/locales.ts', "import { drizzle } from 'drizzle-orm/node-postgres'"],
  ['src/domain/time.ts', "import { cacheLife } from 'next/cache'"],
  ['src/domain/time.ts', "import { useState } from 'react'"],
  ['src/domain/time.ts', "import { templateHome } from '../server/data'"],
  ['src/domain/time.ts', "import { getDb } from '../server/db/client'"],
])('%s may not say: %s', { timeout: 20_000 }, async (file, line) => {
  expect(await refusals(file, line)).toHaveLength(1)
})

test.each([
  ['src/server/data/catalog.ts', "import { getDb } from '../db/client'"],
  ['src/server/db/testing.ts', "import { drizzle } from 'drizzle-orm/node-postgres'"],
  ['src/app/[locale]/page.tsx', "import { templateHome } from '../../server/data'"],
  ['src/instrumentation.ts', "import { readEnv } from './server/db/env.mjs'"],
  ['src/app/api/ready/route.test.ts', "import { noDatabase } from '../../../server/db/testing'"],
])('%s may say: %s', { timeout: 20_000 }, async (file, line) => {
  expect(await refusals(file, line)).toEqual([])
})
