import { z } from 'zod'

const variables = z.object({
  DATABASE_URL: z.string().min(1),
})

const secret = z.string().min(16)

export function readSecret(name, source) {
  const parsed = secret.safeParse((source ?? process.env)[name])
  if (parsed.success) return parsed.data
  throw new Error(`${name} is not set, or is shorter than 16 characters`)
}

export function readEnv(source) {
  const parsed = variables.safeParse(source ?? process.env)
  if (parsed.success) return parsed.data
  const missing = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))]
  throw new Error(missing.map((name) => `${name} is not set`).join('; '))
}
