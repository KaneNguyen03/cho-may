'use client'

import { unstable_rethrow } from 'next/navigation'
import { useActionState, useEffect, useRef } from 'react'
import { Alert } from '../../ui/Alert'
import { Button } from '../../ui/Button'
import { Field, Select, TextArea } from '../../ui/Field'
import type { SellerState } from './actions'
import { PhotoPicker, type LibraryPhoto } from './PhotoPicker'

type Words = 'name' | 'nameHint' | 'description' | 'descriptionHint' | 'province' | 'chooseProvince' | 'picture' | 'pictureHint' | 'saved' | 'saving' | 'submit'
type ShopFormProps = {
  act: (state: SellerState, form: FormData) => Promise<SellerState>
  opening: boolean
  shop?: { name: string; description: string; province: string; picture: string | null }
  provinces: readonly string[]
  library: LibraryPhoto[]
  text: Record<Words, string>
  picker: React.ComponentProps<typeof PhotoPicker>['text']
  wrong: Record<string, string>
  said: Record<string, string>
}

const shown = ['name', 'description', 'province', 'picture']

export function ShopForm({ act, opening, shop, provinces, library, text, picker, wrong, said }: ShopFormProps) {
  const [state, send, pending] = useActionState(async (before: SellerState, form: FormData): Promise<SellerState> => {
    try {
      return await act(before, form)
    } catch (error) {
      unstable_rethrow(error)
      return { refused: 'unsure', typed: Object.fromEntries(['name', 'description', 'province'].map((field) => [field, String(form.get(field) ?? '')])) }
    }
  }, {})
  const typed = { ...shop, ...state.typed }
  const marked = (state.fields ?? []).filter((field) => shown.includes(field))
  const error = (field: string) => (marked.includes(field) ? wrong[field] : undefined)
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), [state])
  return (
    <form ref={form} action={send} className="mt-6 grid max-w-xl gap-5">
      <input type="hidden" name="do" value={opening ? 'open' : 'save'} />
      {state.refused && <Alert tone="error">{said[state.refused === 'invalid' && marked.length === 0 ? 'unavailable' : state.refused] ?? said.unavailable}</Alert>}
      {state.done && <Alert>{text.saved}</Alert>}
      <Field label={text.name} name="name" maxLength={40} required defaultValue={typed.name} hint={text.nameHint} error={error('name')} />
      <TextArea label={text.description} name="description" maxLength={300} rows={4} required defaultValue={typed.description} hint={text.descriptionHint} error={error('description')} />
      <Select key={typed.province ?? ''} label={text.province} name="province" required defaultValue={typed.province ?? ''} error={error('province')}>
        <option value="" disabled>
          {text.chooseProvince}
        </option>
        {provinces.map((province) => (
          <option key={province}>{province}</option>
        ))}
      </Select>
      <PhotoPicker name="picture" label={text.picture} hint={text.pictureHint} error={error('picture')} library={library} chosen={state.photos ?? (shop?.picture ? [shop.picture] : [])} most={1} text={picker} />
      <Button type="submit" pending={pending} className="justify-self-start">
        {text.submit}
      </Button>
      <p role="status" className="text-sm text-muted empty:hidden">
        {pending && text.saving}
      </p>
    </form>
  )
}
