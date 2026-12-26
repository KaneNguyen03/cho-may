'use client'

import { unstable_rethrow } from 'next/navigation'
import { useActionState, useEffect, useRef } from 'react'
import { Alert } from '../../ui/Alert'
import { Button, ButtonLink } from '../../ui/Button'
import { Field, Select, TextArea } from '../../ui/Field'
import type { SellerState } from './actions'
import { PhotoPicker, type LibraryPhoto, type OwnPhotos } from './PhotoPicker'
import { sendPhoto } from './sendPhoto'

type Words = 'fieldTitle' | 'fieldTitleHint' | 'fieldDescription' | 'fieldDescriptionHint' | 'category' | 'chooseCategory' | 'price' | 'priceHint' | 'dealPrice' | 'dealPriceHint' | 'stock' | 'stockHint' | 'photos' | 'photosHint' | 'submit' | 'cancel' | 'saving'
type ProductFormProps = {
  act: (state: SellerState, form: FormData) => Promise<SellerState>
  locale: string
  product?: { slug: string; title: string; description: string; category: string; priceVnd: number; dealPriceVnd: number | null; stock: number; photos: string[] }
  categories: { slug: string; name: string }[]
  library: LibraryPhoto[]
  own?: OwnPhotos
  most: number
  listHref: string
  text: Record<Words, string>
  picker: React.ComponentProps<typeof PhotoPicker>['text']
  wrong: Record<string, string>
  said: Record<string, string>
}

const typedFields = ['title', 'description', 'category', 'price', 'dealPrice', 'stock']
const shown = ['title', 'description', 'category', 'priceVnd', 'dealPriceVnd', 'stock', 'photos']

export function ProductForm({ act, locale, product, categories, library, own, most, listHref, text, picker, wrong, said }: ProductFormProps) {
  const [state, send, pending] = useActionState(async (before: SellerState, form: FormData): Promise<SellerState> => {
    try {
      return await act(before, form)
    } catch (error) {
      unstable_rethrow(error)
      return { refused: 'unsure', typed: Object.fromEntries(typedFields.map((field) => [field, String(form.get(field) ?? '')])) }
    }
  }, {})
  const saved = product && { title: product.title, description: product.description, category: product.category, price: String(product.priceVnd), dealPrice: product.dealPriceVnd === null ? '' : String(product.dealPriceVnd), stock: String(product.stock) }
  const typed: Partial<Record<string, string>> = { ...saved, ...state.typed }
  const marked = (state.fields ?? []).map((field) => (field === 'stockSeen' ? 'stock' : field)).filter((field) => shown.includes(field))
  const error = (field: string) => (marked.includes(field) ? wrong[field === 'description' ? 'productDescription' : field] : undefined)
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), [state])
  return (
    <form ref={form} action={send} className="mt-6 grid max-w-xl gap-5">
      <input type="hidden" name="locale" value={locale} />
      {product && <input type="hidden" name="product" value={product.slug} />}
      {product && <input type="hidden" name="stockSeen" value={product.stock} />}
      {state.refused && <Alert tone="error">{said[state.refused === 'invalid' && marked.length === 0 ? 'unavailable' : state.refused] ?? said.unavailable}</Alert>}
      <Field label={text.fieldTitle} name="title" maxLength={80} required defaultValue={typed.title} hint={text.fieldTitleHint} error={error('title')} />
      <TextArea label={text.fieldDescription} name="description" maxLength={500} rows={5} required defaultValue={typed.description} hint={text.fieldDescriptionHint} error={error('description')} />
      <Select key={typed.category ?? ''} label={text.category} name="category" required defaultValue={typed.category ?? ''} error={error('category') ?? (state.refused === 'category' ? wrong.category : undefined)}>
        <option value="" disabled>
          {text.chooseCategory}
        </option>
        {categories.map((category) => (
          <option key={category.slug} value={category.slug}>
            {category.name}
          </option>
        ))}
      </Select>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={text.price} name="price" inputMode="numeric" maxLength={13} required defaultValue={typed.price} hint={text.priceHint} error={error('priceVnd')} />
        <Field label={text.dealPrice} name="dealPrice" inputMode="numeric" maxLength={13} defaultValue={typed.dealPrice} hint={text.dealPriceHint} error={error('dealPriceVnd')} />
      </div>
      <Field label={text.stock} name="stock" inputMode="numeric" maxLength={5} required defaultValue={typed.stock} hint={text.stockHint} error={error('stock')} />
      <PhotoPicker name="photos" label={text.photos} hint={text.photosHint} error={error('photos')} library={library} chosen={state.photos ?? product?.photos ?? []} most={most} text={picker} own={own} send={sendPhoto} />
      <p className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Button type="submit" pending={pending}>
          {text.submit}
        </Button>
        <ButtonLink href={listHref} variant="quiet">
          {text.cancel}
        </ButtonLink>
      </p>
      <p role="status" className="text-sm text-muted empty:hidden">
        {pending && text.saving}
      </p>
    </form>
  )
}
