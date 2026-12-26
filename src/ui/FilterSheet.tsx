'use client'

import { useId, useRef, type ReactNode } from 'react'

type FilterSheetProps = { label: string; title: string; close: string; children: ReactNode }

export function FilterSheet({ label, title, close, children }: FilterSheetProps) {
  const sheet = useRef<HTMLDialogElement>(null)
  const pressedOutside = useRef(false)
  const heading = useId()
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => sheet.current?.showModal()}
        className="tap inline-flex min-h-control items-center gap-2 rounded-sm border-[1.5px] border-ink bg-card px-4 font-semibold hover:bg-wash motion-safe:transition-colors"
      >
        <svg
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M4 7h9m5 0h2M4 17h3m5 0h8" />
          <circle cx="15.5" cy="7" r="2.5" />
          <circle cx="9.5" cy="17" r="2.5" />
        </svg>
        {label}
      </button>
      <dialog
        ref={sheet}
        aria-labelledby={heading}
        onPointerDown={(event) => {
          pressedOutside.current = event.target === event.currentTarget
        }}
        onClick={(event) => {
          const outside = event.target === event.currentTarget && pressedOutside.current
          if (outside || (event.target as Element).closest('a')) event.currentTarget.close()
        }}
        onSubmit={(event) => event.currentTarget.close()}
        className="fixed inset-x-0 top-auto bottom-0 max-h-[85dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-md border-t border-ink bg-paper text-ink backdrop:bg-ink/50 lg:inset-0 lg:m-auto lg:max-w-md lg:rounded-md lg:border"
      >
        <div className="px-5 pt-2 pb-6">
          <div className="flex items-center justify-between gap-4 border-b border-ink">
            <h2 id={heading} className="font-serif text-2xl/display font-semibold">
              {title}
            </h2>
            <button
              type="button"
              aria-label={close}
              onClick={() => sheet.current?.close()}
              className="tap -mr-3 grid size-control place-items-center text-2xl/none hover:text-pine"
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  )
}
