import { dictionary } from '../../i18n/dictionaries'
import type { Locale } from '../../i18n/locales'
import { Alert } from '../../ui/Alert'
import { ButtonLink } from '../../ui/Button'
import { StatusBadge } from '../../ui/StatusBadge'
import { timeOf } from '../orders/OrdersView'
import { heading } from '../seller/Frame'
import { Figures } from '../seller/Home'
import { AdminFrame, Portrait } from './Frame'
import { myAudit, myQueue, myShops, myUsers } from './mine'
import { userTone } from './Users'

async function Overview({ locale }: { locale: Locale }) {
  const { admin: text, refused } = dictionary(locale)
  const [people, log, queue, stalls] = [await myUsers(), await myAudit(), await myQueue(), await myShops()]
  if (!('users' in people) || !('entries' in log) || !('products' in queue) || !('shops' in stalls)) return <Alert tone="error">{refused.resting}</Alert>
  if (people.refused || log.refused) return null
  const at = (path: string) => `/${locale}/admin${path}`
  const when = timeOf(locale)
  const figures = [
    { label: text.all, held: people.held, href: at('/users') },
    { label: text.status.active, held: people.counts.active, href: at('/users?status=active') },
    { label: text.status.suspended, held: people.counts.suspended, href: at('/users?status=suspended') },
    { label: text.audit, held: log.held, href: at('/audit') },
  ]
  const waiting = [
    { label: text.pendingProducts, held: queue.counts.pending ?? 0, href: at('/moderation') },
    { label: text.pendingShops, held: stalls.counts.pending ?? 0, href: at('/shops?status=pending') },
  ]
  return (
    <>
      <p className="max-w-[40em] text-lg">{text.lede}</p>
      <section aria-labelledby="cho-ban" className="mt-8">
        <h2 id="cho-ban" className={heading}>
          {text.waiting}
        </h2>
        <Figures figures={waiting} />
      </section>
      <section aria-labelledby="nguoi-dung" className="mt-8">
        <h2 id="nguoi-dung" className={heading}>
          {text.figures}
        </h2>
        <Figures figures={figures} />
      </section>
      <section aria-labelledby="moi-nhat" className="mt-10">
        <h2 id="moi-nhat" className={heading}>
          {text.newest}
        </h2>
        <ul className="divide-y divide-line">
          {people.users.slice(0, 4).map((user) => (
            <li key={user.id} className="grid grid-cols-[3.5rem_1fr] items-center gap-4 py-4">
              <Portrait picture={user.picture} name={user.name} />
              <div className="min-w-0">
                <p className="font-serif text-lg/name font-semibold wrap-anywhere">{user.name}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <StatusBadge status={userTone[user.status]}>{text.status[user.status]}</StatusBadge>
                  <span>{text.role[user.role]}</span>
                  <span className="text-muted wrap-anywhere">{user.email}</span>
                </p>
              </div>
            </li>
          ))}
        </ul>
        <ButtonLink href={at('/users')} variant="quiet">
          {text.manageUsers}
        </ButtonLink>
      </section>
      <section aria-labelledby="gan-day" className="mt-10">
        <h2 id="gan-day" className={heading}>
          {text.recent}
        </h2>
        {log.entries.length === 0 ? (
          <p className="mt-4 max-w-[40em] text-muted">{text.auditEmptyNote}</p>
        ) : (
          <ul className="divide-y divide-line">
            {log.entries.slice(0, 3).map((entry) => (
              <li key={entry.id} className="py-4">
                <p className="font-semibold wrap-anywhere">
                  {text.action[entry.action]}
                  {entry.target && <span className="font-normal"> · {entry.target}</span>}
                </p>
                <p className="mt-0.5 text-sm text-muted wrap-anywhere">
                  {when(entry.at)} · {entry.by}
                </p>
              </li>
            ))}
          </ul>
        )}
        <ButtonLink href={at('/audit')} variant="quiet">
          {text.allAudit}
        </ButtonLink>
      </section>
    </>
  )
}

export function AdminHome({ locale }: { locale: Locale }) {
  return (
    <AdminFrame locale={locale} part="overview">
      <Overview locale={locale} />
    </AdminFrame>
  )
}
