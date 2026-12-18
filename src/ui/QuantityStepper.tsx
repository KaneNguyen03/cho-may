'use client'

import { useState } from 'react'

type QuantityStepperProps = {
  labels: { quantity: string; decrease: string; increase: string }
  max: number
  min?: number
  value?: number
  defaultValue?: number
  name?: string
  disabled?: boolean
  onChange?: (value: number) => void
}

const button =
  'tap size-control text-xl -outline-offset-3 hover:bg-wash locked:cursor-not-allowed locked:bg-wash locked:text-muted motion-safe:transition-colors'

export function QuantityStepper({
  labels,
  max,
  min = 1,
  value,
  defaultValue = min,
  name,
  disabled = false,
  onChange,
}: QuantityStepperProps) {
  const [chosen, setChosen] = useState(defaultValue)
  const quantity = Math.min(Math.max(value ?? chosen, min), max)
  const step = (by: number, label: string, sign: string) => {
    const locked = disabled || (by < 0 ? quantity <= min : quantity >= max)
    const press = () => {
      setChosen(quantity + by)
      onChange?.(quantity + by)
    }
    return (
      <button
        type="button"
        aria-label={label}
        aria-disabled={locked || undefined}
        onClick={locked ? undefined : press}
        className={button}
      >
        {sign}
      </button>
    )
  }
  return (
    <div
      role="group"
      aria-label={labels.quantity}
      aria-disabled={disabled || undefined}
      className={`inline-flex overflow-hidden rounded-sm border-[1.5px] bg-card ${disabled ? 'border-line' : 'border-ink'}`}
    >
      {step(-1, labels.decrease, '−')}
      <output
        className={`grid size-control place-items-center border-x border-line font-semibold ${disabled ? 'bg-wash text-muted' : ''}`}
      >
        {quantity}
      </output>
      {name && <input type="hidden" name={name} value={quantity} disabled={disabled} />}
      {step(1, labels.increase, '+')}
    </div>
  )
}
