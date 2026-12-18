import type { Metadata } from 'next'
import { Be_Vietnam_Pro, Fraunces } from 'next/font/google'
import type { ReactNode } from 'react'
import './globals.css'

const fraunces = Fraunces({
  subsets: ['latin', 'vietnamese'],
  style: ['normal', 'italic'],
  axes: ['opsz'],
  variable: '--font-fraunces',
})

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-be-vietnam-pro',
})

export const metadata: Metadata = {
  title: 'Chợ Mây',
  description: 'Chợ Mây: chợ trực tuyến của những gian hàng nhỏ khắp ba miền.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" className={`${fraunces.variable} ${beVietnamPro.variable}`}>
      <body className="bg-paper font-sans text-ink">{children}</body>
    </html>
  )
}
