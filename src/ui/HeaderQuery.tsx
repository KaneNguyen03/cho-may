'use client'

import { useEffect, useRef, type ComponentProps } from 'react'
import { longestQuery, tidyQuery } from '../domain/text'

export function HeaderQuery(props: ComponentProps<'input'>) {
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const { pathname, search } = window.location
    if (box.current && !box.current.value && pathname.endsWith('/search'))
      box.current.value = tidyQuery(new URLSearchParams(search).get('q') ?? '')
  }, [])
  return <input ref={box} type="search" name="q" autoComplete="off" maxLength={longestQuery} {...props} />
}
