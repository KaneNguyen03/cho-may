import { sql } from 'drizzle-orm'
import { cacheLife } from 'next/cache'
import { templateId } from '../../../seed/template.mjs'
import { getDb } from '../db/client'
import { readCatalog, readHome } from './catalog'

export type { Catalog, CatalogProduct, Home, HomeProduct } from './catalog'

export async function templateCatalog() {
  'use cache'
  cacheLife('max')
  return readCatalog(getDb(), templateId)
}

export async function templateHome() {
  'use cache'
  cacheLife('max')
  return readHome(getDb(), templateId)
}

export async function databaseAnswers() {
  await getDb().execute(sql`select 1`)
}
