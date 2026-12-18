import en from './en.json'
import type { Locale } from './locales'
import vi from './vi.json'

export type Dictionary = typeof vi

const dictionaries: Record<Locale, Dictionary> = { vi, en }

export function dictionary(locale: Locale) {
  return dictionaries[locale]
}
