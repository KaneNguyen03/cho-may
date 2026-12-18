'use client'

import { useState } from 'react'

type QuantityStepperProps = {
  labels: { quantity: string; decrease: string; increase: string }
  max: number
  min?: number
  defaultValue?: number
  name?: string
  disabled?: boolean
  onChange?: (value: number) => void
}

const button =
  'tap size-control text-xl -outline-offset-3 hover:bg-wash disabled:cursor-not-allowed disabled:bg-wash disabled:text-muted motion-safe:transition-colors'

export function QuantityStepper({
  labels,
  max,
  min = 1,
  defaultValue = min,
  name,
  disabled = false,
  onChange,
}: QuantityStepperProps) {
  const within = (value: number) => Math.min(Math.max(value, min), max)
  const [value, setValue] = useState(within(defaultValue))
  const step = (by: number) => {
    const next = within(value + by)
    setValue(next)
    onChange?.(next)
  }
  return (
    <div className="inline-flex overflow-hidden rounded-sm border-[1.5px] border-ink bg-card has-[input:disabled]:border-line">
      <button
        type="button"
        aria-label={labels.decrease}
        disabled={disabled || value <= min}
        onClick={() => step(-1)}
        className={button}
      >
        −
      </button>
      <input
        readOnly
        name={name}
        value={value}
        disabled={disabled}
        inputMode="numeric"
        aria-label={labels.quantity}
        className="tap size-control border-x border-line text-center font-semibold -outline-offset-3 disabled:bg-wash disabled:text-muted"
      />
      <button
        type="button"
        aria-label={labels.increase}
        disabled={disabled || value >= max}
        onClick={() => step(1)}
        className={button}
      >
        +
      </button>
    </div>
  )
}
