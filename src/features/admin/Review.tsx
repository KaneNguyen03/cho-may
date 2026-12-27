import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { longestDetail } from '../../server/data/audit'
import { Alert } from '../../ui/Alert'
import { ButtonLink } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { Gallery } from '../../ui/Gallery'
import { Price } from '../../ui/Price'
import { StatusBadge } from '../../ui/StatusBadge'
import { photo } from '../home/photos'
import { heading } from '../seller/Frame'
import { only, productTone } from '../seller/Home'
import { change } from './actions'
import { Change } from './Change'
import { AdminFrame } from './Frame'
import { myReview } from './mine'
import { Said } from './Said'

type Asked = { locale: Locale; address: Promise<Record<string, unknown>> }

async function TheProduct({ locale, address }: Asked) {
  const { admin, seller, refused } = dictionary(locale)
  const text = admin.moderation
  const { slug } = await address
  const found = await myReview({ slug })
  const back = (
    <ButtonLink href={`/${locale}/admin/moderation`} variant="quiet">
      {text.back}
    </ButtonLink>
  )
  if (!('product' in found) || !found.product)
    return found.refused === 'missing' ? (
      <EmptyState title={text.missingTitle} action={back}>
        {text.missingNote}
      </EmptyState>
    ) : (
      <Alert tone="error">{refused.resting}</Alert>
    )
  const { product } = found
  const photos = product.photos.flatMap(({ photo: name, alt }, at) => {
    const file = photo(name)
    return file ? [{ ...file, alt, label: fill(text.photoOf, { number: at + 1 }) }] : []
  })
  const send = { product: product.slug, seen: product.seen }
  const said = { ...only(admin, ['moving', 'done']), said: { ...admin.said, missing: admin.said.gone, state: admin.said.moved } }
  const down = product.status === 'active'
  return (
    <Said>
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <div className="mx-auto w-full max-w-72 lg:max-w-none">
          <Gallery key={product.seen} label={text.photos} photos={photos} />
        </div>
        <div className="min-w-0">
          <StatusBadge status={productTone[product.status]}>{seller.status[product.status]}</StatusBadge>
          <h2 className="mt-2 font-serif text-3xl/display font-semibold wrap-anywhere">{product.title}</h2>
          <p className="mt-1 text-muted wrap-anywhere">{fill(text.soldBy, { shop: product.shopName, category: locale === 'en' ? product.categoryEn : product.categoryVi })}</p>
          <div className="mt-3 text-xl">
            <Price locale={locale} vnd={product.dealPriceVnd ?? product.priceVnd} was={product.dealPriceVnd === null ? undefined : { vnd: product.priceVnd, label: text.was }} />
          </div>
          <p className="mt-1 text-sm text-muted">{fill(text.stock, { count: product.stock })}</p>
          <h3 className={`mt-6 ${heading}`}>{text.description}</h3>
          <p className="mt-3 wrap-anywhere">{product.description}</p>
          {product.shopStatus !== 'active' && (
            <div className="mt-6">
              <Alert>{text.shopClosed}</Alert>
            </div>
          )}
          {product.rejectionReason && (
            <div className="mt-6">
              <Alert title={text.lastReason}>{product.rejectionReason}</Alert>
            </div>
          )}
          <section aria-labelledby="quyet-dinh" className="mt-8">
            <h3 id="quyet-dinh" className={heading}>
              {text.verdict}
            </h3>
            <div className="mt-4 grid gap-6">
              {product.moves.includes('active') && <Change key="approve" act={change} send={{ do: 'approve', ...send }} label={text.approve} {...said} />}
              {product.moves.includes('rejected') && (
                <Change
                  key={down ? 'takeDown' : 'reject'}
                  act={change}
                  send={{ do: down ? 'takeDown' : 'reject', ...send }}
                  label={down ? text.takeDown : text.reject}
                  ask={{ reason: down ? text.takeDownReason : text.rejectReason, hint: text.reasonHint, confirm: down ? text.takeDown : text.reject, longest: longestDetail }}
                  {...said}
                />
              )}
              {product.moves.length === 0 && <p className="text-muted">{text.noMoves}</p>}
              {back}
            </div>
          </section>
        </div>
      </div>
    </Said>
  )
}

export function ProductReview({ locale, address }: Asked) {
  return (
    <AdminFrame locale={locale} part="moderation" title={dictionary(locale).admin.moderation.reviewTitle}>
      <TheProduct locale={locale} address={address} />
    </AdminFrame>
  )
}
