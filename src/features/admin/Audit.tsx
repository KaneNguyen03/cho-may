import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { Alert } from '../../ui/Alert'
import { ButtonLink } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { List } from '../../ui/List'
import { Pagination } from '../../ui/Pagination'
import { timeOf } from '../orders/OrdersView'
import { AdminFrame } from './Frame'
import { myAudit } from './mine'

type Asked = { locale: Locale; address: Promise<Record<string, unknown>> }

const named = 'block pb-0.5 text-xs font-semibold tracking-[0.12em] text-muted uppercase lg:hidden'

async function TheLog({ locale, address }: Asked) {
  const { admin: text, catalog, refused } = dictionary(locale)
  const { page: number } = await address
  const log = await myAudit({ page: number })
  if (!('entries' in log)) return <Alert tone="error">{refused.resting}</Alert>
  if (log.refused) return null
  const lede = <p className="max-w-[40em] text-lg">{text.auditLede}</p>
  if (log.held === 0)
    return (
      <>
        {lede}
        <div className="mt-6">
          <EmptyState title={text.auditEmptyTitle} action={<ButtonLink href={`/${locale}/admin/users`}>{text.manageUsers}</ButtonLink>}>
            {text.auditEmptyNote}
          </EmptyState>
        </div>
      </>
    )
  const when = timeOf(locale)
  const rows = log.entries.map((entry) => ({
    key: entry.id,
    cells: [
      <div key="action" className="min-w-0">
        <p className="font-serif text-lg/name font-semibold">{text.action[entry.action]}</p>
        <p className="mt-0.5 text-sm text-muted wrap-anywhere">{[entry.target, entry.targetEmail].filter(Boolean).join(' · ')}</p>
      </div>,
      <span key="when" className="text-sm">
        {when(entry.at)}
      </span>,
      <span key="by" className="text-sm wrap-anywhere">
        {entry.by}
      </span>,
      <p key="detail" className="wrap-anywhere">
        <span aria-hidden="true" className={named}>
          {text.auditColumns.detail}
        </span>
        {entry.detail ?? <span className="text-muted">{text.noDetail}</span>}
      </p>,
    ],
  }))
  const columns = [{ label: `${text.auditColumns.action} · ${text.auditColumns.target}`, wide: true }, { label: text.auditColumns.when }, { label: text.auditColumns.by }, { label: text.auditColumns.detail, wide: true }]
  return (
    <>
      {lede}
      <p className="mt-6 text-sm text-muted">{fill(text.lines, { count: log.held })}</p>
      <div className="mt-2">
        <List label={text.auditTitle} columns={columns} rows={rows} />
      </div>
      {log.pages > 1 && (
        <div className="mt-6">
          <Pagination page={log.page} pages={log.pages} href={(at) => `/${locale}/admin/audit${at > 1 ? `?page=${at}` : ''}`} labels={{ nav: catalog.pages, previous: catalog.previous, next: catalog.next, status: fill(catalog.page, { page: log.page, pages: log.pages }) }} />
        </div>
      )}
    </>
  )
}

export function AuditLog({ locale, address }: Asked) {
  return (
    <AdminFrame locale={locale} part="audit" title={dictionary(locale).admin.auditTitle}>
      <TheLog locale={locale} address={address} />
    </AdminFrame>
  )
}
