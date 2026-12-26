import { photos } from '../../../seed/photos.mjs'

export type Picture = { src: string; srcSet: string }

const library = new Set(photos.map((credit) => credit.photo))

const covers: Record<string, string | undefined> = {
  'thoi-trang': 'giay-da',
  'nha-cua': 'binh-gom',
  'dac-san': 'ca-phe-hat',
  'dien-tu': 'tai-nghe',
  'lam-dep': 'xa-phong',
  'thu-cong': 'non-la',
  'van-phong-pham': 'but-may',
  'cay-canh': 'sen-da',
}

const uploaded = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const stored = (id: string) => ({ src: `/api/media/${id}`, srcSet: `/api/media/${id} 1200w` })

/** The files of a photograph: one of the licensed library by its name there, or one a seller uploaded by its id, which only a session of its own sandbox is served. */
export const photo = (name: string): Picture | undefined =>
  library.has(name)
    ? { src: `/catalog/${name}-400.webp`, srcSet: `/catalog/${name}-400.webp 400w, /catalog/${name}-800.webp 800w` }
    : uploaded.test(name)
      ? stored(name)
      : undefined

export const cover = (categorySlug: string) => photo(covers[categorySlug] ?? '')

export const ccBy = [
  {
    photo: 'am-tra',
    author: 'Gisela Francisco',
    source: 'https://commons.wikimedia.org/wiki/File:Asian_styled_teapot_and_cups.jpg',
    licence: 'CC BY 3.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/3.0/',
  },
  {
    photo: 'xa-phong',
    author: 'Malene Thyssen, simplified by HLHJ',
    source: 'https://commons.wikimedia.org/wiki/File:Handmade_soap_cropped_and_simplified.jpg',
    licence: 'CC BY 2.5',
    licenceUrl: 'https://creativecommons.org/licenses/by/2.5/',
  },
] as const
