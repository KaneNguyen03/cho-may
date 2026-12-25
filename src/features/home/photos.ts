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

export const photo = (name: string): Picture | undefined =>
  library.has(name)
    ? { src: `/catalog/${name}-400.webp`, srcSet: `/catalog/${name}-400.webp 400w, /catalog/${name}-800.webp 800w` }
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
