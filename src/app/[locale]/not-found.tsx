import { Suspense } from 'react'
import { NotFound } from '../../features/catalog/NotFound'
import { dictionary } from '../../i18n/dictionaries'

export default function LocaleNotFound() {
  return (
    <Suspense>
      <NotFound texts={{ vi: dictionary('vi').notFound, en: dictionary('en').notFound }} />
    </Suspense>
  )
}
