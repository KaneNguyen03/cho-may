'use client'

import { Fragment, useSyncExternalStore } from 'react'
import { hoursMinutesSeconds, secondsToVietnamMidnight } from '../../domain/time'
import { fill } from '../../i18n/fill'

function everySecond(tick: () => void) {
  const timer = setInterval(tick, 1000)
  return () => clearInterval(timer)
}

const currentSecond = () => Math.floor(Date.now() / 1000)
const unknownBeforeHydration = () => null
const twoDigits = (value: number) => String(value).padStart(2, '0')

export function Countdown({ label, spoken }: { label: string; spoken: string }) {
  const second = useSyncExternalStore(everySecond, currentSecond, unknownBeforeHydration)
  const left = second === null ? null : hoursMinutesSeconds(secondsToVietnamMidnight(second * 1000))
  const digits = left ? [left.hours, left.minutes, left.seconds].map(twoDigits) : ['--', '--', '--']
  return (
    <p className="col-start-2 row-span-2 row-start-1 text-right">
      <span className="block text-xs tracking-[0.1em] uppercase">{label}</span>
      {left && <span className="sr-only">{fill(spoken, left)}</span>}
      <span aria-hidden="true" className="font-serif text-3xl/[1.2] font-semibold tabular-nums lg:text-4xl/[1.2]">
        {digits.map((part, index) => (
          <Fragment key={index}>
            {index > 0 && <i className="px-0.75 text-ochre not-italic">:</i>}
            <b className="font-semibold">{part}</b>
          </Fragment>
        ))}
      </span>
    </p>
  )
}
