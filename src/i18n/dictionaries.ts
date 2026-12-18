import en from './en.json'
import type { Locale } from './locales'
import vi from './vi.json'

export type Dictionary = typeof vi

const dictionaries: Record<Locale, Dictionary> = { vi, en }

export function dictionary(locale: Locale) {
  return dictionaries[locale]
}

export function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (placeholder, name: string) => String(values[name] ?? placeholder))
}
