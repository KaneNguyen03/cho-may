'use client'

import Link from 'next/link'
import type { ComponentProps } from 'react'

const base =
  'tap inline-flex min-h-control items-center justify-center rounded-sm font-semibold motion-safe:transition-colors locked:cursor-not-allowed locked:aria-busy:cursor-progress'

const variants = {
  primary: 'bg-pine px-6 text-on-pine hover:bg-ink locked:bg-wash locked:text-muted',
  danger: 'bg-brick px-6 text-card hover:bg-ink locked:bg-wash locked:text-muted',
  quiet:
    'px-1 text-ink underline decoration-[1.5px] underline-offset-[5px] hover:text-pine locked:text-muted locked:no-underline',
}

type Variant = { variant?: keyof typeof variants }

export function Button({
  variant = 'primary',
  pending = false,
  onClick,
  className = '',
  ...props
}: ComponentProps<'button'> & Variant & { pending?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      aria-busy={pending || undefined}
      aria-disabled={pending || undefined}
      onClick={pending ? (event) => event.preventDefault() : onClick}
      className={`${base} ${variants[variant]} ${className}`}
    />
  )
}

export function ButtonLink({ variant = 'primary', className = '', ...props }: ComponentProps<typeof Link> & Variant) {
  return <Link {...props} className={`${base} ${variants[variant]} ${className}`} />
}
