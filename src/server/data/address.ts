import { and, eq } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { getDb } from '../db/client'
import type * as schema from '../db/schema'
import { addresses } from '../db/schema'
import { shopping } from './cart'
import type { Actor } from './users'

type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>

/** The 34 provinces and cities of Nghị quyết 202/2025/QH15, in force from 12 June 2025. */
export const provinces = [
  'An Giang', 'Bắc Ninh', 'Cà Mau', 'Cao Bằng', 'Cần Thơ', 'Đà Nẵng', 'Đắk Lắk', 'Điện Biên', 'Đồng Nai', 'Đồng Tháp', 'Gia Lai', 'Hà Nội',
  'Hà Tĩnh', 'Hải Phòng', 'Huế', 'Hưng Yên', 'Khánh Hòa', 'Lai Châu', 'Lạng Sơn', 'Lào Cai', 'Lâm Đồng', 'Nghệ An', 'Ninh Bình', 'Phú Thọ',
  'Quảng Ngãi', 'Quảng Ninh', 'Quảng Trị', 'Sơn La', 'Tây Ninh', 'Thái Nguyên', 'Thanh Hóa', 'TP. Hồ Chí Minh', 'Tuyên Quang', 'Vĩnh Long',
] as const

const line = (longest: number) => z.string().trim().min(1).max(longest).regex(/^\P{Cc}*$/u)

/** Where an order goes: every field is typed by a stranger, so each is cut to a length and the province is one of the list. */
export const addressOf = z.object({
  recipient: line(60),
  phone: z.string().trim().max(20).regex(/^0(?: ?\d){9,10}$/),
  line: line(200),
  province: z.enum(provinces),
})
export type Address = z.infer<typeof addressOf>

/** The one address the actor has saved, or none. */
export async function readAddress(actor: Actor | undefined, db: Database = getDb()) {
  if (!actor) return { refused: 'nobody' as const }
  if (actor.role === 'admin') return { refused: 'role' as const }
  const [address] = await db
    .select({ recipient: addresses.recipient, phone: addresses.phone, line: addresses.line, province: addresses.province })
    .from(addresses)
    .where(and(eq(addresses.sandboxId, actor.sandboxId), eq(addresses.userId, actor.userId), shopping(actor)))
  return { address }
}
