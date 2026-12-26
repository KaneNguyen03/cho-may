import { products } from '../../../seed/products.mjs'
import { template } from '../../../seed/template.mjs'
import type { Catalog } from '../../server/data'

export const seededCatalog: Catalog = {
  categories: template.categories.map((category) => ({ slug: category.slug, nameVi: category.name_vi, nameEn: category.name_en })),
  shops: template.shops.map(({ slug, name, description, description_en, province, picture }) => ({ slug, name, description, descriptionEn: description_en, province, picture })),
  products: products.map((product) => ({
    slug: product.slug,
    title: product.title,
    titleEn: product.title_en,
    description: product.description,
    descriptionEn: product.description_en,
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
