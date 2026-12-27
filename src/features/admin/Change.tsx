'use client'

import { unstable_rethrow } from 'next/navigation'
import { useActionState, type ReactNode } from 'react'
import { Alert } from '../../ui/Alert'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { TextArea } from '../../ui/Field'
import type { AdminState } from './actions'
import { useSay } from './Said'

type Reason = { reason: string; hint: string; confirm: string; longest: number }
type Question = Reason & { title: string; note: string; keep: string; close: string }
type ChangeProps = {
  act: (state: AdminState, form: FormData) => Promise<AdminState>
  send: Record<string, string>
  label: ReactNode
  ask?: Reason | Question
  variant?: 'primary' | 'quiet' | 'danger'
  moving: string
  done: Record<string, string>
  said: Record<string, string>
}

/**
 * One change an admin may make to one row now. Without a reason it is one button; with one it is a field and a button, set on the page itself or, when it comes with a question, in a dialog.
 * Every change goes to the same action, which is told what to do by the fields sent with it. What was done is said by the page's own line, which stays when the row leaves;
 * what was refused is said here, beside the control that stays.
 */
export function Change({ act, send, label, ask, variant = 'primary', moving, done, said }: ChangeProps) {
  const say = useSay()
  const [state, submit, pending] = useActionState(async (before: AdminState, form: FormData): Promise<AdminState> => {
    try {
      const answer = await act(before, form)
      if (answer.done) say(done[answer.done] ?? '')
      return answer
    } catch (error) {
      unstable_rethrow(error)
      return { refused: 'unsure' }
    }
  }, {})
  const reason = state.typed?.reason ?? ''
  const onThePage = ask && !('title' in ask)
  const sent = Object.entries(send).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)
  const withAReason = ask && (
    <form action={submit} className="grid gap-4">
      {sent}
      <TextArea key={reason} name="reason" label={ask.reason} hint={ask.hint} required maxLength={ask.longest} defaultValue={reason} error={state.refused === 'reason' ? said.reason : undefined} />
      <Button type="submit" variant="danger" pending={pending} className="w-full">
        {ask.confirm}
      </Button>
    </form>
  )
  return (
    <div className="grid gap-2">
      {state.refused && !(onThePage && state.refused === 'reason') && <Alert tone="error">{said[state.refused] ?? said.unavailable}</Alert>}
      {!ask && (
        <form action={submit}>
          {sent}
          <Button type="submit" variant={variant} pending={pending} className="w-full">
            {label}
          </Button>
        </form>
      )}
      {onThePage && withAReason}
      {ask && 'title' in ask && (
        <Dialog open={label} title={ask.title} close={ask.close} variant={variant} pending={pending}>
          <p className="my-4 wrap-anywhere">{ask.note}</p>
          {withAReason}
          <form method="dialog" className="mt-2">
            <Button type="submit" variant="quiet" className="w-full">
              {ask.keep}
            </Button>
          </form>
        </Dialog>
      )}
      <p role="status" className="text-sm text-muted empty:hidden">
        {pending ? moving : ''}
      </p>
    </div>
  )
}
