import Link from 'next/link'
import type { ProductStatus, ShopStatus } from '../../domain/states'
import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { provinces } from '../../server/data/address'
import { Alert } from '../../ui/Alert'
import { ButtonLink } from '../../ui/Button'
import { Photo } from '../../ui/Photo'
import { StatusBadge, type OrderState } from '../../ui/StatusBadge'
import { kickerLine } from '../catalog/ListingView'
import { written } from '../checkout/Bill'
import { photo } from '../home/photos'
import { sendShop } from './actions'
import { heading, notSelling, SellerFrame } from './Frame'
import { myProducts, myShopOrderCounts, pictures } from './mine'
import { ShopForm } from './ShopForm'

export const shopTone: Record<ShopStatus, OrderState> = { pending: 'pending', active: 'delivered', rejected: 'cancelled', suspended: 'cancelled' }
export const productTone: Record<ProductStatus, OrderState> = { draft: 'pending', pending: 'pending', active: 'delivered', hidden: 'confirmed', rejected: 'cancelled' }

export const only = <Words extends Record<string, unknown>, Key extends keyof Words>(words: Words, keys: Key[]) => Object.fromEntries(keys.map((key) => [key, words[key]])) as Pick<Words, Key>
export const pickerWords = (locale: Locale) => only(dictionary(locale).seller, ['choose', 'library', 'chosen', 'cover', 'remove', 'doneChoosing', 'noPhoto', 'close'])

export function shopForm(locale: Locale, opening: boolean, submit: string, shop?: { name: string; description: string; province: string; picture: string | null }) {
  const { seller: text } = dictionary(locale)
  const words = { ...only(text, ['name', 'nameHint', 'description', 'descriptionHint', 'province', 'chooseProvince', 'picture', 'pictureHint', 'saved', 'saving']), submit }
  return <ShopForm act={sendShop} opening={opening} shop={shop} provinces={provinces} library={pictures} text={words} picker={pickerWords(locale)} wrong={text.wrong} said={text.refused} />
}

function ShopCard({ locale, shop }: { locale: Locale; shop: { slug: string; name: string; description: string; province: string; picture: string | null; status: ShopStatus } }) {
  const { seller: text } = dictionary(locale)
  const picture = photo(shop.picture ?? '')
  return (
    <section aria-labelledby="gian-hang" className="flex flex-wrap items-start gap-x-5 gap-y-3 border-b border-line pb-6">
      {picture && <Photo photo={picture.src} srcSet={picture.srcSet} sizes="96px" alt="" width={400} height={400} className="size-20 shrink-0 rounded-full border border-line bg-card object-cover p-0.75 lg:size-24" />}
      <div className="min-w-0 flex-1 basis-60">
        <p className={kickerLine}>{text.shop}</p>
        <h2 id="gian-hang" className="font-serif text-2xl/display font-semibold wrap-anywhere">
          {shop.name}
        </h2>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
          <StatusBadge status={shopTone[shop.status]}>{text.shopStatus[shop.status]}</StatusBadge>
          <span>{fill(text.shipsFrom, { province: shop.province })}</span>
        </p>
        <p className="mt-3 max-w-[40em] wrap-anywhere">{shop.description}</p>
      </div>
    </section>
  )
}

export function Figures({ figures }: { figures: { label: string; held: number; href: string }[] }) {
  return (
    <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4">
      {figures.map((figure) => (
        <li key={figure.label}>
          <Link href={figure.href} className="tap block border-t border-line pt-2 hover:text-pine">
            <span className="block font-serif text-3xl/display font-semibold">{figure.held}</span>
            <span className="text-sm text-muted">{figure.label}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

async function Overview({ locale }: { locale: Locale }) {
  const { seller: text, orders: words } = dictionary(locale)
  const allowed = await notSelling(locale, true)
  if ('instead' in allowed) return allowed.instead
  const { role, shop, counts, soldOut } = allowed.mine
  const at = (path: string) => `/${locale}/seller${path}`
  if (role !== 'seller' && !shop)
    return (
      <section aria-labelledby="mo-gian-hang">
        <h2 id="mo-gian-hang" className={heading}>
          {text.openTitle}
        </h2>
        <p className="mt-3 max-w-[40em] text-lg">{text.openLede}</p>
        {shopForm(locale, true, text.openSubmit)}
      </section>
    )
  if (!shop) return null
  if (role !== 'seller')
    return (
      <>
        <ShopCard locale={locale} shop={shop} />
        <div className="mt-6">
          <Alert title={shop.status === 'rejected' ? text.rejectedTitle : text.waitingTitle}>{shop.status === 'rejected' ? text.rejectedNote : text.waitingNote}</Alert>
        </div>
        {shop.status === 'rejected' && shopForm(locale, true, text.reopenSubmit, shop)}
      </>
    )
  const mine = await myProducts()
  const newest = 'products' in mine ? mine.products.slice(0, 4) : []
  const placed = await myShopOrderCounts()
  const sold = 'counts' in placed && placed.held > 0 ? (['pending', 'confirmed', 'shipping', 'delivered'] as const).map((state) => ({ label: words.status[state], held: placed.counts[state] ?? 0, href: at(`/orders?status=${state}`) })) : []
  const dong = written(locale)
  const figures = [
    { label: text.status.active, held: counts.active ?? 0, href: at('/products?status=active') },
    { label: text.status.pending, held: counts.pending ?? 0, href: at('/products?status=pending') },
    { label: text.status.hidden, held: counts.hidden ?? 0, href: at('/products?status=hidden') },
    { label: text.soldOut, held: soldOut, href: at('/products') },
  ]
  return (
    <>
      <ShopCard locale={locale} shop={shop} />
      {shop.status !== 'active' && (
        <div className="mt-6">
          <Alert>{text.suspendedNote}</Alert>
        </div>
      )}
      <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <ButtonLink href={at('/products/new')}>{text.add}</ButtonLink>
        <ButtonLink href={at('/profile')} variant="quiet">
          {text.editProfile}
        </ButtonLink>
        {shop.status === 'active' && (
          <ButtonLink href={`/${locale}/shop/${shop.slug}`} variant="quiet">
            {text.viewShop}
          </ButtonLink>
        )}
      </p>
      <section aria-labelledby="so-lieu" className="mt-10">
        <h2 id="so-lieu" className={heading}>
          {text.figures}
        </h2>
        <Figures figures={figures} />
      </section>
      {sold.length > 0 && (
        <section aria-labelledby="don-hang" className="mt-10">
          <h2 id="don-hang" className={heading}>
            {text.orderFigures}
          </h2>
          <Figures figures={sold} />
        </section>
      )}
      {newest.length > 0 && (
        <section aria-labelledby="moi-nhat" className="mt-10">
          <h2 id="moi-nhat" className={heading}>
            {text.newest}
          </h2>
          <ul className="divide-y divide-line">
            {newest.map((product) => {
              const picture = photo(product.photo ?? '')
              return (
                <li key={product.slug} className="grid grid-cols-[4rem_1fr] items-center gap-4 py-4">
                  <div>{picture && <Photo photo={picture.src} srcSet={picture.srcSet} sizes="64px" alt={product.alt ?? ''} width={400} height={500} className="aspect-4/5 w-full rounded-md bg-line object-cover" />}</div>
                  <div className="min-w-0">
                    <p className="font-serif text-lg/name font-semibold wrap-anywhere">{product.title}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      <StatusBadge status={productTone[product.status]}>{text.status[product.status]}</StatusBadge>
                      <span className="font-semibold">{dong(product.dealPriceVnd ?? product.priceVnd)}</span>
                      <span className="text-muted">{product.stock > 0 ? fill(text.inStock, { count: product.stock }) : text.soldOut}</span>
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
          <ButtonLink href={at('/products')} variant="quiet">
            {text.allProducts}
          </ButtonLink>
        </section>
      )}
    </>
  )
}

async function Profile({ locale }: { locale: Locale }) {
  const { seller: text } = dictionary(locale)
  const allowed = await notSelling(locale)
  if ('instead' in allowed) return allowed.instead
  return (
    <>
      <p className="max-w-[40em] text-lg">{text.profileLede}</p>
      {shopForm(locale, false, text.save, allowed.mine.shop)}
    </>
  )
}

export function SellerHome({ locale }: { locale: Locale }) {
  return (
    <SellerFrame locale={locale} part="overview">
      <Overview locale={locale} />
    </SellerFrame>
  )
}

export function ShopProfile({ locale }: { locale: Locale }) {
  return (
    <SellerFrame locale={locale} part="profile" title={dictionary(locale).seller.profile}>
      <Profile locale={locale} />
    </SellerFrame>
  )
}
