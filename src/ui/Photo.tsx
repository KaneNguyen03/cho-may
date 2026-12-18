import type { StaticImageData } from 'next/image'
import type { ComponentProps } from 'react'

export type PhotoFile = string | StaticImageData

type PhotoProps = Omit<ComponentProps<'img'>, 'src' | 'loading' | 'decoding'> & { photo: PhotoFile; alt: string }

export function Photo({ photo, alt, srcSet, sizes, ...props }: PhotoProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the image optimiser is off, and next/image drops a srcSet of ready-sized files
    <img
      {...props}
      src={typeof photo === 'string' ? photo : photo.src}
      srcSet={srcSet}
      sizes={srcSet && sizes}
      alt={alt}
      loading="lazy"
      decoding="async"
    />
  )
}
