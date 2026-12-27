'use client'

import { useEffect } from 'react'

/**
 * Names the browser tab after what a visitor's own sandbox shows. A catalogue page's metadata is written ahead of any visit, from the template, and cannot read the session:
 * a shop the visitor renamed, or a product only their sandbox has, would keep the template's title, or that of an address that leads nowhere.
 */
export function TabTitle({ title }: { title: string }) {
  useEffect(() => {
    document.title = title
  }, [title])
  return null
}
