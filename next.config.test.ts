import { expect, test } from 'vitest'
import nextConfig from './next.config'

const rule = async (source: string) => ((await nextConfig.headers?.()) ?? []).find((each) => each.source === source)

test('catalogue photographs are kept by the browser for 30 days, since a replaced one gets a new name', async () => {
  expect((await rule('/catalog/:file*'))?.headers).toEqual([{ key: 'Cache-Control', value: 'public, max-age=2592000' }])
})
