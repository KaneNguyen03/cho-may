'use server'

import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'
import { defaultLocale, isLocale } from '../../i18n/locales'
import { getActor, orResting } from '../../server/auth/actor'
import { longestReason, moveOrder, type MoveAnswer } from '../../server/data/orders'
import { createProduct, deleteProduct, saveProduct, showOrHide, type ProductAnswer } from '../../server/data/products'
import { openShop, saveShop, type ShopAnswer } from '../../server/data/shops'

export type SellerState = { refused?: string; fields?: string[]; done?: string; typed?: Record<string, string>; photos?: string[] }

const typedIn = (form: FormData, field: string, longest: number) => {
  const value = form.get(field)
  return typeof value === 'string' ? value.slice(0, longest) : ''
}
const amount = (typed: string) => (/^(?:\d{1,10}|\d{1,3}(?:[ .,]\d{3}){1,3})$/.test(typed.trim()) ? Number(typed.replace(/[ .,]/g, '')) : Number.NaN)
const chosen = (form: FormData, field: string) =>
  form
    .getAll(field)
    .filter((each) => typeof each === 'string')
    .slice(0, 8)
    .map((each) => each.slice(0, 60))

export async function sendShop(_: SellerState, form: FormData): Promise<SellerState> {
  if (!(form instanceof FormData)) return { refused: 'unavailable' }
  const typed = { name: typedIn(form, 'name', 400), description: typedIn(form, 'description', 3_000), province: typedIn(form, 'province', 60) }
  const photos = chosen(form, 'picture')
  const asked = { ...typed, picture: photos[0] ?? null }
  const write = form.get('do') === 'open' ? openShop : saveShop
  const answer: { shop?: string; refused?: string; fields?: string[] } = await orResting<ShopAnswer>(async () => write(await getActor(), asked))
  if (answer.refused === 'resting') return { refused: 'unsure', typed, photos }
  if (answer.refused) return { refused: answer.refused === 'full' ? 'shopsFull' : answer.refused, fields: answer.fields, typed, photos }
  refresh()
  return { done: 'saved' }
}

export async function sendProduct(_: SellerState, form: FormData): Promise<SellerState> {
  if (!(form instanceof FormData)) return { refused: 'unavailable' }
  const typed = {
    title: typedIn(form, 'title', 700),
    description: typedIn(form, 'description', 4_500),
    category: typedIn(form, 'category', 130),
    price: typedIn(form, 'price', 20),
    dealPrice: typedIn(form, 'dealPrice', 20),
    stock: typedIn(form, 'stock', 20),
  }
  const photos = chosen(form, 'photos')
  const product = typedIn(form, 'product', 130)
  const asked = { title: typed.title, description: typed.description, category: typed.category, priceVnd: amount(typed.price), dealPriceVnd: typed.dealPrice.trim() ? amount(typed.dealPrice) : null, stock: amount(typed.stock), photos }
  const answer: Omit<ProductAnswer, 'refused'> & { refused?: string } = await orResting<ProductAnswer>(async () => {
    const actor = await getActor()
    return product ? saveProduct(actor, { ...asked, product, stockSeen: amount(typedIn(form, 'stockSeen', 20)) }) : createProduct(actor, asked)
  })
  if (answer.refused === 'resting') return { refused: 'unsure', typed, photos }
  if (answer.refused) return { refused: answer.refused, fields: answer.fields, typed, photos }
  const locale = typedIn(form, 'locale', 5)
  redirect(`/${isLocale(locale) ? locale : defaultLocale}/seller/products?done=${product ? (answer.sentIn ? 'pending' : 'saved') : 'created'}`)
}

export async function changeProduct(_: SellerState, form: FormData): Promise<SellerState> {
  if (!(form instanceof FormData)) return { refused: 'unavailable' }
  const [product, what] = [typedIn(form, 'product', 130), form.get('do')]
  const answer: Omit<ProductAnswer, 'refused'> & { refused?: string } = await orResting<ProductAnswer>(async () => {
    const actor = await getActor()
    if (what === 'delete') return deleteProduct(actor, { product })
    return what === 'show' || what === 'hide' ? showOrHide(actor, { product, shown: what === 'show' }) : { refused: 'invalid' }
  })
  if (answer.refused === 'resting') return { refused: 'unsure' }
  if (answer.refused !== 'invalid') refresh()
  if (answer.refused) return { refused: answer.refused === 'invalid' ? 'unavailable' : answer.refused }
  if (what === 'delete') return { done: answer.hidden ? 'hidden' : 'deleted' }
  return { done: what === 'show' ? 'shown' : 'hid' }
}

export async function sendMove(_: SellerState, form: FormData): Promise<SellerState> {
  if (!(form instanceof FormData)) return { refused: 'unavailable' }
  const [id, to] = [typedIn(form, 'id', 40), typedIn(form, 'to', 12)]
  const typed = { reason: typedIn(form, 'reason', longestReason * 8) }
  const answer: Omit<MoveAnswer, 'refused'> & { refused?: string } = await orResting<MoveAnswer>(async () => moveOrder(await getActor(), { id, to, ...(to === 'cancelled' && typed) }))
  if (answer.refused === 'resting') return { refused: 'unsure', typed }
  if (answer.refused !== 'invalid') refresh()
  if (answer.refused) return { refused: answer.refused === 'invalid' ? (answer.fields?.includes('reason') ? 'reason' : 'unavailable') : answer.refused, typed }
  return { done: answer.moved }
}
