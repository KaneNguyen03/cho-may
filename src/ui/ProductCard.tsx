import Image, { type StaticImageData } from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'

type ProductCardProps = {
  href: string
  photo: string | StaticImageData
  alt: string
  name: string
  place: string
  price: ReactNode
  children?: ReactNode
}

export function ProductCard({ href, photo, alt, name, place, price, children }: ProductCardProps) {
  return (
    <Link href={href} className="tap group block">
      <Image
        src={photo}
        alt={alt}
        width={400}
        height={500}
        className="aspect-4/5 w-full rounded-md bg-line object-cover"
      />
      <span className="block pt-3 font-serif text-lg/name font-medium decoration-1 underline-offset-4 group-hover:underline lg:text-xl/name">
        {name}
      </span>
      <span className="mt-0.5 block text-sm text-muted">{place}</span>
      <span className="mt-2 block">{price}</span>
      {children && <span className="flex flex-wrap gap-x-3 text-sm text-muted">{children}</span>}
    </Link>
  )
}
