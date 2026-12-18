import Link from 'next/link'
import type { ReactNode } from 'react'
import { Photo, type PhotoFile } from './Photo'

type ProductCardProps = {
  href: string
  photo: PhotoFile
  srcSet?: string
  alt: string
  name: string
  place: string
  price: ReactNode
  children?: ReactNode
}

export function ProductCard({ href, photo, srcSet, alt, name, place, price, children }: ProductCardProps) {
  return (
    <Link href={href} className="tap group block">
      <Photo
        photo={photo}
        srcSet={srcSet}
        sizes="(min-width: 60rem) 250px, (min-width: 40rem) 31vw, 45vw"
        alt={alt}
        width={400}
        height={500}
        className="aspect-4/5 w-full rounded-md bg-line object-cover"
      />
      <span className="block pt-3 font-serif text-lg/name font-medium decoration-1 underline-offset-4 group-hover:underline lg:text-xl/name lg:text-balance">
        {name}
      </span>
      <span className="mt-0.5 block text-sm text-muted">{place}</span>
      <span className="mt-2 block">{price}</span>
      {children && <span className="flex flex-wrap gap-x-3 text-sm text-muted">{children}</span>}
    </Link>
  )
}
