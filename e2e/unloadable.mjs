import Module from 'node:module'

const load = Module._load
const kept = /(^|[\\/])sharp([\\/]|$)|_sharp_|@vercel[\\/_]blob/

Module._load = function unloadable(request, ...rest) {
  if (kept.test(request)) throw new Error(`${request.split(/[\\/]/).pop()} cannot be loaded in this server`)
  return load.call(this, request, ...rest)
}
