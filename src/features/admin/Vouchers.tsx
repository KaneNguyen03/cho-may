import { firstDay, lastDay } from '../../domain/voucher'
import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { Alert } from '../../ui/Alert'
import { List } from '../../ui/List'
import { StatusBadge } from '../../ui/StatusBadge'
import { written } from '../checkout/Bill'
import { only } from '../seller/Home'
import { change, write } from './actions'
import { Change } from './Change'
import { AdminFrame } from './Frame'
import { myVouchers } from './mine'
import { Said } from './Said'
import { Write } from './Write'

const inVietnam = { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' } as const
const aDay = 86_400_000

async function TheVouchers({ locale }: { locale: Locale }) {
  const { admin, refused } = dictionary(locale)
  const text = admin.vouchers
  const mine = await myVouchers()
  if (!('vouchers' in mine)) return <Alert tone="error">{refused.resting}</Alert>
  if (mine.refused) return null
  const said = { ...only(admin, ['moving', 'done']), said: { ...admin.said, missing: admin.said.gone, ...text.said } }
  const dong = written(locale)
  const aMonthOn = new Date(Date.parse(`${mine.today}T00:00:00Z`) + 30 * aDay).toISOString().slice(0, 10)
  const fields = [
    { name: 'code', label: text.code, hint: text.codeHint, maxLength: 20, required: true, autoComplete: 'off', autoCapitalize: 'characters' },
    { name: 'kind', label: text.kind, options: [{ value: 'percent', label: text.percent }, { value: 'fixed', label: text.fixed }], defaultValue: 'percent' },
    { name: 'value', label: text.value, hint: text.valueHint, maxLength: 13, required: true, inputMode: 'numeric' as const },
    { name: 'maxDiscountVnd', label: text.cap, hint: text.capHint, maxLength: 13, inputMode: 'numeric' as const },
    { name: 'minSpendVnd', label: text.minSpend, hint: text.minSpendHint, maxLength: 13, required: true, inputMode: 'numeric' as const, defaultValue: '0' },
    { name: 'usageLimit', label: text.uses, hint: text.usesHint, maxLength: 7, required: true, inputMode: 'numeric' as const, defaultValue: '100' },
    { name: 'starts', label: text.starts, type: 'date', min: firstDay, max: lastDay, required: true, defaultValue: mine.today },
    { name: 'ends', label: text.ends, hint: text.endsHint, type: 'date', min: firstDay, max: lastDay, required: true, defaultValue: aMonthOn },
  ]
  const rows = mine.vouchers.map((voucher) => {
    const gives = voucher.kind === 'fixed' ? fill(text.givesFixed, { amount: dong(voucher.value) }) : fill(text.givesPercent, { value: voucher.value })
    const within = [voucher.maxDiscountVnd === null ? '' : fill(text.upTo, { amount: dong(voucher.maxDiscountVnd) }), voucher.minSpendVnd > 0 ? fill(text.from, { amount: dong(voucher.minSpendVnd) }) : text.anySpend]
    return {
      key: voucher.code,
      cells: [
        <p key="code" className="font-serif text-lg/name font-semibold wrap-anywhere">
          {voucher.code}
        </p>,
        <p key="gives">
          {gives}
          <span className="block text-sm text-muted">{within.filter(Boolean).join(' · ')}</span>
        </p>,
        <span key="dates" className="text-sm">
          {fill(text.dates, { from: voucher.startsAt.toLocaleDateString(locale, inVietnam), to: new Date(voucher.endsAt.getTime() - 1).toLocaleDateString(locale, inVietnam) })}
        </span>,
        <span key="uses" className="text-sm">
          {fill(text.used, { used: voucher.usedCount, limit: voucher.usageLimit })}
        </span>,
        <StatusBadge key="status" status={voucher.closed === null ? 'delivered' : voucher.closed === 'not-started' ? 'pending' : 'cancelled'}>
          {text.state[voucher.closed === null || voucher.closed === 'already-used' || voucher.closed === 'below-minimum' ? 'on' : voucher.closed]}
        </StatusBadge>,
        voucher.active ? <Change key="act" act={change} send={{ do: 'switchOff', code: voucher.code }} label={<>{text.switchOff} <span className="sr-only">{fill(text.of, { code: voucher.code })}</span></>} variant="quiet" {...said} /> : <span key="act" />,
      ],
    }
  })
  const columns = [{ label: text.columns.code, wide: true }, { label: text.columns.gives, wide: true }, { label: text.columns.dates, wide: true }, { label: text.columns.uses }, { label: text.columns.status }, { label: text.columns.actions, wide: true, end: true }]
  return (
    <>
      <p className="max-w-[40em] text-lg">{text.lede}</p>
      <div className="mt-6">
        <Said>
          <section aria-labelledby="new-code" className="max-w-2xl">
            <h2 id="new-code" className="font-serif text-2xl/display font-semibold">
              {text.newTitle}
            </h2>
            <div className="mt-3">{mine.room > 0 ? <Write act={write} send={{ do: 'newVoucher' }} fields={fields} submit={text.create} wrong={text.wrong} {...said} /> : <p className="text-muted">{text.full}</p>}</div>
          </section>
          <div className="mt-8">
            <List label={text.label} columns={columns} rows={rows} />
          </div>
        </Said>
      </div>
    </>
  )
}

export function VoucherList({ locale }: { locale: Locale }) {
  return (
    <AdminFrame locale={locale} part="vouchers" title={dictionary(locale).admin.vouchers.title}>
      <TheVouchers locale={locale} />
    </AdminFrame>
  )
}
