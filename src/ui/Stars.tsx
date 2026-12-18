import type { ReactNode } from 'react'

const star = 'm12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8L12 3.5z'

type StarsProps = { value: number; label: string; compact?: boolean; children?: ReactNode }

export function Stars({ value, label, compact = false, children }: StarsProps) {
  const filled = compact ? [true] : [1, 2, 3, 4, 5].map((nth) => nth <= Math.round(value))
  return (
    <span className="inline-flex items-center gap-1">
      <span role="img" aria-label={label} className="inline-flex">
        {filled.map((on, index) => (
          <svg
            key={index}
            viewBox="0 0 24 24"
            className={`size-3.5 ${on ? 'text-pine' : 'text-line'}`}
            fill="currentColor"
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
