import { expect, test } from 'vitest'
import nextConfig from './next.config'

test('every response tells search engines not to index it until launch', async () => {
  const [everyPath] = (await nextConfig.headers?.()) ?? []
  expect(everyPath.source).toBe('/(.*)')
  expect(everyPath.headers).toContainEqual({ key: 'X-Robots-Tag', value: 'noindex' })
})
