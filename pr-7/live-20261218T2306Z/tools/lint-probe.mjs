import { ESLint } from 'eslint'
const eslint = new ESLint({ cwd: process.cwd() })
const cases = [
  ['src/server/auth/session.ts', "import { getDb } from '../db/client'"],
  ['src/server/x.ts', "import { getDb } from './db/client'"],
  ['src/app/[locale]/page.tsx', "const pg = await import('pg')"],
  ['src/app/[locale]/page.tsx', "const client = await import('../../server/db/client')"],
  ['src/app/[locale]/page.tsx', "const pg = require('pg')"],
  ['src/app/[locale]/page.tsx', "import pg = require('pg')"],
  ['src/app/[locale]/page.tsx', "export { getDb } from '../../server/db/client'"],
  ['src/domain/time.ts', "const next = await import('next/cache')"],
  ['src/features/home/HomeView.tsx', "const name = 'pg'; const pg = await import(name)"],
]
for (const [filePath, line] of cases) {
  const [result] = await eslint.lintText(`${line}\n`, { filePath })
  const rules = result.messages.filter((m) => m.severity === 2).map((m) => m.ruleId)
  console.log(`${rules.length ? 'REFUSED' : 'ALLOWED'}  ${filePath}: ${line}  ${rules.join(', ')}`)
}
