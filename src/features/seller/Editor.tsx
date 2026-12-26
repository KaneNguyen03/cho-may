import { dictionary } from '../../i18n/dictionaries'
import type { Locale } from '../../i18n/locales'
import { fill } from '../../i18n/fill'
import { photosPerProduct, productsPerShop } from '../../server/data/limits'
import { Alert } from '../../ui/Alert'
import { ButtonLink } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { StatusBadge } from '../../ui/StatusBadge'
import { sendProduct } from './actions'
import { notSelling, SellerFrame } from './Frame'
import { only, pickerWords, productTone } from './Home'
import { myProductForm, pictures } from './mine'
import { ProductForm } from './ProductForm'

type Asked = { locale: Locale; address?: Promise<Record<string, unknown>> }

async function TheForm({ locale, address }: Asked) {
  const { seller: text, refused } = dictionary(locale)
  const allowed = await notSelling(locale)
  if ('instead' in allowed) return allowed.instead
  const list = `/${locale}/seller/products`
  const found = await myProductForm(address ? ((await address).slug ?? '') : undefined)
  if (!('categories' in found)) return <Alert tone="error">{refused.resting}</Alert>
  if (found.refused || (address && !found.product))
    return (
      <EmptyState title={text.missingTitle} action={<ButtonLink href={list}>{text.cancel}</ButtonLink>}>
        {text.missingNote}
      </EmptyState>
    )
  const { product } = found
  if (!product && found.room === 0)
    return (
      <EmptyState title={text.refused.full} action={<ButtonLink href={list}>{text.cancel}</ButtonLink>}>
        {fill(text.roomNone, { most: productsPerShop })}
      </EmptyState>
    )
  const words = {
    ...only(text, ['fieldTitle', 'fieldTitleHint', 'fieldDescription', 'fieldDescriptionHint', 'category', 'chooseCategory', 'price', 'priceHint', 'dealPrice', 'dealPriceHint', 'stock', 'stockHint', 'photos', 'photosHint', 'cancel', 'saving']),
    submit: product ? text.saveProduct : text.create,
  }
  return (
    <>
      {product && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <StatusBadge status={productTone[product.status]}>{text.status[product.status]}</StatusBadge>
          {product.status === 'rejected' && product.rejectionReason && <span className="text-brick wrap-anywhere">{fill(text.reason, { reason: product.rejectionReason })}</span>}
        </p>
      )}
      <p className={`max-w-[40em] text-lg ${product ? 'mt-3' : ''}`}>{product ? text.editLede : text.newLede}</p>
      <ProductForm
        act={sendProduct}
        locale={locale}
        product={product}
        categories={found.categories.map((category) => ({ slug: category.slug, name: locale === 'en' ? category.nameEn : category.nameVi }))}
        library={pictures}
        most={photosPerProduct}
        listHref={list}
        text={words}
        picker={pickerWords(locale)}
        wrong={text.wrong}
        said={{ ...text.refused, resting: refused.resting }}
      />
    </>
  )
}

export function ProductEditor({ locale, address }: Asked) {
  const text = dictionary(locale).seller
  return (
    <SellerFrame locale={locale} part="products" title={address ? text.editTitle : text.newTitle}>
      <TheForm locale={locale} address={address} />
    </SellerFrame>
  )
}
