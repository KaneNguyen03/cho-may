import type { StaticImageData } from 'next/image'
import amTra from '../../../design/looks/img/am-tra.jpg'
import binhGom from '../../../design/looks/img/binh-gom.jpg'
import butMay from '../../../design/looks/img/but-may.jpg'
import caPheHat from '../../../design/looks/img/ca-phe-hat.jpg'
import cocSu from '../../../design/looks/img/coc-su.jpg'
import dauTay from '../../../design/looks/img/dau-tay.jpg'
import giayDa from '../../../design/looks/img/giay-da.jpg'
import gioMay from '../../../design/looks/img/gio-may.jpg'
import kinhMat from '../../../design/looks/img/kinh-mat.jpg'
import matOng from '../../../design/looks/img/mat-ong.jpg'
import nonLa from '../../../design/looks/img/non-la.jpg'
import ot from '../../../design/looks/img/ot.jpg'
import phinCaPhe from '../../../design/looks/img/phin-ca-phe.jpg'
import senDa from '../../../design/looks/img/sen-da.jpg'
import taiNghe from '../../../design/looks/img/tai-nghe.jpg'
import tieuDen from '../../../design/looks/img/tieu-den.jpg'
import tuiDa from '../../../design/looks/img/tui-da.jpg'
import xaPhong from '../../../design/looks/img/xa-phong.jpg'

const library: Record<string, StaticImageData | undefined> = {
  'am-tra.jpg': amTra,
  'binh-gom.jpg': binhGom,
  'but-may.jpg': butMay,
  'ca-phe-hat.jpg': caPheHat,
  'coc-su.jpg': cocSu,
  'dau-tay.jpg': dauTay,
  'giay-da.jpg': giayDa,
  'gio-may.jpg': gioMay,
  'kinh-mat.jpg': kinhMat,
  'mat-ong.jpg': matOng,
  'non-la.jpg': nonLa,
  'ot.jpg': ot,
  'phin-ca-phe.jpg': phinCaPhe,
  'sen-da.jpg': senDa,
  'tai-nghe.jpg': taiNghe,
  'tieu-den.jpg': tieuDen,
  'tui-da.jpg': tuiDa,
  'xa-phong.jpg': xaPhong,
}

const covers: Record<string, string | undefined> = {
  'thoi-trang': 'giay-da.jpg',
  'nha-cua': 'binh-gom.jpg',
  'dac-san': 'ca-phe-hat.jpg',
  'dien-tu': 'tai-nghe.jpg',
  'lam-dep': 'xa-phong.jpg',
  'thu-cong': 'non-la.jpg',
  'van-phong-pham': 'but-may.jpg',
  'cay-canh': 'sen-da.jpg',
}

export const photo = (file: string) => library[file]

export const cover = (categorySlug: string) => library[covers[categorySlug] ?? '']

export const ccBy = [
  {
    photo: 'am-tra.jpg',
    author: 'Gisela Francisco',
    source: 'https://commons.wikimedia.org/wiki/File:Asian_styled_teapot_and_cups.jpg',
    licence: 'CC BY 3.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/3.0/',
  },
  {
    photo: 'phin-ca-phe.jpg',
    author: 'HungryHuy',
    source: 'https://commons.wikimedia.org/wiki/File:Vietnamese_coffee_brewing_with_metal_filter.jpg',
    licence: 'CC BY 2.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/2.0/',
    askedByAuthor: {
      site: 'https://www.hungryhuy.com/',
      originalPost: 'https://www.hungryhuy.com/vietnamese-coffee-recipe-cafe-sua-da-recipe/',
    },
  },
  {
    photo: 'xa-phong.jpg',
    author: 'Malene Thyssen, simplified by HLHJ',
    source: 'https://commons.wikimedia.org/wiki/File:Handmade_soap_cropped_and_simplified.jpg',
    licence: 'CC BY 2.5',
    licenceUrl: 'https://creativecommons.org/licenses/by/2.5/',
  },
] as const
