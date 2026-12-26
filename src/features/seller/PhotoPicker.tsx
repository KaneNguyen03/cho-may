'use client'

import { useState } from 'react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Photo } from '../../ui/Photo'

export type LibraryPhoto = { photo: string; alt: string; src: string; srcSet: string }
type PhotoPickerProps = {
  name: string
  label: string
  hint: string
  error?: string
  library: LibraryPhoto[]
  chosen: string[]
  most: number
  text: Record<'choose' | 'library' | 'chosen' | 'cover' | 'remove' | 'doneChoosing' | 'noPhoto' | 'close', string>
}

const counted = (text: string, values: Record<string, number>) => text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key]))

/**
 * Chooses photographs from the licensed library and from nowhere else: the form sends only their names there, and the server checks each one again.
 * The first one chosen is the cover. With room for one, choosing another replaces it.
 */
export function PhotoPicker({ name, label, hint, error, library, chosen: before, most, text }: PhotoPickerProps) {
  const [chosen, setChosen] = useState(before)
  const files = new Map(library.map((file) => [file.photo, file]))
  const full = chosen.length >= most && most > 1
  const pick = (photo: string) =>
    setChosen((now) => {
      if (now.includes(photo)) return now.filter((each) => each !== photo)
      return most === 1 ? [photo] : now.length < most ? [...now, photo] : now
    })
  return (
    <fieldset className="min-w-0">
      <legend className="block pb-1.5 text-md font-medium">{label}</legend>
      {chosen.map((photo) => (
        <input key={photo} type="hidden" name={name} value={photo} />
      ))}
      {chosen.length === 0 && <p className="text-muted">{text.noPhoto}</p>}
      <ul className="flex flex-wrap gap-3 empty:hidden">
        {chosen.flatMap((photo, at) => {
          const file = files.get(photo)
          if (!file) return []
          return [
            <li key={photo} className="w-24">
              <Photo photo={file.src} srcSet={file.srcSet} sizes="96px" alt={file.alt} width={400} height={400} className="aspect-square w-full rounded-md border border-line bg-line object-cover" />
              {most > 1 && <p className="pt-1 text-xs font-semibold tracking-[0.12em] text-pine uppercase">{at === 0 ? text.cover : `${at + 1}`}</p>}
              <button type="button" onClick={() => pick(photo)} className="tap inline-flex items-center text-sm underline decoration-[1.5px] underline-offset-[5px] hover:text-pine">
                {counted(text.remove, { number: at + 1 })}
              </button>
            </li>,
          ]
        })}
      </ul>
      <div className="mt-2 inline-flex">
        <Dialog open={text.choose} title={text.library} close={text.close} variant="quiet">
          <ul className="mt-3 grid grid-cols-3 gap-2">
            {library.map((file) => {
              const on = chosen.includes(file.photo)
              return (
                <li key={file.photo}>
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-disabled={full && !on ? true : undefined}
                    onClick={() => pick(file.photo)}
                    className="tap relative block w-full rounded-md border-[3px] border-transparent aria-disabled:opacity-45 aria-pressed:border-pine"
                  >
                    <Photo photo={file.src} srcSet={file.srcSet} sizes="140px" alt={file.alt} width={400} height={400} className="aspect-square w-full rounded-sm bg-line object-cover" />
                    {on && (
                      <span aria-hidden="true" className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-pine text-sm font-semibold text-on-pine">
                        ✓
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
          <div className="sticky bottom-0 -mx-5 mt-4 -mb-6 flex items-center justify-between gap-4 border-t border-line bg-paper px-5 py-3">
            <p role="status" className="text-sm text-muted">
              {counted(text.chosen, { count: chosen.length, most })}
            </p>
            <Button onClick={(event) => event.currentTarget.closest('dialog')?.close()}>{text.doneChoosing}</Button>
          </div>
        </Dialog>
      </div>
      {error && (
        <p role="alert" className="pt-1.5 text-sm font-medium text-brick">
          {error}
        </p>
      )}
      <p className="pt-1.5 text-sm text-muted">{hint}</p>
    </fieldset>
  )
}
