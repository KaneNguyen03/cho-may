'use client'

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

const Saying = createContext<(message: string) => void>(() => {})

/** How a control inside `Said` says what it did. */
export const useSay = () => useContext(Saying)

/**
 * The line that says what an admin's last change did. It stands above the list, outside every row, and takes the focus:
 * a change often takes its own row, with the button that was pressed, out of a filtered list, and a line inside that row would leave with it and be said to nobody.
 */
export function Said({ children }: { children: ReactNode }) {
  const [said, setSaid] = useState({ message: '', times: 0 })
  const line = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (said.message) line.current?.focus()
  }, [said])
  return (
    <Saying value={(message) => setSaid((before) => ({ message, times: before.times + 1 }))}>
      <p ref={line} tabIndex={-1} role="status" className="mb-4 border-l-3 border-pine bg-card px-4 py-3 empty:hidden">
        {said.message}
      </p>
      {children}
    </Saying>
  )
}
