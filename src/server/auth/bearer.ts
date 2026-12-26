import { createHash, timingSafeEqual } from 'node:crypto'
import { readSecret } from '../db/env.mjs'

const digest = (text: string) => createHash('sha256').update(text).digest()

/** True only for `Authorization: Bearer <CRON_SECRET>`, compared in constant time. Without the secret it is true for nobody. */
export function sentWithTheSecret(request: Request) {
  try {
    const expected = `Bearer ${readSecret('CRON_SECRET')}`
    return timingSafeEqual(digest(request.headers.get('authorization') ?? ''), digest(expected))
  } catch {
    return false
  }
}
