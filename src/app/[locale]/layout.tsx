import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PhotoCredits } from '../../features/home/PhotoCredits'
import { dictionary } from '../../i18n/dictionaries'
import { isLocale, locales } from '../../i18n/locales'
import { fonts } from '../../ui/fonts'
import { Footer } from '../../ui/Footer'
import { Header } from '../../ui/Header'
import '../globals.css'

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }))
}

export async function generateMetadata({ params }: LayoutProps<'/[locale]'>): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? { title: 'Chợ Mây', description: dictionary(locale).meta.description } : {}
}

export default async function LocaleLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const text = dictionary(locale).shell
  const other = locale === 'vi' ? 'en' : 'vi'
  const at = (path: string) => `/${locale}${path}`
  return (
    <html lang={locale} className={fonts}>
      <body className="bg-paper font-sans text-ink">
        <a href="#main" className="absolute -top-20 left-4 z-10 bg-ink px-4 py-3 text-paper focus:top-2">
          {text.skip}
        </a>
        <Header
          hrefs={{ home: at(''), search: at('/search'), account: at('/sign-in'), cart: at('/cart') }}
          labels={{ ...text, cartSummary: text.cartEmpty }}
          cartCount={0}
        >
          <Link
            href={`/${other}`}
            lang={other}
            hrefLang={other}
            className="tap inline-flex min-h-control items-center px-1 text-md font-medium underline-offset-4 hover:underline"
          >
            {text.otherLanguage}
          </Link>
        </Header>
        {children}
        <Footer
          tagline={text.tagline}
          credits={{ href: at('/credits'), label: text.credits }}
          columns={[
            {
              title: text.buyers,
              links: [
                { href: at('/search'), label: text.findProducts },
                { href: at('/cart'), label: text.myCart },
                { href: at('/orders'), label: text.trackOrders },
              ],
            },
            {
              title: text.sellers,
              links: [
                { href: at('/seller'), label: text.openShop },
                { href: at('/seller/products'), label: text.shopProducts },
                { href: at('/seller/orders'), label: text.shopOrders },
              ],
            },
          ]}
        >
          {text.fine} <PhotoCredits text={text} />
        </Footer>
      </body>
    </html>
  )
}
