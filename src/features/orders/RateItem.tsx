'use client'

import { unstable_rethrow } from 'next/navigation'
import { useActionState } from 'react'
import { Alert } from '../../ui/Alert'
import { Button } from '../../ui/Button'
import { Radio } from '../../ui/Choice'
import { Dialog } from '../../ui/Dialog'
import { TextArea } from '../../ui/Field'
import { useSay } from '../admin/Said'
import type { RateState } from './actions'

type RateItemProps = {
  act: (state: RateState, form: FormData) => Promise<RateState>
  item: string
  name: string
  longestReview: number
  text: Record<'rate' | 'named' | 'title' | 'stars' | 'words' | 'wordsHint' | 'send' | 'sending' | 'close' | 'done', string>
  stars: string[]
  said: Record<string, string>
}

/**
 * The form a buyer rates one delivered line with: one to five stars and, if they like, a few words. Once the rating is kept, the page shows it in the form's place,
 * and the line above the list says so and takes the focus: the form and the button that held the focus are gone by then.
 */
export function RateItem({ act, item, name, longestReview, text, stars, said }: RateItemProps) {
  const say = useSay()
  const [state, send, pending] = useActionState(async (before: RateState, form: FormData): Promise<RateState> => {
    try {
      const answer = await act(before, form)
      if (!answer.refused) say(text.done)
      return answer
    } catch (error) {
      unstable_rethrow(error)
      return { refused: 'unsure' }
    }
  }, {})
  const typed = state.typed ?? { rating: '', body: '' }
  const open = (
    <>
      {text.rate} <span className="sr-only">{text.named}</span>
    </>
  )
  return (
    <div className="mt-1 grid gap-2">
      {state.refused && <Alert tone="error">{said[state.refused] ?? said.unavailable}</Alert>}
      <div className="max-w-60">
        <Dialog open={open} title={text.title} close={text.close} pending={pending}>
          <p className="mt-4 font-serif text-lg/name font-medium wrap-anywhere">{name}</p>
          <form action={send} className="mt-4 grid gap-4">
            <input type="hidden" name="item" value={item} />
            <fieldset key={typed.rating}>
              <legend className="pb-1.5 text-md font-medium">{text.stars}</legend>
              <div className="grid grid-cols-3 gap-x-5">
                {stars.map((label, at) => (
                  <Radio key={label} name="rating" value={at + 1} label={label} required defaultChecked={typed.rating === String(at + 1)} />
                ))}
              </div>
            </fieldset>
            <TextArea key={typed.body} name="body" label={text.words} hint={text.wordsHint} maxLength={longestReview} defaultValue={typed.body} />
            <Button type="submit" className="w-full">
              {text.send}
            </Button>
          </form>
        </Dialog>
      </div>
      <p role="status" className="text-sm text-muted empty:hidden">
        {pending && text.sending}
      </p>
    </div>
  )
}
