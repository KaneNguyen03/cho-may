import Link from 'next/link'
import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { longestCategoryName } from '../../server/data/categories'
import { Alert } from '../../ui/Alert'
import { List } from '../../ui/List'
import { only } from '../seller/Home'
import { change, write } from './actions'
import { Change } from './Change'
import { AdminFrame } from './Frame'
import { myCategories } from './mine'
import { Said } from './Said'
import { Write } from './Write'

async function TheCategories({ locale }: { locale: Locale }) {
  const { admin, refused } = dictionary(locale)
  const text = admin.categories
  const mine = await myCategories()
  if (!('categories' in mine)) return <Alert tone="error">{refused.resting}</Alert>
  if (mine.refused) return null
  const said = { ...only(admin, ['moving', 'done']), said: { ...admin.said, missing: admin.said.gone, ...text.said } }
  const named = (value?: string) => [{ name: 'name', label: text.name, hint: text.nameHint, maxLength: longestCategoryName, required: true, defaultValue: value }]
  const rows = mine.categories.map((category, at) => {
    const name = locale === 'en' ? category.nameEn : category.nameVi
    const whose = <span className="sr-only">{fill(text.of, { name })}</span>
    const send = { category: category.slug }
    const press = (what: 'moveUp' | 'moveDown' | 'deleteCategory', label: string) => <Change act={change} send={{ do: what, ...send }} label={<>{label} {whose}</>} variant="quiet" {...said} />
    return {
      key: category.slug,
      cells: [
        <div key="category" className="min-w-0">
          <Link href={`/${locale}/c/${category.slug}`} className="tap inline-flex items-center font-serif text-lg/name font-semibold underline decoration-1 underline-offset-4 wrap-anywhere hover:text-pine">
            {name}
          </Link>
          <p className="text-sm text-muted wrap-anywhere">/c/{category.slug}</p>
        </div>,
        <span key="products" className="text-sm">
          {fill(text.products, { count: category.products })}
        </span>,
        <div key="act" className="grid grid-cols-2 gap-2">
          {at > 0 ? press('moveUp', text.up) : <span />}
          {at < mine.categories.length - 1 ? press('moveDown', text.down) : <span />}
          <Write act={write} send={{ do: 'renameCategory', ...send }} fields={named(name)} submit={text.renameConfirm} ask={{ open: <>{text.rename} {whose}</>, title: text.renameTitle, close: admin.close }} wrong={{ name: text.nameWrong }} {...said} />
          {category.products === 0 ? press('deleteCategory', text.delete) : <p className="self-center text-sm text-muted">{text.held}</p>}
        </div>,
      ],
    }
  })
  const columns = [{ label: text.columns.category, wide: true }, { label: text.columns.products }, { label: text.columns.actions, wide: true, end: true }]
  return (
    <>
      <p className="max-w-[40em] text-lg">{text.lede}</p>
      <div className="mt-6">
        <Said>
          <section aria-labelledby="new-category" className="max-w-xl">
            <h2 id="new-category" className="font-serif text-2xl/display font-semibold">
              {text.addTitle}
            </h2>
            <div className="mt-3">{mine.room > 0 ? <Write act={write} send={{ do: 'newCategory' }} fields={named()} submit={text.add} wrong={{ name: text.nameWrong }} {...said} /> : <p className="text-muted">{text.full}</p>}</div>
          </section>
          <div className="mt-8">
            <List label={text.label} columns={columns} rows={rows} />
          </div>
        </Said>
      </div>
    </>
  )
}

export function CategoryList({ locale }: { locale: Locale }) {
  return (
    <AdminFrame locale={locale} part="categories" title={dictionary(locale).admin.categories.title}>
      <TheCategories locale={locale} />
    </AdminFrame>
  )
}
