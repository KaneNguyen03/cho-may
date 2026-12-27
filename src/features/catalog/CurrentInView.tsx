'use client'

import { useEffect, useRef, type ReactNode } from 'react'

export function CurrentInView({ children }: { children: ReactNode }) {
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const current = strip.current?.querySelector<HTMLElement>('[aria-current="page"]')
    const list = current?.closest('ul')
    if (!current || !list) return
    const offset = current.getBoundingClientRect().left - list.getBoundingClientRect().left
    list.scrollLeft += offset - (list.clientWidth - current.offsetWidth) / 2
    const say = () => {
      list.dataset.scrolled = String(list.scrollLeft > 0)
    }
    say()
    list.addEventListener('scroll', say, { passive: true })
    return () => list.removeEventListener('scroll', say)
  })
  return <div ref={strip}>{children}</div>
}
