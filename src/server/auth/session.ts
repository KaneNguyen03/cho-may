import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { readSecret } from '../db/env.mjs'

/** https://developer.mozilla.org/en-US/docs/Web/HTTP/Cookies#cookie_prefixes: `__Host-` is kept only with Secure, path `/` and no Domain. */
export const sessionCookie = '__Host-cm_session'

const issued = /^[\w-]{43}\.\d{1,12}\.[\w-]{43}$/
const sealOf = (sealed: string) => createHmac('sha256', readSecret('IP_HASH_SECRET')).update(`session:${sealed}`).digest('base64url')

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/** 256 random bits, the second its sandbox ends, and a seal over both, so the server knows its own live tokens without asking the database. */
export function issueToken(ends: Date) {
  const sealed = `${randomBytes(32).toString('base64url')}.${Math.ceil(ends.getTime() / 1000)}`
  const token = `${sealed}.${sealOf(sealed)}`
  return { token, tokenHash: hashToken(token) }
}

/** The hash a session is stored under, or nothing for a cookie this server did not issue or whose sandbox has ended. */
export function issuedHash(cookie: string | undefined) {
  if (!cookie || !issued.test(cookie)) return undefined
  const [id, ends, seal] = cookie.split('.')
  try {
    if (!timingSafeEqual(Buffer.from(seal), Buffer.from(sealOf(`${id}.${ends}`)))) return undefined
    return Number(ends) * 1000 > Date.now() ? hashToken(cookie) : undefined
  } catch {
    return undefined
  }
}

export function cookieOptions(expires: Date) {
  return { httpOnly: true, secure: true, sameSite: 'lax', path: '/', expires } as const
}
