import { type NextRequest, NextResponse } from 'next/server'
import { pickLocale } from './i18n/locales'

export function proxy(request: NextRequest) {
  const response = NextResponse.redirect(new URL(`/${pickLocale(request.headers.get('accept-language'))}`, request.url))
  response.headers.set('Vary', 'Accept-Language')
  return response
}

export const config = { matcher: '/' }
