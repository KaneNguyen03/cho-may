import Image, { type StaticImageData } from 'next/image'
import Link from 'next/link'

type CategoryChipProps = { href: string; photo: string | StaticImageData; name: string }

export function CategoryChip({ href, photo, name }: CategoryChipProps) {
  return (
    <Link
      href={href}
      className="tap group flex w-20 shrink-0 flex-col items-center gap-2 py-0.5 text-center text-sm/name lg:w-28 lg:text-md/name"
    >
      <Image
        src={photo}
        alt=""
        width={84}
        height={84}
        className="size-16 rounded-full border border-line bg-card object-cover p-0.75 group-hover:border-pine motion-safe:transition-colors lg:size-21"
      />
      {name}
    </Link>
  )
}
