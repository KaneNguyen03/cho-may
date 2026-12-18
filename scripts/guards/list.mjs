import { spawnSync } from 'node:child_process'
import { atBase, isMain, read, root } from './lib.mjs'

export function listed(...manifests) {
  const names = manifests.flatMap((manifest) => (manifest ? (JSON.parse(manifest).guards ?? []) : []))
  const odd = names.find((name) => !/^[a-z][a-z0-9-]*$/.test(name))
  if (odd !== undefined) throw new Error(`"${odd}" is not the name of a guard`)
  return [...new Set(names)]
}

if (isMain(import.meta)) {
  const guards = listed(atBase('package.json'), read('package.json'))
  if (!process.argv.includes('--run')) console.log(JSON.stringify(guards))
  else {
    const run = (guard) => spawnSync('node', [`scripts/guards/${guard}.mjs`], { cwd: root, stdio: 'inherit' })
    if (guards.map((guard) => run(guard).status).some((status) => status !== 0)) process.exitCode = 1
  }
}
