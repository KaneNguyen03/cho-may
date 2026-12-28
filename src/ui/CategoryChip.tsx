import Link from 'next/link'
import { Photo, type PhotoFile } from './Photo'

type CategoryChipProps = { href: string; photo?: PhotoFile; name: string }

const round = 'size-16 rounded-full border border-line group-hover:border-pine motion-safe:transition-colors lg:size-21'

export function CategoryChip({ href, photo, name }: CategoryChipProps) {
  return (
    <Link
      href={href}
      className="tap group flex w-20 shrink-0 flex-col items-center gap-2 py-0.5 text-center text-sm/name lg:w-28 lg:text-md/name"
    >
      {photo ? (
        <Photo photo={photo} alt="" width={84} height={84} className={`${round} bg-card object-cover p-0.75`} />
      ) : (
        <span aria-hidden="true" className={`${round} grid place-items-center bg-wash font-serif text-2xl/none font-semibold text-pine italic lg:text-3xl/none`}>
          {[...name.trim()][0]?.toLocaleUpperCase('vi')}
        </span>
      )}
      {name}
    </Link>
  )
}
