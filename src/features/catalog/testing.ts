import { products } from '../../../seed/products.mjs'
import { template } from '../../../seed/template.mjs'
import type { Catalog, Words } from '../../server/data'

export const seededCatalog: Catalog = {
  categories: template.categories.map((category) => ({ slug: category.slug, nameVi: category.name_vi, nameEn: category.name_en })),
  shops: template.shops.map(({ slug, name, province, picture }) => ({ slug, name, province, picture })),
  products: products.map((product) => ({
    slug: product.slug,
    title: product.title,
    titleEn: product.title_en,
    titleFolded: template.products.find((row) => row.slug === product.slug)?.title_folded ?? '',
    priceVnd: product.price_vnd,
    dealPriceVnd: product.deal_price_vnd ?? null,
    stock: product.stock,
    ratingSum: product.rating_sum ?? 0,
    ratingCount: product.rating_count ?? 0,
    soldCount: product.sold_count ?? 0,
    category: product.category,
    shop: product.shop,
    province: template.shops.find((shop) => shop.slug === product.shop)?.province ?? '',
    photos: [{ photo: product.photo, alt: product.alt }],
  })),
}

const ofShops: Record<string, Words> = Object.fromEntries(
  template.shops.map(({ slug, description, description_en }) => [slug, { description, descriptionEn: description_en, photos: [], shop: { description, descriptionEn: description_en } }]),
)

/** What the page of each seeded shop and product reads beside the catalogue: its own words, and for a product its photographs and the words of its shop. */
export const seededWords: Record<'shops' | 'products', Record<string, Words>> = {
  shops: ofShops,
  products: Object.fromEntries(
    products.map((product) => [product.slug, { description: product.description, descriptionEn: product.description_en, photos: [{ photo: product.photo, alt: product.alt }], shop: { ...ofShops[product.shop].shop } }]),
  ),
}
