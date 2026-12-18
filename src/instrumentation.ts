import { readEnv } from './server/db/env.mjs'

export function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    try {
      readEnv()
    } catch (error) {
      console.error(error instanceof Error ? error.message : error)
      process.exit(1)
    }
  }
}
