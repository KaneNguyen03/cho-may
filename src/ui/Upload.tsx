'use client'

import { useRef } from 'react'
import { Button } from './Button'

export type UploadState = { is: 'idle' } | { is: 'sending' } | { is: 'refused'; said: string } | { is: 'done'; said: string }
type UploadProps = {
  label: string
  sending: string
  hint: string
  accept: string
  state: UploadState
  locked?: boolean
  onFile?: (file: File) => void
}

/**
 * A button that asks the device for one file and says under it what became of the file: it is being sent, it was refused and why, or it was taken.
 * It sends nothing and keeps nothing itself; the file goes to `onFile`, and the same file can be chosen again after a refusal.
 */
export function Upload({ label, sending, hint, accept, state, locked = false, onFile }: UploadProps) {
  const input = useRef<HTMLInputElement>(null)
  const busy = state.is === 'sending'
  return (
    <div>
      <input
        ref={input}
        type="file"
        accept={accept}
        hidden
        onChange={(event) => {
          const [file] = event.currentTarget.files ?? []
          event.currentTarget.value = ''
          if (file) onFile?.(file)
        }}
      />
      <Button variant="quiet" pending={busy} disabled={locked} onClick={() => input.current?.click()}>
        {label}
      </Button>
      <p role="status" className={`text-sm font-medium empty:hidden ${busy ? 'text-muted' : 'text-pine'}`}>
        {busy ? sending : state.is === 'done' ? state.said : ''}
      </p>
      <p role="alert" className="text-sm font-medium text-brick empty:hidden">
        {state.is === 'refused' ? state.said : ''}
      </p>
      <p className="pt-1.5 text-sm text-muted">{hint}</p>
    </div>
  )
}
