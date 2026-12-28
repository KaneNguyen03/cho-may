import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ListingView, shopWords } from '../../../../features/catalog/ListingView'
import { myCatalog, myWords } from '../../../../features/catalog/mine'
import { NotFound, notFoundMetadata } from '../../../../features/catalog/NotFound'
import { TabTitle } from '../../../../features/catalog/TabTitle'
import { Visitors } from '../../../../features/catalog/Visitors'
import { photo } from '../../../../features/home/photos'
import { dictionary } from '../../../../i18n/dictionaries'
import { fill } from '../../../../i18n/fill'
import { isLocale } from '../../../../i18n/locales'
import { templateCatalog, templateCatalogWith, templateWordsWith, type Catalog, type Words } from '../../../../server/data'
import { publicPage } from '../../../../site'

type Props = PageProps<'/[locale]/shop/[slug]'>

export async function generateStaticParams() {
  return (await templateCatalog()).shops.map(({ slug }) => ({ slug }))
}

async function asked(params: Props['params']) {
  const { locale, slug } = await params
  const catalog = isLocale(locale) ? await templateCatalogWith('shops', slug) : undefined
  const words = isLocale(locale) ? await templateWordsWith('shops', slug) : undefined
  return { locale: isLocale(locale) ? locale : undefined, slug, catalog, words }
}

const shopIn = (catalog: Catalog | undefined, slug: string) => catalog?.shops.find((each) => each.slug === slug)

async function theirCatalogAndShop(slug: string) {
  const theirs = await myCatalog()
  return theirs && { catalog: theirs, words: shopIn(theirs, slug) && (await myWords('shops', slug)) }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug, catalog, words } = await asked(params)
  if (!locale) return {}
  const shop = shopIn(catalog, slug)
  return shop && words ? publicPage(locale, `/shop/${shop.slug}`, { title: `${shop.name} · Chợ Mây`, description: shopWords(words, locale).text }) : notFoundMetadata(locale)
}

export default async function ShopPage({ params, searchParams }: Props) {
  const { locale, slug, catalog, words } = await asked(params)
  if (!locale) notFound()
  const text = dictionary(locale).catalog
  const page = (theirs: { catalog: Catalog; words?: Words } | undefined, asked?: unknown) => {
    const shown = theirs?.catalog ?? catalog
    const shop = shopIn(shown, slug)
    const own = theirs ? theirs.words : words
    if (!shown || !shop || !own) return <NotFound locale={locale} />
    return (
      <>
      {theirs && <TabTitle title={`${shop.name} · Chợ Mây`} />}
      <ListingView
        locale={locale}
        path={`/${locale}/shop/${shop.slug}`}
        title={shop.name}
        kicker={text.shop}
        note={fill(text.shipsFrom, { province: shop.province })}
        lede={shopWords(own, locale)}
        picture={photo(shop.picture ?? '')}
        products={shown.products.filter((product) => product.shop === shop.slug)}
        asked={asked}
      />
      </>
    )
  }
  return (
    <Visitors read={() => theirCatalogAndShop(slug)} address={searchParams}>
      {page}
    </Visitors>
  )
}
