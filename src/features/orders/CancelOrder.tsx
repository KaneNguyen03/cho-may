'use client'

import { unstable_rethrow } from 'next/navigation'
import { useActionState } from 'react'
import { Alert } from '../../ui/Alert'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import type { CancelState } from './actions'

type CancelOrderProps = {
  act: (state: CancelState, form: FormData) => Promise<CancelState>
  id: string
  text: Record<'cancel' | 'title' | 'note' | 'confirm' | 'keep' | 'close' | 'cancelling', string>
  said: Record<string, string>
}

export function CancelOrder({ act, id, text, said }: CancelOrderProps) {
  const [state, send, pending] = useActionState(async (before: CancelState, form: FormData): Promise<CancelState> => {
    try {
      return await act(before, form)
    } catch (error) {
      unstable_rethrow(error)
      return { refused: 'unsure' }
    }
  }, {})
  return (
    <div className="mt-4 grid gap-3">
      {state.refused && <Alert tone="error">{said[state.refused] ?? said.unavailable}</Alert>}
      <Dialog open={text.cancel} title={text.title} close={text.close} variant="danger" pending={pending}>
        <p className="mt-4">{text.note}</p>
        <form action={send} className="mt-6">
          <input type="hidden" name="id" value={id} />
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
      <p role="status" className="text-sm text-muted empty:hidden">
        {pending && text.cancelling}
      </p>
    </div>
  )
}
