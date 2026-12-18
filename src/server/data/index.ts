import { sql } from 'drizzle-orm'
import { cacheLife } from 'next/cache'
import { templateId } from '../../../seed/template.mjs'
import { getDb } from '../db/client'
import { readHome } from './catalog'

export type { Home, HomeProduct } from './catalog'

export async function templateHome() {
  'use cache'
  cacheLife('hours')
  return readHome(getDb(), templateId)
}

export async function databaseAnswers() {
  await getDb().execute(sql`select 1`)
}
