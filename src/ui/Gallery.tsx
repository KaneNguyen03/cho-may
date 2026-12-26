'use client'

import { useState } from 'react'
import { Photo } from './Photo'

type GalleryPhoto = { src: string; srcSet?: string; alt: string; label: string }
type GalleryProps = { label: string; photos: GalleryPhoto[] }

function Large({ photo }: { photo: GalleryPhoto }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the image optimiser is off, and next/image drops a srcSet of ready-sized files
    <img
      src={photo.src}
      srcSet={photo.srcSet}
      sizes={photo.srcSet && '(min-width: 60rem) 540px, 100vw'}
      alt={photo.alt}
      width={800}
      height={800}
      fetchPriority="high"
      className="aspect-square w-full rounded-md bg-line object-cover"
    />
  )
}

export function Gallery({ label, photos }: GalleryProps) {
  const [chosen, setChosen] = useState(0)
  const shown = photos[chosen] ?? photos[0]
  if (!shown) return null
  return (
    <div role="group" aria-label={label}>
      <Large photo={shown} />
      {photos.length > 1 && (
        <ul className="mt-3 flex gap-3">
          {photos.map((photo, index) => (
            <li key={photo.src}>
              <button
                type="button"
                aria-label={photo.label}
                aria-pressed={photo === shown}
                onClick={() => setChosen(index)}
                className="tap block overflow-hidden rounded-sm border-[1.5px] border-line aria-pressed:border-pine"
              >
                <Photo photo={photo.src} alt="" width={64} height={64} className="size-16 object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
