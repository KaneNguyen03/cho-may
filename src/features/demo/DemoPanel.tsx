import { Suspense } from 'react'
import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { getVisitor, orResting } from '../../server/auth/actor'
import { DemoBar } from '../../ui/DemoBar'
import { demo } from './actions'

async function TheVisitors({ locale }: { locale: Locale }) {
  const { demo: text, refused } = dictionary(locale)
  const visitor = await orResting(getVisitor)
  if (!visitor || 'refused' in visitor) return <DemoBar text={text} refusals={refused} act={demo} />
  const ends = visitor.expiresAt.getTime()
  const shown = {
    who: visitor.name ? fill(text.as, { name: visitor.name }) : text.guest,
    role: visitor.demo ? visitor.actor?.role : undefined,
    signedIn: Boolean(visitor.actor),
    ends,
    minutesLeft: Math.max(0, Math.floor((ends - Date.now()) / 60_000)),
  }
  return <DemoBar text={text} refusals={refused} act={demo} visitor={shown} />
}

export function DemoPanel({ locale }: { locale: Locale }) {
  const { demo: text, refused } = dictionary(locale)
  return (
    <Suspense fallback={<DemoBar text={text} refusals={refused} act={demo} />}>
      <TheVisitors locale={locale} />
    </Suspense>
  )
}
