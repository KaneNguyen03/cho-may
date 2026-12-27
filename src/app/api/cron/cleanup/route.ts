import { connection } from 'next/server'
import { sentWithTheSecret } from '../../../../server/auth/bearer'
import { removeExpired } from '../../../../server/data/sandbox'
import { sweep } from '../../../../server/media/upload'

export async function GET(request: Request) {
  await connection()
  if (!sentWithTheSecret(request)) return new Response(null, { status: 401 })
  try {
    const removed = await removeExpired()
    return Response.json({ ...removed, ...(await sweep({ orphans: true })) })
  } catch (error) {
    const cause = error instanceof Error ? (error.cause ?? error) : error
    console.error(`clean-up failed: ${cause instanceof Error ? cause.message : cause}`)
    return new Response(null, { status: 500 })
  }
}
