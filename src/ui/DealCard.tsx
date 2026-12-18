import Image, { type StaticImageData } from 'next/image'
import Link from 'next/link'
import { Badge } from './Badge'
import { Price } from './Price'

type DealCardProps = {
  href: string
  photo: string | StaticImageData
  alt: string
  name: string
  vnd: number
  was: { vnd: number; label: string }
  left: string
}

export function DealCard({ href, photo, alt, name, vnd, was, left }: DealCardProps) {
  return (
    <Link href={href} className="tap relative block h-full rounded-md bg-card px-2 pt-2 pb-3 text-ink">
      <Image src={photo} alt={alt} width={400} height={400} className="aspect-square w-full rounded-sm object-cover" />
      <Badge className="absolute top-3.5 left-3.5">−{Math.round((1 - vnd / was.vnd) * 100)}%</Badge>
      <span className="mt-2.5 block font-serif text-base/name font-medium">{name}</span>
      <span className="mt-1.5 block">
        <Price vnd={vnd} was={was} />
      </span>
      <span className="mt-1 block text-sm font-semibold text-pine">{left}</span>
    </Link>
  )
}
