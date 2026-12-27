import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { VisitorTools } from '../../features/cart/Visitor'
import { DemoPanel } from '../../features/demo/DemoPanel'
import { PhotoCredits } from '../../features/home/PhotoCredits'
import { dictionary } from '../../i18n/dictionaries'
import { isLocale, locales } from '../../i18n/locales'
import { builder, repositoryAddress, siteAddress } from '../../site'
import { fonts } from '../../ui/fonts'
import { Footer } from '../../ui/Footer'
import { Header } from '../../ui/Header'
import { LanguageSwitch } from '../../ui/LanguageSwitch'
import '../globals.css'

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }))
}

export async function generateMetadata({ params }: LayoutProps<'/[locale]'>): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? { metadataBase: new URL(siteAddress), title: 'Chợ Mây', description: dictionary(locale).meta.description } : {}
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
        <DemoPanel locale={locale} />
        <Header
          hrefs={{ home: at(''), search: at('/search'), account: at('/sign-in'), cart: at('/cart') }}
          labels={{ ...text, cartSummary: text.cartEmpty }}
          cartCount={0}
          tools={<VisitorTools locale={locale} />}
        >
          <LanguageSwitch locale={locale} other={other} label={text.otherLanguage} />
        </Header>
        {children}
        <Footer
          tagline={text.tagline}
          credits={{ href: at('/credits'), label: text.credits }}
          builtBy={{ label: text.builtBy, name: builder.name, site: builder.site, source: { href: repositoryAddress, label: text.source } }}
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
