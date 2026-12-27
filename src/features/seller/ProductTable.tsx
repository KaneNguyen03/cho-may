'use client'

import { unstable_rethrow } from 'next/navigation'
import { useActionState, useEffect, useRef } from 'react'
import { Alert } from '../../ui/Alert'
import { Button, ButtonLink } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { List } from '../../ui/List'
import { Photo } from '../../ui/Photo'
import { Price } from '../../ui/Price'
import { StatusBadge, type OrderState } from '../../ui/StatusBadge'
import type { SellerState } from './actions'

export type Row = {
  slug: string
  title: string
  status: string
  tone: OrderState
  reason?: string
  priceVnd: number
  dealPriceVnd: number | null
  stock: string
  soldOut: boolean
  sold?: string
  picture?: { src: string; srcSet?: string; alt: string }
  editHref: string
  move?: 'hide' | 'show'
  deleteNote: string
}
type Words = 'label' | 'product' | 'state' | 'price' | 'stock' | 'actions' | 'edit' | 'hide' | 'show' | 'delete' | 'deleteTitle' | 'deleteConfirm' | 'keep' | 'close' | 'was' | 'saving'
type ProductTableProps = {
  act: (state: SellerState, form: FormData) => Promise<SellerState>
  locale: string
  rows: Row[]
  done?: string
  text: Record<Words, string>
  messages: Record<string, string>
  said: Record<string, string>
}

export function ProductTable({ act, locale, rows, done, text, messages, said }: ProductTableProps) {
  const [state, send, pending] = useActionState(async (before: SellerState, form: FormData): Promise<SellerState> => {
    try {
      return await act(before, form)
    } catch (error) {
      unstable_rethrow(error)
      return { refused: 'unsure' }
    }
  }, {})
  const message = state.refused ? undefined : (state.done ?? done)
  const result = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (state.done || state.refused) result.current?.focus()
  }, [state])
  const named = (action: string, name: string) => (
    <>
      {action}
      <span className="sr-only"> {name}</span>
    </>
  )
  const cells = (row: Row) => [
    <div key="product" className="grid grid-cols-[4rem_1fr] items-center gap-3">
      <div>{row.picture && <Photo photo={row.picture.src} srcSet={row.picture.srcSet} sizes="64px" alt={row.picture.alt} width={400} height={500} className="aspect-4/5 w-full rounded-md bg-line object-cover" />}</div>
      <div className="min-w-0">
        <p className="font-serif text-lg/name font-semibold wrap-anywhere">{row.title}</p>
        {row.reason && <p className="mt-1 text-sm text-brick wrap-anywhere">{row.reason}</p>}
      </div>
    </div>,
    <StatusBadge key="state" status={row.tone}>
      {row.status}
    </StatusBadge>,
    <Price key="price" locale={locale} vnd={row.dealPriceVnd ?? row.priceVnd} was={row.dealPriceVnd === null ? undefined : { vnd: row.priceVnd, label: text.was }} />,
    <div key="stock">
      <p className={row.soldOut ? 'font-semibold text-brick' : undefined}>{row.stock}</p>
      {row.sold && <p className="text-sm text-muted">{row.sold}</p>}
    </div>,
    <div key="actions" className="flex flex-wrap items-center gap-x-5 lg:justify-end">
      <ButtonLink href={row.editHref} variant="quiet">
        {named(text.edit, row.title)}
      </ButtonLink>
      {row.move && (
        <form action={send}>
          <input type="hidden" name="product" value={row.slug} />
          <input type="hidden" name="do" value={row.move} />
          <Button type="submit" variant="quiet" pending={pending}>
            {named(text[row.move], row.title)}
          </Button>
        </form>
      )}
      <span className="inline-flex">
        <Dialog open={named(text.delete, row.title)} title={text.deleteTitle} close={text.close} variant="quiet" pending={pending}>
          <p className="mt-4 wrap-anywhere">{row.deleteNote}</p>
          <form action={send} className="mt-6">
            <input type="hidden" name="product" value={row.slug} />
            <input type="hidden" name="do" value="delete" />
            <Button type="submit" variant="danger" className="w-full">
              {text.deleteConfirm}
            </Button>
          </form>
          <form method="dialog" className="mt-2">
            <Button type="submit" variant="quiet" className="w-full">
              {text.keep}
            </Button>
          </form>
        </Dialog>
      </span>
    </div>,
  ]
  return (
    <>
      <div ref={result} tabIndex={-1} className="grid gap-3 pb-4 empty:hidden">
        {state.refused && <Alert tone="error">{said[state.refused] ?? said.unavailable}</Alert>}
        {message && messages[message] && <Alert>{messages[message]}</Alert>}
      </div>
      <p role="status" className="sr-only">
        {pending && text.saving}
      </p>
      <List
        label={text.label}
        columns={[{ label: text.product, wide: true }, { label: text.state }, { label: text.price }, { label: text.stock }, { label: text.actions, wide: true, end: true }]}
        rows={rows.map((row) => ({ key: row.slug, cells: cells(row) }))}
      />
    </>
  )
}
