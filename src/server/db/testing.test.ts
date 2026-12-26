import { expect, test } from 'vitest'
import { emptyDatabase, noDatabase } from './testing'

test.skipIf(noDatabase)('a connection the pool has handed out still listens for errors, so one cut off when its database is dropped fails no run', async () => {
  const database = await emptyDatabase()
  try {
    const client = await database.db.$client.connect()
    expect(client.listenerCount('error')).toBe(1)
    client.release()
  } finally {
    await database.close()
  }
})
