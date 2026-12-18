import { type NextRequest, NextResponse } from 'next/server'
import { pickLocale } from './i18n/locales'

export function proxy(request: NextRequest) {
  const address = request.nextUrl.clone()
  address.pathname = `/${pickLocale(request.headers.get('accept-language'))}`
  const response = NextResponse.redirect(address)
  response.headers.set('Vary', 'Accept-Language')
  return response
}

export const config = { matcher: '/' }
