import { connection } from 'next/server'
import { sentWithTheSecret } from '../../../server/auth/bearer'
import { databaseAnswers } from '../../../server/data'

export async function GET(request: Request) {
  await connection()
  if (!sentWithTheSecret(request)) return new Response(null, { status: 401 })
  try {
    await databaseAnswers()
    return new Response('ready')
  } catch (error) {
    const cause = error instanceof Error ? (error.cause ?? error) : error
    console.error(`not ready: ${cause instanceof Error ? cause.message : cause}`)
    return new Response('not ready', { status: 503 })
  }
}
