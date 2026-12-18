import type { ComponentProps } from 'react'

type ChoiceProps = Omit<ComponentProps<'input'>, 'type'> & { label: string }

const box =
  'peer size-5 appearance-none border-[1.5px] border-ink bg-card checked:border-pine disabled:border-muted disabled:bg-wash'

function Choice({ type, label, ...props }: ChoiceProps & { type: 'checkbox' | 'radio' }) {
  return (
    <label className="tap inline-flex items-center gap-3 has-disabled:text-muted">
      <span className="relative grid size-5 shrink-0 place-items-center">
        <input
          {...props}
          type={type}
          className={`${box} ${type === 'radio' ? 'rounded-full checked:border-[6px]' : 'rounded-sm checked:bg-pine'}`}
        />
        {type === 'checkbox' && (
          <svg
            viewBox="0 0 24 24"
            className="pointer-events-none absolute hidden size-3.5 text-on-pine peer-checked:block peer-disabled:text-muted"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        )}
      </span>
      {label}
    </label>
  )
}

export function Checkbox(props: ChoiceProps) {
  return <Choice {...props} type="checkbox" />
}

export function Radio(props: ChoiceProps) {
  return <Choice {...props} type="radio" />
}
