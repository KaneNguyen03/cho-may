import type { ReactNode } from 'react'

const star = 'm12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8L12 3.5z'

type StarsProps = { label: string; value?: number; children?: ReactNode }

export function Stars({ label, value, children }: StarsProps) {
  const filled = value === undefined ? [true] : [1, 2, 3, 4, 5].map((nth) => nth <= Math.round(value))
  return (
    <span className="inline-flex items-center gap-1">
      <span role="img" aria-label={label} className="inline-flex text-pine">
        {filled.map((on, index) => (
          <svg
            key={index}
            viewBox="0 0 24 24"
            className="size-3.5"
            fill={on ? 'currentColor' : 'none'}
            stroke={on ? undefined : 'currentColor'}
            strokeWidth="1.5"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={star} />
          </svg>
        ))}
      </span>
      {children && <span aria-hidden="true">{children}</span>}
    </span>
  )
}
