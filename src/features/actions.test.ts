import { readdirSync, readFileSync } from 'node:fs'
import { expect, test, vi } from 'vitest'
import * as account from './account/actions'
import * as admin from './admin/actions'
import * as cart from './cart/actions'
import * as checkout from './checkout/actions'
import * as demo from './demo/actions'
import * as orders from './orders/actions'
import * as seller from './seller/actions'

vi.mock('next/cache', () => ({ refresh: vi.fn(), revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`redirect to ${to}`)
  },
  unstable_rethrow: () => undefined,
}))
vi.mock('../server/auth/actor', () => ({
  getActor: async () => undefined,
  sessionHash: async () => undefined,
  clientAddress: async () => '203.0.113.1',
  keepSession: async () => undefined,
  dropSession: async () => undefined,
  orResting: async (work: () => Promise<unknown>) => work(),
}))

type Action = (state: object, form: never) => Promise<{ refused?: string } | undefined>
const modules: Record<string, Record<string, unknown>> = { account, admin, cart, checkout, demo, orders, seller }
const actions = Object.entries(modules).flatMap(([folder, module]) =>
  Object.entries(module)
    .filter(([, exported]) => typeof exported === 'function')
    .map(([name, action]) => [`${folder}.${name}`, action as Action] as const),
)
const here = new URL('.', import.meta.url)

test('every file of server actions is among the ones tried here, and every action of each', () => {
  const files = readdirSync(here, { recursive: true, encoding: 'utf8' }).filter((file) => /(^|\/)actions\.ts$/.test(file))
  expect(files.map((file) => file.split('/')[0]).toSorted()).toEqual(Object.keys(modules).toSorted())
  const declared = files.flatMap((file) => [...readFileSync(new URL(file, here), 'utf8').matchAll(/^export async function (\w+)/gm)].map((found) => `${file.split('/')[0]}.${found[1]}`))
  expect(actions.map(([name]) => name).toSorted()).toEqual(declared.toSorted())
  expect(actions).toHaveLength(13)
})

test.each(actions)('%s, called by hand with something that is not a form, answers a refusal in words and never fails', async (_, action) => {
  for (const notAForm of ['x', undefined, null, 7, {}, [], { get: 'x' }, new URLSearchParams('do=buyer')]) {
    const answer = await action({}, notAForm as never)
    expect(answer?.refused, `handed ${JSON.stringify(notAForm)}`).toBeTruthy()
  }
})
