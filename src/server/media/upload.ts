import { claimUpload, removeQueuedFiles, settleUpload, unheldFiles, type UploadRefusal } from '../data/uploads'
import type { Actor } from '../data/users'
import { asWebp, examine, type FileRefusal } from './image'
import { accepting, theStore, type Store } from './store'

export type UploadAnswer = { upload?: string; refused?: FileRefusal | UploadRefusal | 'off' | 'unavailable' }

const anHour = 3_600_000
const batchesASweep = 25

/**
 * Takes the bytes a seller sent and keeps one photograph of them, or says why not. The order is the cost: with uploads off nothing is looked at;
 * a file that is refused for what it is costs the database and the store nothing; a place and the day's count are taken before a pixel is decoded,
 * and only the picture written again by this server reaches the store, under a name made here.
 * A claim whose file was not stored, because the decoder refused it or the store did not answer in time, is given back with its count of the day.
 */
export async function receive(actor: Actor | undefined, bytes: Buffer, store: Store | undefined = theStore()): Promise<UploadAnswer> {
  if (!store || !accepting()) return { refused: 'off' }
  const unfit = await examine(bytes)
  if (unfit) return { refused: unfit }
  const { upload, pathname, refused } = await claimUpload(actor)
  if (!upload || !pathname) return { refused }
  const photo = await asWebp(bytes)
  if ('refused' in photo) {
    await settleUpload(actor, { upload })
    return { refused: photo.refused }
  }
  try {
    await store.put(pathname, photo.bytes)
  } catch (error) {
    console.error(`upload: ${error instanceof Error ? error.message : error}`)
    await settleUpload(actor, { upload })
    return { refused: 'unavailable' }
  }
  const kept = await settleUpload(actor, { upload, stored: { bytes: photo.bytes.length, width: photo.width, height: photo.height } })
  if (kept.upload) return { upload }
  await store.remove([pathname])
  return { refused: 'missing' }
}

/**
 * Removes from the store the files whose rows are gone: a sandbox that ended or was started over, a claim that was given back.
 * The queue is emptied a batch at a time until nothing is left, 25 batches at most in one sweep, so it cannot grow faster than a daily sweep empties it.
 * A file that could not be removed stays queued and is tried again by the next sweep. Asked for orphans too, it lists the store once
 * and removes every file older than an hour that no row holds.
 */
export async function sweep({ orphans = false } = {}, store: Store | undefined = theStore()) {
  if (!store) return { files: 0, orphans: 0 }
  let files = 0
  for (let batch = 0; batch < batchesASweep; batch++) {
    const removed = await removeQueuedFiles((pathnames) => store.remove(pathnames))
    if (removed === 0) break
    files += removed
  }
  if (!orphans) return { files, orphans: 0 }
  const old = (await store.list()).filter((each) => each.storedAt.getTime() < Date.now() - anHour)
  const unheld = await unheldFiles(old.map((each) => each.pathname))
  await store.remove(unheld)
  return { files, orphans: unheld.length }
}
