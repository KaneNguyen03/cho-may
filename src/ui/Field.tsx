import { useId, type ComponentProps, type ReactNode } from 'react'

const box =
  'tap h-control w-full rounded-sm border-[1.5px] border-ink bg-card px-3.5 text-ink placeholder:text-muted disabled:border-line disabled:bg-wash disabled:text-muted aria-invalid:border-brick'

type Shell = { label: string; hint?: string; error?: string }
type Native<Tag extends 'input' | 'select' | 'textarea'> = Omit<ComponentProps<Tag>, 'id' | 'className' | 'aria-invalid' | 'aria-describedby'>

function Labelled({ id, label, hint, error, children }: Shell & { id: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="block pb-1.5 text-md font-medium">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} role="alert" className="pt-1.5 text-sm font-medium text-brick">
          {error}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className="pt-1.5 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  )
}

function described(id: string, { hint, error }: Shell) {
  return {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined,
  }
}

export function Field({ label, hint, error, ...props }: Shell & Native<'input'>) {
  const id = useId()
  const shell = { label, hint, error }
  return (
    <Labelled id={id} {...shell}>
      <input {...props} {...described(id, shell)} className={box} />
    </Labelled>
  )
}

export function Select({ label, hint, error, children, ...props }: Shell & Native<'select'>) {
  const id = useId()
  const shell = { label, hint, error }
  return (
    <Labelled id={id} {...shell}>
      <span className="relative block">
        <select {...props} {...described(id, shell)} className={`appearance-none pr-10 ${box}`}>
          {children}
        </select>
        <svg
          viewBox="0 0 24 24"
          className="pointer-events-none absolute top-1/2 right-3.5 size-5 -translate-y-1/2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </span>
    </Labelled>
  )
}

export function TextArea({ label, hint, error, ...props }: Shell & Native<'textarea'>) {
  const id = useId()
  const shell = { label, hint, error }
  return (
    <Labelled id={id} {...shell}>
      <textarea {...props} {...described(id, shell)} className={`block min-h-28 py-2.5 ${box.replace('h-control ', '')}`} />
    </Labelled>
  )
}
