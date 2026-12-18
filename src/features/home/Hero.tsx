import Image from 'next/image'
import type { Dictionary } from '../../i18n/dictionaries'
import type { Locale } from '../../i18n/locales'
import { ButtonLink } from '../../ui/Button'

type HeroProps = { locale: Locale; text: Dictionary['home'] }

const perk = "before:mr-2 before:text-pine before:not-italic before:content-['✦']"

export function Hero({ locale, text }: HeroProps) {
  return (
    <section className="mx-auto grid max-w-290 gap-6.5 px-5 pt-8 pb-9 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-x-18 lg:gap-y-8 lg:px-8 lg:pt-16 lg:pb-18 lg:[grid-template-areas:'text_photo'_'perks_photo']">
      <div className="lg:self-end lg:[grid-area:text]">
        <p className="flex items-center gap-2.5 text-xs font-semibold tracking-[0.14em] text-pine uppercase before:h-px before:w-7 before:bg-current">
          {text.kicker}
        </p>
        <h1 className="mt-3.5 font-serif text-4xl/display font-semibold tracking-[-0.02em] lg:text-5xl/[1.04]">
          {text.title} <em className="font-medium text-pine">{text.titleEm}</em>
        </h1>
        <p className="mt-4 max-w-[34em] text-lg lg:mt-5.5 lg:text-xl">{text.lede}</p>
        <p className="mt-5.5 flex flex-wrap items-center gap-x-5.5 gap-y-2">
          <ButtonLink href="#moi-ve">{text.browse}</ButtonLink>
          <ButtonLink href={`/${locale}/seller`} variant="quiet">
            {text.openShop}
          </ButtonLink>
        </p>
      </div>
      <Image
        src="/hero-cho.jpg"
        alt={text.heroAlt}
        width={1280}
        height={853}
        preload
        className="aspect-[1/1.08] w-full rounded-t-full rounded-b-md object-cover sm:aspect-[16/11] lg:aspect-[4/5] lg:[grid-area:photo]"
      />
      <ul className="flex flex-wrap gap-x-6 gap-y-1.5 border-t border-line pt-4.5 font-serif text-base/[1.4] font-medium italic lg:self-start lg:[grid-area:perks]">
        <li className={perk}>{text.freeShipping}</li>
        <li className={perk}>{text.cashOnDelivery}</li>
        <li className={perk}>{text.verifiedSellers}</li>
      </ul>
    </section>
  )
}
