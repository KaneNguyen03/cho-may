'use client'

import { useId, useRef, type ComponentProps, type ReactNode } from 'react'
import { Button } from './Button'

type DialogProps = { open: ReactNode; title: string; close: string; variant?: ComponentProps<typeof Button>['variant']; pending?: boolean; children: ReactNode }

/** A button that opens a question over the page. It closes on its close button, on a press outside it, on Escape, and when a form inside it is sent. */
export function Dialog({ open, title, close, variant = 'primary', pending = false, children }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const pressedOutside = useRef(false)
  const heading = useId()
  return (
    <>
      <Button variant={variant} pending={pending} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()} className="w-full">
        {open}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={heading}
        onPointerDown={(event) => {
          pressedOutside.current = event.target === event.currentTarget
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget && pressedOutside.current) event.currentTarget.close()
        }}
        onSubmit={(event) => event.currentTarget.close()}
        className="fixed inset-x-0 top-auto bottom-0 max-h-[85dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-md border-t border-ink bg-paper text-left text-ink backdrop:bg-ink/50 lg:inset-0 lg:m-auto lg:max-w-md lg:rounded-md lg:border"
      >
        <div className="px-5 pt-2 pb-6">
          <div className="flex items-center justify-between gap-4 border-b border-ink">
            <h2 id={heading} className="font-serif text-2xl/display font-semibold">
              {title}
            </h2>
            <button type="button" aria-label={close} onClick={() => dialog.current?.close()} className="tap -mr-3 grid size-control place-items-center text-2xl/none hover:text-pine">
              <span aria-hidden="true">×</span>
            </button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  )
}
