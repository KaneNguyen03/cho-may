'use client'

import { useActionState, useSyncExternalStore } from 'react'

const roles = ['buyer', 'seller', 'admin'] as const

export type DemoState = { refused?: string }
type DemoBarProps = {
  text: Record<(typeof roles)[number] | 'label' | 'invite' | 'roles' | 'timeLeft' | 'startOver' | 'signOut', string>
  refusals: Record<string, string>
  act: (state: DemoState, form: FormData) => Promise<DemoState>
  visitor?: { who: string; role?: string; signedIn: boolean; ends: number; minutesLeft: number }
}

function everyMinute(tick: () => void) {
  const timer = setInterval(tick, 60_000)
  return () => clearInterval(timer)
}

const role =
  'tap inline-flex min-h-11 items-center justify-center rounded-sm border border-on-pine/45 px-3 text-md font-medium hover:border-on-pine aria-pressed:border-on-pine aria-pressed:bg-on-pine aria-pressed:font-semibold aria-pressed:text-pine motion-safe:transition-colors'
const quiet = 'tap inline-flex min-h-11 items-center underline decoration-[1.5px] underline-offset-[5px] hover:text-ochre motion-safe:transition-colors'

function TimeLeft({ ends, minutesLeft, text }: { ends: number; minutesLeft: number; text: string }) {
  const asRendered = () => minutesLeft
  const minutes = useSyncExternalStore(everyMinute, () => Math.max(0, Math.floor((ends - Date.now()) / 60_000)), asRendered)
  return text.replace('{hours}', String(Math.floor(minutes / 60))).replace('{minutes}', String(minutes % 60))
}

export function DemoBar({ text, refusals, act, visitor }: DemoBarProps) {
  const [state, send, pending] = useActionState(act, {})
  return (
    <aside aria-label={text.label} className="bg-pine text-on-pine">
      <form
        action={send}
        aria-busy={pending || undefined}
        className="mx-auto grid max-w-290 gap-x-6 gap-y-2 px-5 py-3 text-sm aria-busy:cursor-progress lg:grid-cols-[1fr_auto_auto] lg:items-center lg:px-8 lg:py-2"
      >
        {visitor ? (
          <p>
            <b className="block font-semibold lg:inline">{visitor.who}</b>
            <span className="hidden px-2 lg:inline" aria-hidden="true">
              ·
            </span>
            <TimeLeft ends={visitor.ends} minutesLeft={visitor.minutesLeft} text={text.timeLeft} />
          </p>
        ) : (
          <p className="max-w-[46em]">{text.invite}</p>
        )}
        <div role="group" aria-label={text.roles} className="grid grid-cols-3 gap-2">
          {roles.map((each) => (
            <button key={each} type="submit" name="do" value={each} aria-pressed={visitor ? visitor.role === each : undefined} className={role}>
              {text[each]}
            </button>
          ))}
        </div>
        {visitor && (
          <div className="flex justify-end gap-5">
            {visitor.signedIn && (
              <button type="submit" name="do" value="sign-out" className={quiet}>
                {text.signOut}
              </button>
            )}
            <button type="submit" name="do" value="start-over" className={quiet}>
              {text.startOver}
            </button>
          </div>
        )}
        {state.refused && (
          <p role="alert" className="border-l-3 border-ochre pl-3 font-medium lg:col-span-3">
            {refusals[state.refused] ?? refusals.unavailable}
          </p>
        )}
      </form>
    </aside>
  )
}
