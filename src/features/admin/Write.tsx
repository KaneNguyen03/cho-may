'use client'

import { unstable_rethrow } from 'next/navigation'
import { startTransition, useActionState, useEffect, useRef, type ComponentProps, type ReactNode } from 'react'
import { Alert } from '../../ui/Alert'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Field, Select } from '../../ui/Field'
import type { AdminState } from './actions'
import { useSay } from './Said'

type Typed = Omit<ComponentProps<typeof Field>, 'name' | 'defaultValue' | 'error'> & { name: string; defaultValue?: string; options?: { value: string; label: string }[] }
type WriteProps = {
  act: (state: AdminState, form: FormData) => Promise<AdminState>
  send: Record<string, string>
  fields: Typed[]
  submit: string
  ask?: { open: ReactNode; title: string; close: string }
  moving: string
  done: Record<string, string>
  wrong: Record<string, string>
  said: Record<string, string>
}

/**
 * A form an admin types into: its fields, one button, and what was typed kept when it is refused. Set on the page, a field that was wrong says so under itself and takes the focus;
 * behind a button that opens it over the page, the form closes when it is sent and what was wrong is said beside that button, which stays.
 * What was done is said by the page's own line, in the same change of the page that clears the form and reads the list again, so the line never stands beside a refusal from before.
 */
export function Write({ act, send, fields, submit, ask, moving, done, wrong, said }: WriteProps) {
  const say = useSay()
  const [state, post, pending] = useActionState(async (before: AdminState, form: FormData): Promise<AdminState> => {
    try {
      const answer = await act(before, form)
      const made = answer.done
      if (made) startTransition(() => say(done[made] ?? ''))
      return answer
    } catch (error) {
      unstable_rethrow(error)
      return { refused: 'unsure', typed: Object.fromEntries(fields.map((field) => [field.name, String(form.get(field.name) ?? '')])) }
    }
  }, {})
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), [state])
  const marked = fields.filter((field) => state.refused === 'invalid' && state.fields?.includes(field.name)).map((field) => field.name)
  const outside = state.refused === 'invalid' ? (ask || marked.length === 0 ? (wrong[marked[0]] ?? said.unavailable) : undefined) : state.refused && (said[state.refused] ?? said.unavailable)
  const typed = (
    <form ref={form} action={post} className="grid gap-4">
      {Object.entries(send).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className={fields.length > 2 ? 'grid gap-4 sm:grid-cols-2' : 'grid gap-4'}>
        {fields.map(({ options, defaultValue, ...field }) => {
          const value = state.typed?.[field.name] ?? defaultValue ?? ''
          const shell = { ...field, defaultValue: value, error: !ask && marked.includes(field.name) ? wrong[field.name] : undefined }
          return options ? (
            <Select key={`${field.name}:${value}`} name={shell.name} label={shell.label} hint={shell.hint} error={shell.error} defaultValue={value}>
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          ) : (
            <Field key={`${field.name}:${value}`} {...shell} />
          )
        })}
      </div>
      <Button type="submit" pending={pending} className={ask ? 'w-full' : 'justify-self-start'}>
        {submit}
      </Button>
    </form>
  )
  return (
    <div className="grid gap-2">
      {outside && <Alert tone="error">{outside}</Alert>}
      {ask ? (
        <Dialog open={ask.open} title={ask.title} close={ask.close} variant="quiet" pending={pending}>
          <div className="mt-4">{typed}</div>
        </Dialog>
      ) : (
        typed
      )}
      <p role="status" className="text-sm text-muted empty:hidden">
        {pending ? moving : ''}
      </p>
    </div>
  )
}
