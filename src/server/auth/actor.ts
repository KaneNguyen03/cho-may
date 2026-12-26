import { io } from 'next/cache'
import { cookies, headers } from 'next/headers'
import { unstable_rethrow } from 'next/navigation'
import { cache } from 'react'
import { readVisitor, type Session } from '../data/users'
import { cookieOptions, issuedHash, sessionCookie } from './session'

/**
 * The stored hash of the visitor's session, or nothing. A cookie this server did not issue never reaches the database.
 * A cookie is held against the clock, which Next.js lets a page read only once it has said the answer is for this request alone,
 * so a page asked for ahead of a visit is never written for a visitor: https://nextjs.org/docs/messages/blocking-prerender-current-time
 */
export async function sessionHash() {
  const sent = (await cookies()).get(sessionCookie)?.value
  if (sent) await io()
  return issuedHash(sent)
}

/** The visitor's sandbox, and who they are in it. Asked once for each request. */
export const getVisitor = cache(async () => {
  const tokenHash = await sessionHash()
  return tokenHash ? readVisitor(tokenHash) : undefined
})

/** The only way the application learns who acts: `{ sandboxId, userId, role, shopId }` from the session, or nothing. */
export async function getActor() {
  return (await getVisitor())?.actor
}

export async function keepSession({ token, expiresAt }: Pick<Session, 'token' | 'expiresAt'>) {
  ;(await cookies()).set(sessionCookie, token, cookieOptions(expiresAt))
}

/** Sets the cookie empty and already ended, with its own attributes: a browser drops a `__Host-` cookie only for a Secure answer. */
export async function dropSession() {
  ;(await cookies()).set(sessionCookie, '', cookieOptions(new Date(0)))
}

/**
 * The one address Vercel names for the client, which it sets itself and a client cannot: https://vercel.com/docs/headers/request-headers#x-real-ip
 * Anything that is not one address is counted with every other such value.
 */
export async function clientAddress() {
  return (await headers()).get('x-real-ip') ?? ''
}

/**
 * Runs one call for a page or an action. A failure becomes the answer "resting" of design §10.3, never an error page,
 * and is logged by its cause alone: the statement and its values, which the driver's wrapper would print, stay out of the log.
 * What Next.js throws to steer a render is not a failure and passes through: https://nextjs.org/docs/app/api-reference/functions/unstable_rethrow
 */
export async function orResting<Done extends object | undefined>(work: () => Promise<Done>) {
  try {
    return await work()
  } catch (error) {
    unstable_rethrow(error)
    const cause = error instanceof Error ? (error.cause ?? error) : error
    console.error(`demo: resting, because ${cause instanceof Error ? cause.message : cause}`)
    return { refused: 'resting' as const, session: undefined }
  }
}
