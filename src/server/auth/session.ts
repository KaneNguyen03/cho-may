import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { readSecret } from '../db/env.mjs'

/** https://developer.mozilla.org/en-US/docs/Web/HTTP/Cookies#cookie_prefixes: `__Host-` is kept only with Secure, path `/` and no Domain. */
export const sessionCookie = '__Host-cm_session'

const issued = /^[\w-]{43}\.[\w-]{43}$/
const sealOf = (id: string) => createHmac('sha256', readSecret('IP_HASH_SECRET')).update(`session:${id}`).digest('base64url')

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/** 256 random bits, and a seal that lets the server know its own tokens without asking the database. */
export function issueToken() {
  const id = randomBytes(32).toString('base64url')
  const token = `${id}.${sealOf(id)}`
  return { token, tokenHash: hashToken(token) }
}

/** The hash a session is stored under, or nothing for a cookie this server did not issue. */
export function issuedHash(cookie: string | undefined) {
  if (!cookie || !issued.test(cookie)) return undefined
  const [id, seal] = cookie.split('.')
  try {
    return timingSafeEqual(Buffer.from(seal), Buffer.from(sealOf(id))) ? hashToken(cookie) : undefined
  } catch {
    return undefined
  }
}

export function cookieOptions(expires: Date) {
  return { httpOnly: true, secure: true, sameSite: 'lax', path: '/', expires } as const
}
