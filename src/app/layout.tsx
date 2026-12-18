import type { Metadata } from 'next'
import { Fraunces } from 'next/font/google'
import type { ReactNode } from 'react'
import './globals.css'

const fraunces = Fraunces({
  subsets: ['latin', 'vietnamese'],
  style: ['normal', 'italic'],
  axes: ['opsz'],
  variable: '--font-fraunces',
})

export const metadata: Metadata = {
  title: 'Chợ Mây',
  description: 'Chợ Mây: chợ trực tuyến của những gian hàng nhỏ khắp ba miền.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" className={fraunces.variable}>
      <body className="bg-paper text-ink">{children}</body>
    </html>
  )
}
