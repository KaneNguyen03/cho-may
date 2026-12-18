import { execFileSync } from 'node:child_process'
import { readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { commands, isShell } from './shell-words.mjs'

const refused = {
  merge: 'merging a pull request. The coordinator merges',
  main: 'a push to main. Work reaches main through a reviewed pull request',
  force: 'a force-push. Add a commit instead',
  branch: 'deleting a branch',
  deploy: 'a deploy or hosting command. Agents never deploy and never touch Vercel or Neon',
  env: 'touching an .env file other than .env.example. Agents never read a secret',
  secret: 'reading a token. Agents never read a secret',
  settings: 'changing repository settings. Only the owner changes them',
  hidden: 'a push or merge whose target the guard cannot read. Name the branch in the command itself',
  guard:
    'a command that names a file of the agent guard, or moves, removes or copies over a folder that holds one. The Read tool shows them; only the owner changes them',
}

const here = dirname(fileURLToPath(import.meta.url))
const guardFiles = ['agent-guard.mjs', 'shell-words.mjs', '../../.claude/settings.json', '../../.claude/settings.local.json'].map(
  (file) => resolve(here, file),
)
const guardFolders = ['.', '..', '../../.claude'].map((folder) => resolve(here, folder))
const rewriters = /^(mv|rm|rmdir|cp|rsync|ln|install|tar|unzip|chmod|chown)$/
const envNames = ['', '.local', '.development', '.production', '.test'].flatMap((kind) => [`.env${kind}`, `.env${kind}.local`])
const envFile = /(^|\/)\.env($|[.*?[{_-])/
const envInText = /(?<![\w$.-])\.env(?![A-Za-z0-9_])[\w.*-]*/g
const guardInText = /agent-guard\.mjs|shell-words\.mjs|(^|[^\w-])\.claude\b/
const tokenFile = /(^|\/)gh\/hosts\.yml$/
const hostingTools = new Set(['vercel', 'vc', 'neonctl', 'neon', 'netlify'])
const interpreters = /^(node|nodejs|deno|bun|tsx|ts-node|python[\d.]*|perl|ruby|php|g?awk|lua)$/
const textTakers = new Set(['grep', 'egrep', 'fgrep', 'rg', 'echo', 'printf', 'cat', 'tee'])
const readers = /(^|_)(Read|Grep|Glob|LS)$/
const wrappers = {
  sudo: ['-u', '-g'],
  env: ['-u', '-C'],
  nice: ['-n'],
  ionice: ['-c', '-n'],
  timeout: ['-s', '-k'],
  watch: ['-n'],
  xargs: ['-I', '-n', '-P', '-L', '-d'],
  npx: ['-p', '--package'],
  'wait-for-load.sh': [],
}
for (const word of 'bunx command builtin exec nohup time setsid doas if then elif else while until do ! {'.split(' '))
  wrappers[word] = []
const steering = /^(alias\.|remote\..*\.(push|mirror)$|push\.default$|url\..*insteadof$|branch\..*\.(merge|remote|pushremote)$)/i
const settingsPath =
  /^repos\/[^/]+\/[^/]+(\/(branches\/[^/]+\/(protection|rename)|rulesets|collaborators|hooks|keys|actions\/(permissions|secrets|variables)|dependabot\/secrets|environments|pages|topics|transfer|vulnerability-alerts|automated-security-fixes|private-vulnerability-reporting|interaction-limits|autolinks|properties)(\/.*)?)?$/
const mutation =
  /mergePullRequest|enablePullRequestAutoMerge|mergeBranch|deleteRef|updateRef|updateRepository|BranchProtectionRule|RepositoryRuleset/
const mcpTool =
  /merge_(pull|branch)|auto_?merge|delete_(branch|ref|repo)|update_(repo|branch_protection|ruleset)|deploy|vercel|neon/i
const mcpWrite = /push_files|create_or_update_file|delete_file/i

function isAssignment(word) {
  return /^[A-Za-z_]\w*=/.test(word)
}

function globMatches(pattern, name) {
  if (!/[*?[{]/.test(pattern)) return pattern === name
  const source = pattern
    .replace(/[.+^$()|\\]/g, '\\$&')
    .replace(/\[:\w+:\]/g, '\\s\\S')
    .replace(/\[(?:!|\\\^)/g, '[^')
    .replace(/\*+/g, '.*')
    .replace(/\?/g, '.')
    .replace(/\{([^}]*)\}/g, (_, list) => `(?:${list.split(',').join('|')})`)
  try {
    return new RegExp(`^${source}$`).test(name)
  } catch {
    return false
  }
}

function isEnvFile(path) {
  const name = basename(path)
  if (name === '.env.example') return false
  return envFile.test(path) || (name.startsWith('.') && envNames.some((env) => globMatches(name, env)))
}

function realPath(path) {
  try {
    return realpathSync(path)
  } catch {
    return path
  }
}

function among(known, path) {
  return known.some((one) => globMatches(path, one) || realPath(path) === one)
}

function isGuardFile(path) {
  return among(guardFiles, path)
}

function unwrap(argv) {
  let words = argv
  for (;;) {
    while (isAssignment(words[0] ?? '')) words = words.slice(1)
    const name = basename(words[0] ?? '')
    let skip = 0
    if (name === 'command' && /^-[vV]$/.test(words[1] ?? '')) return []
    if (Object.hasOwn(wrappers, name)) {
      skip = 1
      while (skip < words.length && (words[skip].startsWith('-') || isAssignment(words[skip])))
        skip += wrappers[name].includes(words[skip]) ? 2 : 1
      if (name === 'timeout') skip++
    } else if (['npm', 'pnpm', 'yarn', 'bun'].includes(name) && ['exec', 'dlx', 'x'].includes(words[1])) {
      skip = 2
      while (words[skip]?.startsWith('-')) skip++
    }
    if (skip === 0) return words
    words = words.slice(skip)
  }
}

function currentBranch(directory) {
  try {
    return execFileSync('git', ['-C', directory, 'symbolic-ref', '--quiet', '--short', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return ''
  }
}

function gitParts(words, directory) {
  const config = []
  let index = 1
  while (index < words.length && words[index].startsWith('-')) {
    const takesValue = ['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--config-env'].includes(words[index])
    if (words[index] === '-C') directory = resolve(directory, words[index + 1] ?? '')
    if (words[index] === '-c' || words[index] === '--config-env') config.push(words[index + 1] ?? '')
    if (words[index].startsWith('--config-env=')) config.push(words[index].slice(13))
    index += takesValue ? 2 : 1
  }
  return { command: words[index], args: words.slice(index + 1), directory, config }
}

function branchAfter(argv, directory) {
  if (basename(argv[0] ?? '') !== 'git') return undefined
  const { command, args } = gitParts(argv, directory)
  if (!/^(checkout|switch)$/.test(command) || args.includes('--')) return undefined
  const created = args.findIndex((word) => /^(-b|-B|-c|-C|--create|--force-create|--orphan)$/.test(word))
  if (created >= 0) return args[created + 1]
  const [target] = args.filter((word) => !word.startsWith('-'))
  return target === undefined || target === 'main' || command === 'switch' ? (target ?? 'main') : undefined
}

function pushRefusal(args, branch) {
  const positional = []
  for (let index = 0; index < args.length; index++) {
    const word = args[index]
    if (/^--(force|force-with-lease|force-if-includes|mirror)(=|$)/.test(word)) return refused.force
    if (word === '--delete') return refused.branch
    if (word === '--all' || word === '--branches') return refused.main
    if (['-o', '--push-option', '--repo', '--receive-pack', '--exec'].includes(word)) index++
    else if (/^-[A-Za-z]+$/.test(word)) {
      if (word.includes('f')) return refused.force
      if (word.includes('d')) return refused.branch
    } else if (!word.startsWith('-')) positional.push(word)
  }
  const refspecs = positional.slice(1)
  if (refspecs.some((refspec) => refspec.startsWith('+'))) return refused.force
  if (refspecs.some((refspec) => refspec.startsWith(':'))) return refused.branch
  if (refspecs.some((refspec) => refspec.includes('*'))) return refused.hidden
  const targets = (refspecs.length > 0 ? refspecs : ['HEAD'])
    .map((refspec) => refspec.split(':').at(-1))
    .map((target) => (target === 'HEAD' || target === '@' ? branch() : target))
  return targets.some((target) => target.replace(/^refs\/heads\//, '') === 'main') ? refused.main : null
}

function gitRefusal(words, directory, branchOf) {
  const { command, args, directory: where, config } = gitParts(words, directory)
  const short = (letters) => args.some((word) => /^-[A-Za-z]+$/.test(word) && letters.test(word))
  if (config.some((setting) => steering.test(setting.split('=')[0]))) return refused.hidden
  if (command === 'config' && args.some((word) => steering.test(word))) return refused.hidden
  if (command === 'credential') return refused.secret
  if (command === 'push') return pushRefusal(args, () => branchOf(where))
  if (command === 'branch' && (args.includes('--delete') || short(/[dD]/))) return refused.branch
  if (command === 'update-ref' && (args.includes('--delete') || short(/d/))) return refused.branch
  return null
}

function apiCall(args) {
  const takesValue = /^(-[XfFHqtp]|--(method|raw-field|field|header|input|jq|template|hostname|preview|cache))$/
  const fields = []
  let method = null
  let input = false
  let endpoint = null
  for (let index = 0; index < args.length; index++) {
    const [, flag, attached] = /^(--[a-z-]+)=(.*)$/s.exec(args[index]) ??
      /^(-[XfFHqtp])(.+)$/s.exec(args[index]) ?? [null, args[index]]
    if (takesValue.test(flag)) {
      const value = attached ?? args[++index] ?? ''
      if (flag === '-X' || flag === '--method') method = value.toUpperCase()
      if (/^(-[fF]|--(raw-field|field))$/.test(flag)) fields.push(value)
      if (flag === '--input') input = true
    } else if (!flag.startsWith('-')) endpoint ??= flag
  }
  return { method: method ?? (input || fields.length > 0 ? 'POST' : 'GET'), endpoint: endpoint ?? '', fields, input }
}

function httpCall(argv) {
  const input = argv.some((word) => /^(-d|--data.*|-F|--form.*|--json|-T|--upload-file)$/.test(word))
  let method = null
  argv.forEach((word, index) => {
    const named = /^(?:-X|--request|--method)(?:=(.+))?$/.exec(word)
    if (named) method = named[1] ?? argv[index + 1] ?? ''
    else if (/^-X./.test(word)) method = word.slice(2)
    else if (/^(PUT|POST|PATCH|DELETE)$/i.test(word)) method ??= word
  })
  return { method: (method ?? (input ? 'POST' : 'GET')).toUpperCase(), fields: [], input }
}

function endpointRefusal({ method, fields, input }, address) {
  const endpoint = address.replace(/^(https?:\/\/api\.github\.com)?\//, '').replace(/[?#].*$/, '')
  if (method === 'GET') return null
  if (/^repos\/[^/]+\/[^/]+\/(pulls\/\d+\/merge|merges)$/.test(endpoint)) return refused.merge
  const ref = /^repos\/[^/]+\/[^/]+\/git\/refs\/(.+)$/.exec(endpoint)?.[1]
  if (ref && method === 'DELETE') return refused.branch
  if (ref === 'heads/main') return refused.main
  if (ref && fields.includes('force=true')) return refused.force
  if (ref && input) return refused.hidden
  if (/^repos\/[^/]+\/[^/]+\/contents\//.test(endpoint)) {
    const branch = fields.find((field) => field.startsWith('branch='))?.slice(7)
    if (input) return refused.hidden
    if (!branch || /^(refs\/heads\/)?main$/.test(branch)) return refused.main
  }
  return settingsPath.test(endpoint) ? refused.settings : null
}

function ghRefusal(words) {
  const args = words.slice(1)
  const path = args
    .filter((word, index) => !word.startsWith('-') && !/^(-R|--repo)$/.test(args[index - 1] ?? ''))
    .join(' ')
  if (/^pr merge\b/.test(path)) return refused.merge
  if (/^pr close\b/.test(path) && args.some((word) => /^(--delete-branch|-[a-z]*d[a-z]*)$/.test(word)))
    return refused.branch
  if (/^repo (edit|delete|rename|archive|unarchive|deploy-key|autolink)\b/.test(path)) return refused.settings
  if (/^(secret|variable) (set|delete|remove)\b/.test(path)) return refused.settings
  if (/^alias (set|import)\b/.test(path)) return refused.hidden
  if (/^auth token\b/.test(path) || (/^auth\b/.test(path) && args.some((word) => /^(--show-token|-t)$/.test(word))))
    return refused.secret
  if (args[0] !== 'api') return null
  const call = apiCall(args.slice(1))
  return endpointRefusal(call, call.endpoint)
}

function takesText(words, directory) {
  const name = basename(words[0] ?? '')
  const [first] = words.slice(1).filter((word) => !word.startsWith('-'))
  if (name === 'git')
    return /^(commit|tag|notes|merge|stash|log|grep|show|revert|cherry-pick)$/.test(gitParts(words, directory).command)
  if (name === 'gh') return /^(pr|issue|release|search|api|repo|label|gist)$/.test(first)
  return name === 'orca' ? first === 'orchestration' : textTakers.has(name)
}

function toolRefusal(argv, context) {
  if (argv.some((word) => /\bapi\.vercel\.com\b/.test(word))) return refused.deploy
  const address = argv.find((word) => /api\.github\.com\//.test(word))
  const graph = argv.map((word) => mutation.exec(word)?.[0]).find(Boolean)
  if (graph && (address || argv.includes('graphql')))
    return /merge/i.test(graph) ? refused.merge : /Ref$/.test(graph) ? refused.branch : refused.settings
  const words = unwrap(argv)
  const name = basename(words[0] ?? '').replace(/@[^/]*$/, '')
  if (hostingTools.has(name)) return refused.deploy
  const runsText = isShell(name) || name === 'eval'
  const texts = runsText ? words.slice(1) : argv.filter((word) => /\s/.test(word))
  const rule = runsText || context.piped ? commandRefusal : takesText(words, context.directory) ? null : toolRefusal
  const reasons = [
    address && endpointRefusal(httpCall(argv), address),
    ...texts.map((text) => rule && scriptRefusal(text, context.directory, context.branchOf, rule)),
    ...argv.map((word, index) => {
      if (basename(word) === 'git') return gitRefusal(argv.slice(index), context.directory, context.branchOf)
      return basename(word) === 'gh' ? ghRefusal(argv.slice(index)) : null
    }),
  ]
  return reasons.find(Boolean) ?? null
}

function rewrites(words, directory) {
  const name = basename(words[0] ?? '')
  if (name === 'git') return /^(checkout|restore|rm|mv|clean|reset)$/.test(gitParts(words, directory).command)
  if (name === 'find') return words.some((word) => /^-(delete|exec|execdir|ok)$/.test(word))
  return rewriters.test(name)
}

function commandRefusal(argv, context) {
  const words = unwrap(argv)
  const pieces = argv.filter((word) => !/\s/.test(word)).flatMap((word) => [word, ...word.split(/[=:,]/)])
  const paths = pieces.filter(Boolean).map((piece) => resolve(context.directory, piece))
  if (pieces.some(isEnvFile)) return refused.env
  if (pieces.some((piece) => tokenFile.test(piece))) return refused.secret
  if (paths.some(isGuardFile)) return refused.guard
  if (rewrites(words, context.directory) && paths.some((path) => among(guardFolders, path))) return refused.guard
  if (interpreters.test(basename(words[0] ?? ''))) {
    const named = argv.flatMap((word) => word.match(envInText) ?? [])
    if (named.some((file) => file !== '.env.example')) return refused.env
    if (argv.some((word) => guardInText.test(word))) return refused.guard
  }
  return toolRefusal(argv, context)
}

function scriptRefusal(script, directory, branchOf, rule = commandRefusal) {
  const all = commands(script)
  const piped = all.some((argv) => argv.some((word) => isShell(word) || /^(eval|source)$/.test(word)))
  for (const argv of all) {
    if (argv[0] === 'cd' || argv[0] === 'pushd') directory = resolve(directory, argv[1] ?? '')
    const branch = branchAfter(argv, directory)
    if (branch !== undefined) branchOf = () => branch
    const reason = rule(argv, { directory, branchOf, piped })
    if (reason) return reason
  }
  return null
}

function strings(value, key = '', found = []) {
  if (typeof value === 'string') found.push([key, value])
  else if (Array.isArray(value)) for (const item of value) strings(item, key, found)
  else if (value && typeof value === 'object')
    for (const [name, inner] of Object.entries(value)) strings(inner, name, found)
  return found
}

export function refusal(call, branchOf = currentBranch) {
  const { tool_name: tool = '', tool_input: input = {}, cwd = process.cwd() } = call
  for (const [key, text] of strings(input)) {
    const reason = /^(command|cmd)$/i.test(key) ? scriptRefusal(text, cwd, branchOf) : null
    if (reason) return reason
    if (!/path|file|glob/i.test(key)) continue
    if (tool !== 'Write' && isEnvFile(text)) return refused.env
    if (!readers.test(tool) && isGuardFile(resolve(cwd, text))) return refused.guard
  }
  if (!tool.startsWith('mcp__')) return null
  const [found] = mcpTool.exec(tool) ?? []
  if (mcpWrite.test(tool) && /^(refs\/heads\/)?main$/.test(input.branch ?? 'main')) return refused.main
  if (!found) return null
  if (/merge/i.test(found)) return refused.merge
  return /delete/i.test(found) ? refused.branch : /update/i.test(found) ? refused.settings : refused.deploy
}

if (import.meta.main ?? realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let reason
  try {
    reason = refusal(JSON.parse(readFileSync(0, 'utf8')))
  } catch (error) {
    reason = `a tool call the guard could not read (${error.message})`
  }
  if (reason) {
    console.error(`Agent guard: refused, because this is ${reason}. Do not look for another way: stop and report it.`)
    process.exit(2)
  }
}
