import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { longestDetail } from '../../server/data/audit'
import { Alert } from '../../ui/Alert'
import { ButtonLink } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { List } from '../../ui/List'
import { Pagination } from '../../ui/Pagination'
import { Photo } from '../../ui/Photo'
import { Price } from '../../ui/Price'
import { Stars } from '../../ui/Stars'
import { StatusBadge } from '../../ui/StatusBadge'
import { Tabs } from '../../ui/Tabs'
import { CurrentInView } from '../catalog/CurrentInView'
import { photo } from '../home/photos'
import { only, productTone } from '../seller/Home'
import { change } from './actions'
import { Change } from './Change'
import { AdminFrame } from './Frame'
import { myQueue } from './mine'
import { Said } from './Said'

type Asked = { locale: Locale; address: Promise<Record<string, unknown>> }

const states = ['pending', 'active', 'rejected', 'hidden'] as const

async function TheQueue({ locale, address }: Asked) {
  const { admin, seller, catalog, refused } = dictionary(locale)
  const text = admin.moderation
  const { show, page: number } = await address
  const mine = await myQueue({ show, page: number })
  if (!('products' in mine)) return <Alert tone="error">{refused.resting}</Alert>
  if (mine.refused) return null
  const to = (list: string, at = 1) => {
    const asked = new URLSearchParams({ ...(list !== 'pending' && { show: list }), ...(at > 1 && { page: String(at) }) })
    return `/${locale}/admin/moderation${asked.size > 0 ? `?${asked}` : ''}`
  }
  const ofAState = states.filter((state) => state === 'pending' || mine.counts[state] || state === mine.show).map((state) => ({ href: to(state), label: fill(admin.tab, { label: seller.status[state], count: mine.counts[state] ?? 0 }), current: mine.show === state }))
  const tabs = [ofAState[0], { href: to('ratings'), label: text.ratings, current: mine.show === 'ratings' }, ...ofAState.slice(1)]
  const said = { ...only(admin, ['moving', 'done']), said: { ...admin.said, missing: admin.said.gone, state: admin.said.moved } }
  const products = mine.products.map((product) => {
    const picture = photo(product.photo ?? '')
    const waits = product.status === 'pending'
    return {
      key: product.slug,
      cells: [
        <div key="product" className="grid grid-cols-[4rem_1fr] items-center gap-3">
          <div>{picture && <Photo photo={picture.src} srcSet={picture.srcSet} sizes="64px" alt={product.alt ?? ''} width={400} height={500} className="aspect-4/5 w-full rounded-md bg-line object-cover" />}</div>
          <div className="min-w-0">
            <p className="font-serif text-lg/name font-semibold wrap-anywhere">{product.title}</p>
            <p className="mt-0.5 text-sm text-muted wrap-anywhere">{product.shopName}</p>
            {product.status === 'rejected' && product.rejectionReason && <p className="mt-0.5 text-sm text-brick wrap-anywhere">{fill(text.reasonWas, { reason: product.rejectionReason })}</p>}
          </div>
        </div>,
        <Price key="price" locale={locale} vnd={product.dealPriceVnd ?? product.priceVnd} was={product.dealPriceVnd === null ? undefined : { vnd: product.priceVnd, label: text.was }} />,
        <StatusBadge key="status" status={productTone[product.status]}>
          {seller.status[product.status]}
        </StatusBadge>,
        <ButtonLink key="act" href={`/${locale}/admin/moderation/product?slug=${product.slug}`} variant={waits ? 'primary' : 'quiet'} className={waits ? 'w-full lg:w-auto' : ''}>
          {waits ? text.review : text.view} <span className="sr-only">{fill(text.of, { name: product.title })}</span>
        </ButtonLink>,
      ],
    }
  })
  const ratings = (mine.ratings?.reviews ?? []).map((rating) => ({
    key: rating.id,
    cells: [
      <div key="rating" className="min-w-0">
        <Stars label={fill(text.starsOf, { rating: rating.rating })} value={rating.rating} />
        <p className="mt-0.5 text-sm text-muted wrap-anywhere">{fill(text.by, { author: rating.author, product: rating.title })}</p>
        <p className="mt-1 wrap-anywhere">{rating.body || <span className="text-muted">{text.noWords}</span>}</p>
      </div>,
      <StatusBadge key="status" status={rating.status === 'visible' ? 'delivered' : 'cancelled'}>
        {rating.status === 'visible' ? text.shown : text.hiddenNow}
      </StatusBadge>,
      rating.status === 'visible' ? (
        <Change
          key="act"
          act={change}
          send={{ do: 'hideRating', review: rating.id }}
          label={<>{text.hide} <span className="sr-only">{fill(text.hideOf, { author: rating.author, product: rating.title })}</span></>}
          ask={{ title: text.hideTitle, note: text.hideNote, reason: text.hideReason, hint: admin.reasonHint, confirm: text.hideConfirm, keep: text.hideKeep, close: admin.close, longest: longestDetail }}
          variant="quiet"
          {...said}
        />
      ) : (
        <span key="act" />
      ),
    ],
  }))
  const shown = mine.ratings ?? mine
  const none = mine.show === 'ratings' ? <p className="py-8 text-muted">{text.ratingsNone}</p> : mine.show === 'pending' ? (
    <EmptyState title={text.emptyTitle} action={<ButtonLink href={to('active')}>{text.toActive}</ButtonLink>}>
      {text.emptyNote}
    </EmptyState>
  ) : (
    <EmptyState title={text.noneTitle} action={<ButtonLink href={to('pending')}>{seller.status.pending}</ButtonLink>}>
      {text.noneNote}
    </EmptyState>
  )
  const columns = [{ label: text.columns.product, wide: true }, { label: text.columns.price }, { label: text.columns.status }, { label: text.columns.actions, wide: true, end: true }]
  const ratingColumns = [{ label: text.columns.rating, wide: true }, { label: text.columns.status }, { label: text.columns.actions, wide: true, end: true }]
  return (
    <>
      <p className="max-w-[40em] text-lg">{text.lede}</p>
      <div className="mt-6">
        <CurrentInView>
          <Tabs label={text.tabs} tabs={tabs} />
        </CurrentInView>
      </div>
      <div className="mt-6">
        <Said>
          {products.length + ratings.length === 0 && none}
          {mine.show === 'ratings' && ratings.length > 0 && <List label={text.ratingsLabel} columns={ratingColumns} rows={ratings} />}
          {mine.show !== 'ratings' && products.length > 0 && <List label={fill(text.label, { state: seller.status[mine.status] })} columns={columns} rows={products} />}
        </Said>
      </div>
      {shown.pages > 1 && (
        <div className="mt-6">
          <Pagination page={shown.page} pages={shown.pages} href={(at) => to(mine.show, at)} labels={{ nav: catalog.pages, previous: catalog.previous, next: catalog.next, status: fill(catalog.page, { page: shown.page, pages: shown.pages }) }} />
        </div>
      )}
    </>
  )
}

export function ModerationQueue({ locale, address }: Asked) {
  return (
    <AdminFrame locale={locale} part="moderation" title={dictionary(locale).admin.moderation.title}>
      <TheQueue locale={locale} address={address} />
    </AdminFrame>
  )
}
