import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { longestDetail } from '../../server/data/audit'
import { Alert } from '../../ui/Alert'
import { Button, ButtonLink } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { Field } from '../../ui/Field'
import { List } from '../../ui/List'
import { Pagination } from '../../ui/Pagination'
import { StatusBadge } from '../../ui/StatusBadge'
import { Tabs } from '../../ui/Tabs'
import { CurrentInView } from '../catalog/CurrentInView'
import { only } from '../seller/Home'
import { change } from './actions'
import { Change } from './Change'
import { AdminFrame, Portrait } from './Frame'
import { myUsers } from './mine'
import { Said } from './Said'

type Asked = { locale: Locale; address: Promise<Record<string, unknown>> }

export const userTone = { active: 'delivered', suspended: 'cancelled' } as const
const dated = { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' } as const

async function TheUsers({ locale, address }: Asked) {
  const { admin: text, catalog, refused } = dictionary(locale)
  const { q, status, page: number } = await address
  const mine = await myUsers({ q, status, page: number })
  if (!('users' in mine)) return <Alert tone="error">{refused.resting}</Alert>
  if (mine.refused) return null
  const when = (moment: Date) => moment.toLocaleDateString(locale, dated)
  const to = (state?: string, at = 1, words = mine.q) => {
    const asked = new URLSearchParams({ ...(words && { q: words }), ...(state && { status: state }), ...(at > 1 && { page: String(at) }) })
    return `/${locale}/admin/users${asked.size > 0 ? `?${asked}` : ''}`
  }
  const tabs = [
    { href: to(), label: fill(text.tab, { label: text.all, count: mine.counts.active + mine.counts.suspended }), current: !mine.status },
    ...(['active', 'suspended'] as const).map((state) => ({ href: to(state), label: fill(text.tab, { label: text.status[state], count: mine.counts[state] }), current: state === mine.status })),
  ]
  const asked = { title: text.suspendTitle, reason: text.reason, hint: text.reasonHint, confirm: text.confirm, keep: text.keep, close: text.close, longest: longestDetail }
  const said = only(text, ['moving', 'done', 'said'])
  const rows = mine.users.map((user) => {
    const notes = [user.self && text.you, user.demo && text.demoAccount, user.shop && fill(text.ownsShop, { shop: user.shop })].filter(Boolean)
    const whose = <span className="sr-only">{fill(text.of, { name: user.name })}</span>
    return {
      key: user.id,
      cells: [
        <div key="user" className="grid grid-cols-[3.5rem_1fr] items-center gap-4">
          <Portrait picture={user.picture} name={user.name} />
          <div className="min-w-0">
            <p className="font-serif text-lg/name font-semibold wrap-anywhere">{user.name}</p>
            <p className="mt-0.5 text-sm text-muted wrap-anywhere">{user.email}</p>
            {notes.length > 0 && <p className="mt-0.5 text-sm text-muted wrap-anywhere">{notes.join(' · ')}</p>}
          </div>
        </div>,
        <span key="role">{text.role[user.role]}</span>,
        <StatusBadge key="status" status={userTone[user.status]}>
          {text.status[user.status]}
        </StatusBadge>,
        <span key="joined" className="text-sm">
          {when(user.joined)}
        </span>,
        user.self ? (
          <p key="act" className="text-sm text-muted">
            {text.yourself}
          </p>
        ) : user.status === 'suspended' ? (
          <Change key="act" act={change} send={{ do: 'reactivate', user: user.id }} label={<>{text.reactivate} {whose}</>} {...said} />
        ) : (
          <Change key="act" act={change} send={{ do: 'suspend', user: user.id }} label={<>{text.suspend} {whose}</>} ask={{ ...asked, note: fill(text.suspendNote, { name: user.name }) }} variant="quiet" {...said} />
        ),
      ],
    }
  })
  const columns = [{ label: text.columns.user, wide: true }, { label: text.columns.role }, { label: text.columns.status }, { label: text.columns.joined }, { label: text.columns.actions, wide: true, end: true }]
  return (
    <>
      <p className="max-w-[40em] text-lg">{text.usersLede}</p>
      <form action={`/${locale}/admin/users`} method="get" role="search" className="mt-6 grid grid-cols-[1fr_auto] items-end gap-3 lg:max-w-xl">
        <Field key={mine.q} name="q" type="search" label={text.search} defaultValue={mine.q} maxLength={60} autoComplete="off" />
        {mine.status && <input type="hidden" name="status" value={mine.status} />}
        <Button type="submit">{text.searchSubmit}</Button>
      </form>
      <div className="mt-6">
        <CurrentInView>
          <Tabs label={text.tabs} tabs={tabs} />
        </CurrentInView>
      </div>
      <p className="mt-4 flex flex-wrap items-center gap-x-4 text-sm text-muted">
        <span>{fill(text.found, { count: mine.found })}</span>
        {mine.q && (
          <ButtonLink href={to(mine.status, 1, '')} variant="quiet">
            {text.searchClear}
          </ButtonLink>
        )}
      </p>
      <div className="mt-2">
        <Said>
          {rows.length === 0 ? (
            <EmptyState title={text.noneTitle} action={<ButtonLink href={`/${locale}/admin/users`}>{text.all}</ButtonLink>}>
              {text.noneNote}
            </EmptyState>
          ) : (
            <List label={text.usersTitle} columns={columns} rows={rows} />
          )}
        </Said>
      </div>
      {mine.pages > 1 && (
        <div className="mt-6">
          <Pagination page={mine.page} pages={mine.pages} href={(at) => to(mine.status, at)} labels={{ nav: catalog.pages, previous: catalog.previous, next: catalog.next, status: fill(catalog.page, { page: mine.page, pages: mine.pages }) }} />
        </div>
      )}
    </>
  )
}

export function UserList({ locale, address }: Asked) {
  return (
    <AdminFrame locale={locale} part="users" title={dictionary(locale).admin.usersTitle}>
      <TheUsers locale={locale} address={address} />
    </AdminFrame>
  )
}
