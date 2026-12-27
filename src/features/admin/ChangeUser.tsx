'use client'

import { unstable_rethrow } from 'next/navigation'
import { useActionState, useEffect, useRef } from 'react'
import { Alert } from '../../ui/Alert'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { TextArea } from '../../ui/Field'
import type { AdminState } from './actions'

type ChangeUserProps = {
  act: (state: AdminState, form: FormData) => Promise<AdminState>
  user: string
  suspended: boolean
  longestReason: number
  text: Record<'suspend' | 'of' | 'suspendTitle' | 'suspendNote' | 'reason' | 'reasonHint' | 'confirm' | 'keep' | 'close' | 'reactivate' | 'moving', string>
  done: Record<string, string>
  said: Record<string, string>
}

/**
 * What an admin may do with one account now: suspend it, after a question that asks for the reason, or reactivate it. Both go to the same action.
 * What was done is said in a status line that takes the focus, because the button that was pressed leaves the page with the state it changed.
 */
export function ChangeUser({ act, user, suspended, longestReason, text, done, said }: ChangeUserProps) {
  const [state, send, pending] = useActionState(async (before: AdminState, form: FormData): Promise<AdminState> => {
    try {
      return await act(before, form)
    } catch (error) {
      unstable_rethrow(error)
      return { refused: 'unsure' }
    }
  }, {})
  const status = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (state.done) status.current?.focus()
  }, [state])
  const reason = state.typed?.reason ?? ''
  const whose = <span className="sr-only">{text.of}</span>
  return (
    <div className="grid gap-2">
      {state.refused && <Alert tone="error">{said[state.refused] ?? said.unavailable}</Alert>}
      {suspended ? (
        <form action={send}>
          <input type="hidden" name="user" value={user} />
          <input type="hidden" name="do" value="reactivate" />
          <Button type="submit" pending={pending} className="w-full">
            {text.reactivate} {whose}
          </Button>
        </form>
      ) : (
        <Dialog open={<>{text.suspend} {whose}</>} title={text.suspendTitle} close={text.close} variant="quiet" pending={pending}>
          <p className="mt-4 wrap-anywhere">{text.suspendNote}</p>
          <form action={send} className="mt-4 grid gap-4">
            <input type="hidden" name="user" value={user} />
            <input type="hidden" name="do" value="suspend" />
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
      <p ref={status} tabIndex={-1} role="status" className="text-sm text-muted empty:hidden">
        {pending ? text.moving : state.done ? done[state.done] : ''}
      </p>
    </div>
  )
}
