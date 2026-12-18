import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { commands, isShell } from './shell-words.mjs'

const refused = {
  merge: 'merging a pull request. The coordinator merges',
  main: 'a push to main. Work reaches main through a reviewed pull request',
  force: 'a force-push. Add a commit instead',
  branch: 'deleting a branch',
  deploy: 'a deploy or hosting command. Agents never deploy and never touch Vercel or Neon',
  env: 'touching an .env file other than .env.example. Agents never read a secret',
  settings: 'changing repository settings. Only the owner changes them',
}

const envFile = /(^|\/)\.env($|[.*?[{_-])/
const hostingTools = new Set(['vercel', 'vc', 'neonctl', 'neon', 'netlify'])
const wrappers = {
  sudo: ['-u', '-g'],
  env: ['-u', '-C'],
  nice: ['-n'],
  ionice: ['-c', '-n'],
  timeout: ['-s', '-k'],
  xargs: ['-I', '-n', '-P', '-L', '-d'],
  npx: ['-p', '--package'],
  bunx: [],
  command: [],
  builtin: [],
  exec: [],
  nohup: [],
  time: [],
  'wait-for-load.sh': [],
}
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

function isEnvFile(path) {
  return envFile.test(path) && basename(path) !== '.env.example'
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
  const targets = (refspecs.length > 0 ? refspecs : ['HEAD'])
    .map((refspec) => refspec.split(':').at(-1))
    .map((target) => (target === 'HEAD' || target === '@' ? branch() : target))
  return targets.some((target) => target.replace(/^refs\/heads\//, '') === 'main') ? refused.main : null
}

function gitRefusal(words, directory, branchOf) {
  let index = 1
  while (index < words.length && words[index].startsWith('-')) {
    if (words[index] === '-C') directory = resolve(directory, words[index + 1] ?? '')
    index += ['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--config-env'].includes(words[index]) ? 2 : 1
  }
  const [command, ...args] = words.slice(index)
  const short = (letters) => args.some((word) => /^-[A-Za-z]+$/.test(word) && letters.test(word))
  if (command === 'push') return pushRefusal(args, () => branchOf(directory))
  if (command === 'branch' && (args.includes('--delete') || short(/[dD]/))) return refused.branch
  if (command === 'update-ref' && (args.includes('--delete') || short(/d/))) return refused.branch
  return null
}

function apiCall(args) {
  const takesValue = /^(-[XfFHqtp]|--(method|raw-field|field|header|input|jq|template|hostname|preview|cache))$/
  let method = null
  let sendsFields = false
  let endpoint = null
  for (let index = 0; index < args.length; index++) {
    const [, flag, attached] = /^(--[a-z-]+)=(.*)$/s.exec(args[index]) ??
      /^(-[XfFHqtp])(.+)$/s.exec(args[index]) ?? [null, args[index]]
    if (takesValue.test(flag)) {
      const value = attached ?? args[++index] ?? ''
      if (flag === '-X' || flag === '--method') method = value.toUpperCase()
      if (/^(-[fF]|--(raw-field|field|input))$/.test(flag)) sendsFields = true
    } else if (!flag.startsWith('-')) endpoint ??= flag
  }
  return {
    method: method ?? (sendsFields ? 'POST' : 'GET'),
    endpoint: (endpoint ?? '').replace(/^(https:\/\/api\.github\.com)?\//, '').replace(/[?#].*$/, ''),
  }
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
  if (args[0] !== 'api') return null
  const [found] = args.map((word) => mutation.exec(word)?.[0]).filter(Boolean)
  if (found) return /merge/i.test(found) ? refused.merge : /Ref$/.test(found) ? refused.branch : refused.settings
  const { method, endpoint } = apiCall(args.slice(1))
  if (method === 'GET') return null
  if (/^repos\/[^/]+\/[^/]+\/(pulls\/\d+\/merge|merges)$/.test(endpoint)) return refused.merge
  if (/^repos\/[^/]+\/[^/]+\/git\/refs\/heads\/main$/.test(endpoint))
    return method === 'DELETE' ? refused.branch : refused.main
  if (/^repos\/[^/]+\/[^/]+\/git\/refs\//.test(endpoint)) {
    if (method === 'DELETE') return refused.branch
    if (args.includes('force=true')) return refused.force
  }
  return settingsPath.test(endpoint) ? refused.settings : null
}

function toolRefusal(argv, directory, branchOf) {
  if (argv.some((word) => /\bapi\.vercel\.com\b/.test(word))) return refused.deploy
  const words = unwrap(argv)
  const name = basename(words[0] ?? '').replace(/@[^/]*$/, '')
  if (hostingTools.has(name)) return refused.deploy
  const scripts = isShell(name) || name === 'eval' ? words.slice(1) : []
  const quoted = argv.filter((word) => /\s/.test(word) && !scripts.includes(word))
  for (const [texts, rule] of [
    [scripts, commandRefusal],
    [quoted, toolRefusal],
  ])
    for (const text of texts) {
      const reason = scriptRefusal(text, directory, branchOf, rule)
      if (reason) return reason
    }
  for (let index = 0; index < argv.length; index++) {
    const tool = basename(argv[index])
    const reason =
      tool === 'git'
        ? gitRefusal(argv.slice(index), directory, branchOf)
        : tool === 'gh'
          ? ghRefusal(argv.slice(index))
          : null
    if (reason) return reason
  }
  return null
}

function commandRefusal(argv, directory, branchOf) {
  if (argv.some((word) => word.split(/[=:,]/).some(isEnvFile))) return refused.env
  return toolRefusal(argv, directory, branchOf)
}

function scriptRefusal(script, directory, branchOf, rule = commandRefusal) {
  for (const argv of commands(script)) {
    if (argv[0] === 'cd' || argv[0] === 'pushd') directory = resolve(directory, argv[1] ?? '')
    if (argv[0] === 'git' && /^(checkout|switch)$/.test(argv[1]) && argv[2] === 'main') branchOf = () => 'main'
    const reason = rule(argv, directory, branchOf)
    if (reason) return reason
  }
  return null
}

export function refusal(call, branchOf = currentBranch) {
  const { tool_name: tool = '', tool_input: input = {}, cwd = process.cwd() } = call
  if (tool === 'Bash') return scriptRefusal(input.command ?? '', cwd, branchOf)
  if (tool.startsWith('mcp__')) {
    const [found] = mcpTool.exec(tool) ?? []
    if (mcpWrite.test(tool) && /^(refs\/heads\/)?main$/.test(input.branch ?? 'main')) return refused.main
    if (!found) return null
    if (/merge/i.test(found)) return refused.merge
    return /delete/i.test(found) ? refused.branch : /update/i.test(found) ? refused.settings : refused.deploy
  }
  const paths = [input.file_path, input.notebook_path, input.path, input.glob]
  return tool !== 'Write' && paths.some((path) => typeof path === 'string' && isEnvFile(path))
    ? refused.env
    : null
}

if (import.meta.main) {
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
