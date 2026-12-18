import type { ReactNode } from 'react'
import { fonts } from '../../ui/fonts'
import '../globals.css'

export default function StyleguideLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" className={fonts}>
      <body className="bg-paper font-sans text-ink">{children}</body>
    </html>
  )
}
