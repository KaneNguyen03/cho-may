import { beforeEach, expect, test, vi } from 'vitest'
import { getVisitor } from '../../server/auth/actor'
import { ownReviews, templateReviewsWith } from '../../server/data'
import { ratingsOf, ratingsPage } from './mine'

vi.mock('../../server/auth/actor', () => ({ getVisitor: vi.fn(), orResting: async (work: () => Promise<unknown>) => work().catch(() => ({ refused: 'resting' })) }))
vi.mock('../../server/data', () => ({ ownReviews: vi.fn(async () => 'of the sandbox'), templateReviewsWith: vi.fn(async () => 'of the template') }))

beforeEach(() => void vi.clearAllMocks())

test.each([
  ['2', 2],
  [' 7 ', 7],
  ['1000', 1_000],
  [undefined, 1],
  ['', 1],
  ['0', 1],
  ['-1', 1],
  ['1.5', 1],
  ['1001', 1],
  ['1e9', 1],
  ['9'.repeat(400), 1],
  ['abc', 1],
  ["2' or 1=1 --", 1],
  [['2', '3'], 1],
  [{ page: 2 }, 1],
  ['\u0000', 1],
])('the page of ratings an address names as %j is page %i', (asked, page) => {
  expect(ratingsPage(asked)).toBe(page)
})

test('ratings come from the template for a visitor whose catalogue is the template\'s, and nothing of the session is read', async () => {
  expect(await ratingsOf('non-la', '3', false)).toBe('of the template')
  expect([vi.mocked(templateReviewsWith).mock.calls, vi.mocked(getVisitor).mock.calls.length, vi.mocked(ownReviews).mock.calls.length]).toEqual([[['non-la', 3]], 0, 0])
})

test('ratings come from the sandbox of the session for a visitor who has one; with no session, or while the database rests, there are none to show', async () => {
  vi.mocked(getVisitor).mockResolvedValue({ sandboxId: 'the sandbox of the session' } as never)
  expect(await ratingsOf('non-la', 'x', true)).toBe('of the sandbox')
  expect(vi.mocked(ownReviews).mock.calls).toEqual([['the sandbox of the session', 'non-la', 1]])
  vi.mocked(getVisitor).mockResolvedValue(undefined)
  expect(await ratingsOf('non-la', '2', true)).toBeUndefined()
  vi.mocked(getVisitor).mockRejectedValue(new Error('connection lost'))
  expect(await ratingsOf('non-la', '2', true)).toBeUndefined()
  expect(vi.mocked(templateReviewsWith)).not.toHaveBeenCalled()
})

test('a page of the template\'s ratings that cannot be read while the database rests shows none, and is no error', async () => {
  vi.mocked(templateReviewsWith).mockRejectedValueOnce(new Error('the database rests'))
  expect(await ratingsOf('non-la', '2', false)).toBeUndefined()
  expect(await ratingsOf('non-la', '2', false)).toBe('of the template')
})
