import { ESLint } from 'eslint'
import { expect, test } from 'vitest'

const eslint = new ESLint({ cwd: import.meta.dirname })
const importRules = ['no-restricted-imports', 'no-restricted-syntax']

async function refusals(filePath, line) {
  const [result] = await eslint.lintText(`${line}\n`, { filePath })
  return result.messages.filter((message) => importRules.includes(message.ruleId)).map((message) => message.ruleId)
}

test.each([
  ['src/app/api/ready/route.ts', "import { getDb } from '../../../server/db/client'"],
  ['src/features/home/HomeView.tsx', "import { products } from '../../server/db/schema'"],
  ['src/server/auth/session.ts', "import { getDb } from '../db/client'"],
  ['src/server/media.ts', "import { getDb } from './db/client'"],
  ['src/server/auth/session.ts', "export { getDb } from '../db/client'"],
  ['src/app/[locale]/page.tsx', "import pg from 'pg'"],
  ['src/proxy.ts', "import { sql } from 'drizzle-orm'"],
  ['src/i18n/locales.ts', "import { drizzle } from 'drizzle-orm/node-postgres'"],
  ['src/domain/time.ts', "import { cacheLife } from 'next/cache'"],
  ['src/domain/time.ts', "import { useState } from 'react'"],
  ['src/domain/time.ts', "import { templateHome } from '../server/data'"],
  ['src/domain/time.ts', "import { getDb } from '../server/db/client'"],
])('%s may not say: %s', { timeout: 20_000 }, async (file, line) => {
  expect(await refusals(file, line)).toEqual(['no-restricted-imports'])
})

test.each([
  ['src/app/[locale]/page.tsx', "const pg = await import('pg')"],
  ['src/app/[locale]/page.tsx', "const client = await import('../../server/db/client')"],
  ['src/server/auth/session.ts', "const client = await import('../db/client')"],
  ['src/features/home/HomeView.tsx', "const name = 'pg'\nconst pg = await import(name)"],
  ['src/features/home/HomeView.tsx', 'const pg = await import(`pg`)'],
  ['src/domain/time.ts', "const cache = await import('next/cache')"],
  ['src/domain/time.ts', "const text = await import('./text')"],
])('%s may not import on the fly: %s', { timeout: 20_000 }, async (file, line) => {
  expect(await refusals(file, line)).toEqual(['no-restricted-syntax'])
})

test.each([
  ['src/app/[locale]/page.tsx', "import { createRequire } from 'node:module'\nconst pg = createRequire(import.meta.url)('pg')"],
  ['src/features/home/HomeView.tsx', "import module from 'module'\nconst load = module.createRequire(import.meta.url)\nload('pg')"],
  ['src/app/api/ready/route.ts', "const client = process.getBuiltinModule('node:module').createRequire(import.meta.url)('../../../server/db/client')"],
  ['src/proxy.ts', "const load = process.getBuiltinModule('module')['createRequire'](import.meta.url)"],
  ['src/domain/time.ts', "import { createRequire } from 'node:module'\nconst pg = createRequire(import.meta.url)('pg')"],
])('%s may not load a module behind the import rules: %s', { timeout: 20_000 }, async (file, line) => {
  expect(await refusals(file, line)).not.toEqual([])
})

test.each([
  ['src/server/data/catalog.ts', "import { getDb } from '../db/client'"],
  ['src/server/data/index.ts', "const client = await import('../db/client')"],
  ['src/server/db/testing.ts', "import { drizzle } from 'drizzle-orm/node-postgres'"],
  ['src/app/[locale]/page.tsx', "import { templateHome } from '../../server/data'"],
  ['src/app/[locale]/page.tsx', "const gallery = await import('../../ui/Gallery')"],
  ['src/instrumentation.ts', "import { readEnv } from './server/db/env.mjs'"],
  ['src/app/api/ready/route.test.ts', "import { noDatabase } from '../../../server/db/testing'"],
  ['src/domain/time.ts', "import { fold } from './text'"],
])('%s may say: %s', { timeout: 20_000 }, async (file, line) => {
  expect(await refusals(file, line)).toEqual([])
})
