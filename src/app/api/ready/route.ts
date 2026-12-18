import { connection } from 'next/server'
import { databaseAnswers } from '../../../server/data'

export async function GET() {
  await connection()
  try {
    await databaseAnswers()
    return new Response('ready')
  } catch (error) {
    const cause = error instanceof Error ? (error.cause ?? error) : error
    console.error(`not ready: ${cause instanceof Error ? cause.message : cause}`)
    return new Response('not ready', { status: 503 })
  }
}
