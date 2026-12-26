import { connection } from 'next/server'
import { sentWithTheSecret } from '../../../../server/auth/bearer'
import { removeExpired } from '../../../../server/data/sandbox'

export async function GET(request: Request) {
  await connection()
  if (!sentWithTheSecret(request)) return new Response(null, { status: 401 })
  try {
    return Response.json(await removeExpired())
  } catch (error) {
    const cause = error instanceof Error ? (error.cause ?? error) : error
    console.error(`clean-up failed: ${cause instanceof Error ? cause.message : cause}`)
    return new Response(null, { status: 500 })
  }
}
