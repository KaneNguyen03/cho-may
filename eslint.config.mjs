import { defineConfig } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

const database = String.raw`^(pg|drizzle-orm)(/|$)|(^|/)db/(?!env\.mjs$)`
const outsideDomain = String.raw`^(next|react|react-dom)(/|$)|(^|/)server(/|$)|${database}`
const inSelector = (pattern) => pattern.replaceAll('/', String.raw`\x2F`)

const onlyTheDataLayer = 'Only the data layer, src/server/data, reaches the database.'
const pureRules = 'src/domain holds pure rules: nothing from Next.js, React, the database or src/server.'
const readable = 'A dynamic import names its module in plain quotes, so that the import rules can read it.'
const byImport = 'Load a module with import, never through node:module, so that the import rules can read it.'
const noLoader = { regex: '^(node:)?module$', message: byImport }
const noRequire = [
  { selector: 'Identifier[name=/^(createRequire|getBuiltinModule)$/]', message: byImport },
  { selector: 'Literal[value=/^(createRequire|getBuiltinModule)$/]', message: byImport },
]

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ['src/**'],
    ignores: ['src/server/data/**', 'src/server/db/**', '**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ regex: database, message: onlyTheDataLayer }, noLoader] }],
      'no-restricted-syntax': [
        'error',
        { selector: 'ImportExpression[source.type!="Literal"]', message: readable },
        { selector: `ImportExpression[source.value=/${inSelector(database)}/]`, message: onlyTheDataLayer },
        ...noRequire,
      ],
    },
  },
  {
    files: ['src/domain/**'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ regex: outsideDomain, message: pureRules }, noLoader] }],
      'no-restricted-syntax': ['error', { selector: 'ImportExpression', message: pureRules }, ...noRequire],
    },
  },
])
