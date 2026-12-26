import { canProductTransition, productStatuses } from '../../domain/states'
import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { productsPerShop } from '../../server/data/limits'
import { Alert } from '../../ui/Alert'
import { ButtonLink } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { Tabs } from '../../ui/Tabs'
import { CurrentInView } from '../catalog/CurrentInView'
import { photo } from '../home/photos'
import { changeProduct } from './actions'
import { notSelling, SellerFrame } from './Frame'
import { productTone } from './Home'
import { myProducts } from './mine'
import { ProductTable, type Row } from './ProductTable'

type Asked = { locale: Locale; address: Promise<Record<string, unknown>> }

async function TheSellersProducts({ locale, address }: Asked) {
  const { seller: text, refused } = dictionary(locale)
  const allowed = await notSelling(locale)
  if ('instead' in allowed) return allowed.instead
  const { status: asked, done: said } = await address
  const mine = await myProducts({ status: asked, done: said })
  if (!('products' in mine)) return <Alert tone="error">{refused.resting}</Alert>
  const held = Object.values(mine.counts).reduce((sum, each) => sum + each, 0)
  const room = Math.max(0, productsPerShop - held)
  const to = (state?: string) => `/${locale}/seller/products${state ? `?status=${state}` : ''}`
  const add = room > 0 && <ButtonLink href={`/${locale}/seller/products/new`}>{text.add}</ButtonLink>
  if (held === 0)
    return (
      <EmptyState title={text.emptyTitle} action={add}>
        {text.emptyNote}
      </EmptyState>
    )
  const inUse = productStatuses.filter((state) => mine.counts[state] || state === mine.status)
  const tabs = [
    { href: to(), label: fill(text.tab, { label: text.all, count: held }), current: !mine.status },
    ...inUse.map((state) => ({ href: to(state), label: fill(text.tab, { label: text.status[state], count: mine.counts[state] ?? 0 }), current: state === mine.status })),
  ]
  const rows: Row[] = mine.products.map((product) => {
    const picture = photo(product.photo ?? '')
    const move = canProductTransition(product.status, 'hidden', 'seller') ? 'hide' : canProductTransition(product.status, 'active', 'seller') ? 'show' : undefined
    return {
      slug: product.slug,
      title: product.title,
      status: text.status[product.status],
      tone: productTone[product.status],
      reason: product.status === 'rejected' && product.rejectionReason ? fill(text.reason, { reason: product.rejectionReason }) : undefined,
      priceVnd: product.priceVnd,
      dealPriceVnd: product.dealPriceVnd,
      stock: product.stock > 0 ? fill(text.inStock, { count: product.stock }) : text.soldOut,
      soldOut: product.stock === 0,
      sold: product.soldCount > 0 ? fill(text.sold, { count: product.soldCount }) : undefined,
      picture: picture && { ...picture, alt: product.alt ?? '' },
      editHref: `/${locale}/seller/products/edit?slug=${product.slug}`,
      move,
      deleteNote: fill(text.deleteNote, { name: product.title }),
    }
  })
  const words = {
    label: text.productsTitle,
    product: text.columns.product,
    state: text.columns.status,
    price: text.columns.price,
    stock: text.columns.stock,
    actions: text.columns.actions,
    edit: text.edit,
    hide: text.hide,
    show: text.show,
    delete: text.delete,
    deleteTitle: text.deleteTitle,
    deleteConfirm: text.deleteConfirm,
    keep: text.keep,
    close: text.close,
    was: text.was,
    saving: text.saving,
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="text-muted">{room > 0 ? fill(text.room, { count: room }) : fill(text.roomNone, { most: productsPerShop })}</p>
        {add}
      </div>
      <div className="mt-2">
        <CurrentInView>
          <Tabs label={text.tabs} tabs={tabs} />
        </CurrentInView>
      </div>
      <div className="mt-6">
        {rows.length === 0 && (
          <div className="pb-6">
            <EmptyState title={text.noneTitle} action={<ButtonLink href={to()}>{text.all}</ButtonLink>}>
              {text.noneNote}
            </EmptyState>
          </div>
        )}
        <ProductTable act={changeProduct} locale={locale} rows={rows} done={mine.done} text={words} messages={text.done} said={{ ...text.refused, resting: refused.resting }} />
      </div>
    </>
  )
}

export function ProductList({ locale, address }: Asked) {
  return (
    <SellerFrame locale={locale} part="products" title={dictionary(locale).seller.productsTitle}>
      <TheSellersProducts locale={locale} address={address} />
    </SellerFrame>
  )
}
