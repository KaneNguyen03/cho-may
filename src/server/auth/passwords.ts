import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

type Work = { N: number; r: number; p: number }

/** One of the scrypt settings of https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt */
export const passwordWork: Work = { N: 65_536, r: 8, p: 2 }

const keyBytes = 32
const heaviest = 2 ** 17
const noSuchAccount = Buffer.alloc(16)

function derive(password: string, salt: Buffer, { N, r, p }: Work) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize('NFKC'), salt, keyBytes, { N, r, p, maxmem: 256 * N * r }, (error, key) => (error ? reject(error) : resolve(key))),
  )
}

export async function hashPassword(password: string, work = passwordWork) {
  const salt = randomBytes(16)
  const key = await derive(password, salt, work)
  return `scrypt$N=${work.N},r=${work.r},p=${work.p}$${salt.toString('base64url')}$${key.toString('base64url')}`
}

function parse(stored: string | null | undefined) {
  const [, N, r, p, salt, key] = /^scrypt\$N=(\d+),r=(\d+),p=(\d+)\$([\w-]+)\$([\w-]+)$/.exec(stored ?? '') ?? []
  const work = { N: Number(N), r: Number(r), p: Number(p) }
  if (!key || work.N > heaviest || work.r > 8 || work.p > 16) return undefined
  return { work, salt: Buffer.from(salt, 'base64url'), key: Buffer.from(key, 'base64url') }
}

/** Does the same work whether or not there is a hash to compare with, and compares in constant time. */
export async function verifyPassword(password: string, stored: string | null | undefined) {
  const known = parse(stored)
  const derived = await derive(password, known?.salt ?? noSuchAccount, known?.work ?? passwordWork)
  return known !== undefined && known.key.length === keyBytes && timingSafeEqual(derived, known.key)
}
