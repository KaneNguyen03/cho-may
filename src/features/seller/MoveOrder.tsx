'use client'

import { unstable_rethrow } from 'next/navigation'
import { useActionState, useEffect, useRef } from 'react'
import { Alert } from '../../ui/Alert'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { TextArea } from '../../ui/Field'
import type { SellerState } from './actions'

type MoveOrderProps = {
  act: (state: SellerState, form: FormData) => Promise<SellerState>
  id: string
  next?: { to: string; label: string }
  cancellable: boolean
  longestReason: number
  text: Record<'note' | 'cancel' | 'cancelTitle' | 'cancelNote' | 'reason' | 'reasonHint' | 'confirm' | 'keep' | 'close' | 'moving', string>
  moved: Record<string, string>
  said: Record<string, string>
}

/**
 * What the seller of an order may do with it now: the one step forward, and a cancel that asks for its reason first. Both go to the same action, which lets src/domain decide.
 * After a move the note, which now tells where the order stands, takes the focus, because the button that was pressed is gone or has another name;
 * what was done is announced, and shown only while a further move remains: once none does, the note already says it.
 */
export function MoveOrder({ act, id, next, cancellable, longestReason, text, moved, said }: MoveOrderProps) {
  const [state, send, pending] = useActionState(async (before: SellerState, form: FormData): Promise<SellerState> => {
    try {
      return await act(before, form)
    } catch (error) {
      unstable_rethrow(error)
      return { refused: 'unsure' }
    }
  }, {})
  const reason = state.typed?.reason ?? ''
  const note = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (state.done) note.current?.focus()
  }, [state])
  return (
    <div className="mt-3 grid gap-3">
      {state.refused && <Alert tone="error">{said[state.refused] ?? said.unavailable}</Alert>}
      <p ref={note} tabIndex={-1} className="text-sm text-muted">
        {text.note}
      </p>
      {next && (
        <form action={send}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="to" value={next.to} />
          <Button type="submit" pending={pending} className="w-full">
            {next.label}
          </Button>
        </form>
      )}
      {cancellable && (
        <Dialog open={text.cancel} title={text.cancelTitle} close={text.close} variant="quiet" pending={pending}>
          <p className="mt-4">{text.cancelNote}</p>
          <form action={send} className="mt-4 grid gap-4">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="to" value="cancelled" />
            <TextArea key={reason} name="reason" label={text.reason} hint={text.reasonHint} required maxLength={longestReason} defaultValue={reason} error={state.refused === 'reason' ? said.reason : undefined} />
            <Button type="submit" variant="danger" className="w-full">
              {text.confirm}
            </Button>
          </form>
          <form method="dialog" className="mt-2">
            <Button type="submit" variant="quiet" className="w-full">
              {text.keep}
            </Button>
          </form>
        </Dialog>
      )}
      <p role="status" className={next || cancellable ? 'text-sm text-muted empty:hidden' : 'sr-only'}>
        {pending ? text.moving : state.done ? moved[state.done] : ''}
      </p>
    </div>
  )
}
