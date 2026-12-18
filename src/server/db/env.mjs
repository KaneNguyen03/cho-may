import { z } from 'zod'

const variables = z.object({
  DATABASE_URL: z.string().min(1),
})

export function readEnv(source) {
  const parsed = variables.safeParse(source ?? process.env)
  if (parsed.success) return parsed.data
  const missing = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))]
  throw new Error(missing.map((name) => `${name} is not set`).join('; '))
}
