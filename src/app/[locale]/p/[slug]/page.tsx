import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { myCart } from '../../../../features/cart/mine'
import { BuyOffer } from '../../../../features/cart/Visitor'
import { myCatalog, myWords } from '../../../../features/catalog/mine'
import { NotFound, notFoundMetadata } from '../../../../features/catalog/NotFound'
import { titleOf } from '../../../../features/catalog/ProductGrid'
import { TabTitle } from '../../../../features/catalog/TabTitle'
import { Visitors } from '../../../../features/catalog/Visitors'
import { ratingsOf } from '../../../../features/product/mine'
import { ProductView } from '../../../../features/product/ProductView'
import { isLocale } from '../../../../i18n/locales'
import { templateCatalog, templateCatalogWith, templateReviewsWith, templateWordsWith, type Catalog, type Words } from '../../../../server/data'
import type { CartLine } from '../../../../server/data/cart'
import type { ReviewPage } from '../../../../server/data/reviews'
import { publicPage } from '../../../../site'

type Props = PageProps<'/[locale]/p/[slug]'>

export async function generateStaticParams() {
  return (await templateCatalog()).products.map(({ slug }) => ({ slug }))
}

async function asked(params: Props['params']) {
  const { locale, slug } = await params
  const catalog = isLocale(locale) ? await templateCatalogWith('products', slug) : undefined
  const words = isLocale(locale) ? await templateWordsWith('products', slug) : undefined
  return { locale: isLocale(locale) ? locale : undefined, slug, catalog, words }
}

const productIn = (catalog: Catalog | undefined, slug: string) => catalog?.products.find((each) => each.slug === slug)

async function theirCatalogAndCart(slug: string) {
  const [theirs, { lines }] = await Promise.all([myCatalog(), myCart()])
  return theirs && { catalog: theirs, lines, words: productIn(theirs, slug) && (await myWords('products', slug)) }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug, catalog, words } = await asked(params)
  if (!locale) return {}
  const product = productIn(catalog, slug)
  if (!product || !words) return notFoundMetadata(locale)
  return publicPage(locale, `/p/${product.slug}`, {
    title: `${titleOf(product, locale)} · Chợ Mây`,
    description: (locale === 'en' && words.descriptionEn) || words.description,
  })
}

async function WithItsRatings({ product, asked, own, children }: { product: string; asked: unknown; own: boolean; children: (rated?: ReviewPage) => ReactNode }) {
  return children(await ratingsOf(product, asked, own))
}

export default async function ProductPage({ params, searchParams }: Props) {
  const { locale, slug, catalog, words } = await asked(params)
  if (!locale) notFound()
  const ahead = await templateReviewsWith(slug)
  const page = (theirs: { catalog: Catalog; lines: CartLine[]; words?: Words } | undefined, address?: unknown) => {
    const shown = theirs?.catalog ?? catalog
    const product = productIn(shown, slug)
    const own = theirs ? theirs.words : words
    if (!shown || !product || !own) return <NotFound locale={locale} />
    const offer = <BuyOffer product={product} locale={locale} held={theirs?.lines.find((line) => line.slug === slug)?.quantity} />
    const view = (rated?: ReviewPage) => (
      <>
        {theirs && <TabTitle title={`${titleOf(product, locale)} · Chợ Mây`} />}
        <ProductView catalog={shown} product={product} words={own} locale={locale} offer={offer} rated={rated} />
      </>
    )
    if (address === undefined) return view(ahead)
    return (
      <WithItsRatings product={product.slug} asked={typeof address === 'object' && address && 'reviews' in address ? address.reviews : undefined} own={Boolean(theirs)}>
        {view}
      </WithItsRatings>
    )
  }
  return (
    <Visitors read={() => theirCatalogAndCart(slug)} address={searchParams}>
      {page}
    </Visitors>
  )
}
