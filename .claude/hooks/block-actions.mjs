// Claude Code PreToolUse hook: denies actions reserved for the maintainer (T-012).
//
// Bash commands are split into simple commands (on ; && || | & newlines and parentheses,
// inside $( ), backticks, <( ), bash -c / sh -c strings, eval and find -exec) and each one is
// checked. A shell that takes its script from stdin is denied, since the script is not parsed.
// Edit, Write and NotebookEdit are checked by the path they write to.
//
// Fail closed: a deny or ask is printed as JSON with exit code 0; any error exits 2, which
// Claude Code treats as "block the tool call and show stderr to the model". Failures before
// this file can handle them (a syntax error exits 1, missing node exits 127) are mapped to
// exit 2 by `|| exit 2` in the settings command.
//
// Known gaps — the hook does not see:
// - package scripts and tools that write files: pnpm <script>, npx, pnpm exec, make,
//   prettier --write, eslint --fix (formatters are allowed on purpose)
// - code run by an interpreter: node -e, python -c, ruby -e, script files (also bash <(…)),
//   source, and shells other than bash, sh, zsh and dash
// - a shell that is not first in a piped group, as in cat x | (cd y; bash)
// - files written by find -fprint, -fprintf and -fls
// - shell aliases and functions (the Bash tool loads the user's profile), git aliases
//   (git -c alias.ci=commit ci), and commands built from variables ($g push, eval "$x")
// - other file-changing commands: cp, mv, touch, ln, mkdir, install, dd of=, patch,
//   git apply, curl -o, wget -O, tar -x, unzip (plain rm, cp, mv and touch are allowed on purpose)
// - git checkout <file> without --, git checkout -f, git switch --discard-changes,
//   git stash drop/clear, gh pr create with options before pr
// - redirections after cd: targets resolve against the session cwd, so cd /tmp && echo > x
//   is denied and cd .. && echo > x may be allowed
// - symlinks and case-insensitive paths (src/App/ on macOS) into src/app/ or .claude/
// - [[ a > b ]] and case ... ) patterns, which are denied as redirection or unparseable
// - ls *.sh | xargs bash, a false deny: the files are arguments, but it is read as a piped shell
// - MCP tools and any tool other than Bash, Edit, Write and NotebookEdit
// - failures before this file runs: a syntax error or missing node exits 1 or 127, which the
//   settings command maps to exit 2
// - a hook timeout: it is not mapped to exit 2, so the call still goes through
import { writeSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

process.exitCode = 2

function failClosed(error) {
  try {
    writeSync(2, `block-actions: ${error instanceof Error ? error.message : String(error)}\n`)
  } finally {
    process.exit(2)
  }
}

process.on('uncaughtException', failClosed)
process.on('unhandledRejection', failClosed)

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

const PREFIX = 'Blocked by .claude/hooks/block-actions.mjs: '
const EDIT_ONLY = 'Change files only with Edit and Write.'
const RECURSIVE_DELETE =
  'recursive deletes are reserved for the maintainer. Name the files and ask.'
const DISCARDS = 'discards uncommitted changes and is reserved for the maintainer.'

const GIT_DENIED = {
  commit:
    'committing is reserved for the maintainer. Leave the change in the working tree for review.',
  push: 'pushing is reserved for the maintainer.',
  restore: `git restore ${DISCARDS}`,
}
const GIT_REWRITES = new Set(['merge', 'rebase', 'cherry-pick', 'revert', 'am'])
const GIT_VALUE_OPTIONS = new Set([
  '-C',
  '-c',
  '--git-dir',
  '--work-tree',
  '--namespace',
  '--config-env',
])

const WRAPPERS = {
  builtin: {},
  command: {},
  exec: { valueOptions: ['-a'] },
  nohup: {},
  time: {},
  env: { valueOptions: ['-u', '-C', '-S', '--unset', '--chdir', '--split-string'] },
  nice: { valueOptions: ['-n', '--adjustment'] },
  timeout: { valueOptions: ['-s', '-k', '--signal', '--kill-after'], positional: 1 },
  sudo: { valueOptions: ['-u', '-g', '-C', '-D', '-h', '-p', '-r', '-t', '-U'] },
  xargs: { valueOptions: ['-I', '-L', '-n', '-P', '-s', '-E', '-d', '-a'] },
}
const RESERVED_WORDS = new Set([
  '!',
  '{',
  '}',
  'if',
  'then',
  'else',
  'elif',
  'do',
  'while',
  'until',
])
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash'])
const STDIN_OPERATORS = new Set(['<', '<<', '<<-', '<<<'])
const FIND_EXEC = new Set(['-exec', '-execdir', '-ok', '-okdir'])
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*\+?=/
const REDIRECT_OPERATORS = ['&>>', '&>', '>>', '>|', '>&', '<<<', '<<-', '<<', '<>', '<&', '>', '<']
const WRITE_OPERATORS = new Set(['&>>', '&>', '>>', '>|', '>&', '<>', '>'])

const deny = (reason) => ({ decision: 'deny', reason })
const ask = (reason) => ({ decision: 'ask', reason })

class ParseError extends Error {}

function isInside(path, dir) {
  return path === dir || path.startsWith(dir + sep)
}

function writesIntoProject(target, base) {
  if (/[$`]/.test(target)) return true
  const expanded = target === '~' || target.startsWith('~/') ? homedir() + target.slice(1) : target
  return isInside(resolve(base, expanded), repoRoot)
}

// True if a short-option word like -rf or -pi.bak sets one of `letters`; stops at an option
// that takes a value, so -Mstrict or -efoo do not count.
function hasShortFlag(word, letters, valueLetters = '') {
  if (!/^-[^-]/.test(word)) return false
  for (const char of word.slice(1)) {
    if (letters.includes(char)) return true
    if (valueLetters.includes(char) || !/[a-zA-Z]/.test(char)) return false
  }
  return false
}

// A small shell lexer: returns the simple commands in `src` as { words, redirects }, including
// those nested in substitutions. Words are unquoted; expansions keep a `$` so they stay visible.
function parseCommand(src) {
  const state = { src, i: 0 }
  const out = []
  parseList(state, null, out)
  return out
}

function parseList(state, closer, out) {
  const { src } = state
  let words = []
  let redirects = []
  let word = null
  let redirect = null
  let heredocs = []
  let depth = 0
  // Set by | and kept until the next command, which reads the pipe on stdin.
  let piped = false

  const append = (text) => {
    word = (word ?? '') + text
  }
  const endWord = () => {
    if (word === null) return
    if (redirect === '<<' || redirect === '<<-') {
      heredocs.push({ delimiter: word, stripTabs: redirect === '<<-' })
      redirects.push({ operator: redirect, target: word })
    } else if (redirect) {
      redirects.push({ operator: redirect, target: word })
    } else {
      words.push(word)
    }
    word = null
    redirect = null
  }
  const endCommand = () => {
    endWord()
    if (redirect) throw new ParseError('redirection without a target')
    if (words.length > 0 || redirects.length > 0) {
      out.push({ words, redirects, piped })
      piped = false
    }
    words = []
    redirects = []
  }

  while (state.i < src.length) {
    const char = src[state.i]
    const next = src[state.i + 1]

    if (char === ' ' || char === '\t') {
      endWord()
      state.i++
    } else if (char === '\n') {
      endCommand()
      state.i++
      skipHeredocBodies(state, heredocs)
      heredocs = []
    } else if (char === '#' && word === null) {
      const end = src.indexOf('\n', state.i)
      state.i = end === -1 ? src.length : end
    } else if (char === '\\') {
      if (next === undefined) throw new ParseError('trailing backslash')
      if (next !== '\n') append(next)
      state.i += 2
    } else if (char === "'") {
      const end = src.indexOf("'", state.i + 1)
      if (end === -1) throw new ParseError('unterminated single quote')
      append(src.slice(state.i + 1, end))
      state.i = end + 1
    } else if (char === '"') {
      append(readDoubleQuoted(state, out))
    } else if (char === '`') {
      append(readBackticks(state, out))
    } else if (char === '$') {
      append(readDollar(state, out))
    } else if ((char === '<' || char === '>') && next === '(' && word === null) {
      state.i += 2
      parseList(state, ')', out)
      append('$(…)')
    } else if (char === '<' || char === '>' || (char === '&' && next === '>')) {
      // A word of digits right before the operator is a file descriptor, as in 2>.
      if (word !== null && /^\d+$/.test(word) && char !== '&') word = null
      else endWord()
      if (redirect) throw new ParseError('redirection without a target')
      redirect = REDIRECT_OPERATORS.find((operator) => src.startsWith(operator, state.i))
      state.i += redirect.length
    } else if (char === ';' || char === '|' || char === '&') {
      endCommand()
      piped = char === '|' && next !== '|'
      state.i += next === char || (char === '|' && next === '&') ? 2 : 1
    } else if (char === '(') {
      endCommand()
      depth++
      state.i++
    } else if (char === ')') {
      endCommand()
      state.i++
      if (depth > 0) depth--
      else if (closer === ')') return
      else throw new ParseError('unbalanced )')
    } else {
      append(char)
      state.i++
    }
  }

  if (closer) throw new ParseError('unterminated substitution')
  if (depth > 0) throw new ParseError('unbalanced (')
  endCommand()
}

function skipHeredocBodies(state, heredocs) {
  const { src } = state
  for (const { delimiter, stripTabs } of heredocs) {
    while (state.i < src.length) {
      const newline = src.indexOf('\n', state.i)
      const end = newline === -1 ? src.length : newline
      const line = src.slice(state.i, end)
      state.i = end + 1
      if ((stripTabs ? line.replace(/^\t+/, '') : line) === delimiter) break
    }
  }
}

function readDoubleQuoted(state, out) {
  const { src } = state
  let text = ''
  state.i++
  for (;;) {
    const char = src[state.i]
    const next = src[state.i + 1]
    if (char === undefined) throw new ParseError('unterminated double quote')
    if (char === '"') {
      state.i++
      return text
    }
    if (char === '\\' && next !== undefined && '$`"\\\n'.includes(next)) {
      if (next !== '\n') text += next
      state.i += 2
    } else if (char === '`') {
      text += readBackticks(state, out)
    } else if (char === '$') {
      text += readDollar(state, out)
    } else {
      text += char
      state.i++
    }
  }
}

function readBackticks(state, out) {
  const { src } = state
  let end = state.i + 1
  while (src[end] !== '`') {
    if (end >= src.length) throw new ParseError('unterminated backtick')
    end += src[end] === '\\' ? 2 : 1
  }
  const inner = src.slice(state.i + 1, end).replace(/\\([`$\\])/g, '$1')
  out.push(...parseCommand(inner))
  state.i = end + 1
  return '$(…)'
}

function readDollar(state, out) {
  const { src } = state
  if (src.startsWith('$((', state.i)) {
    let parens = 0
    for (let end = state.i + 1; end < src.length; end++) {
      if (src[end] === '(') parens++
      if (src[end] === ')' && --parens === 0) {
        state.i = end + 1
        return '$((…))'
      }
    }
    throw new ParseError('unterminated arithmetic')
  }
  if (src[state.i + 1] === '(') {
    state.i += 2
    parseList(state, ')', out)
    return '$(…)'
  }
  if (src[state.i + 1] === '{') {
    const end = src.indexOf('}', state.i)
    if (end === -1) throw new ParseError('unterminated ${')
    state.i = end + 1
    return '${…}'
  }
  state.i++
  return '$'
}

// Strips assignments, reserved words and wrappers such as env or xargs from the front.
function unwrap(words) {
  let i = 0
  while (i < words.length) {
    const word = words[i]
    if (RESERVED_WORDS.has(word) || ASSIGNMENT.test(word)) {
      i++
      continue
    }
    const wrapper = WRAPPERS[basename(word)]
    if (!wrapper) return words.slice(i)
    i++
    while (i < words.length && words[i].startsWith('-')) {
      if (wrapper.valueOptions?.includes(words[i])) i++
      i++
    }
    i += wrapper.positional ?? 0
  }
  return []
}

// True if a shell given these arguments takes its script from stdin rather than from -c or a file.
function readsScriptFromStdin(args) {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '-' || arg === '/dev/stdin' || hasShortFlag(arg, 's')) return true
    if (arg === '--') return args[i + 1] === undefined
    if (!/^[-+]/.test(arg)) return false
    if (/^[-+][a-zA-Z]*[oO]$/.test(arg) || arg === '--rcfile' || arg === '--init-file') i++
  }
  return true
}

// The commands that find runs itself: the words after -exec and its variants, up to ; or {} +.
function findExecCommands(args) {
  const commands = []
  for (let i = 0; i < args.length; i++) {
    if (!FIND_EXEC.has(args[i])) continue
    const words = []
    for (i++; i < args.length; i++) {
      if (args[i] === ';' || (args[i] === '+' && args[i - 1] === '{}')) break
      words.push(args[i])
    }
    commands.push(words)
  }
  return commands
}

function checkCommand(command, base) {
  for (const simple of parseCommand(command)) {
    const decision = checkSimpleCommand(simple, base)
    if (decision) return decision
  }
  return null
}

function checkSimpleCommand({ words, redirects, piped }, base) {
  for (const { operator, target } of redirects) {
    if (!WRITE_OPERATORS.has(operator)) continue
    if (operator === '>&' && /^(\d+|-)$/.test(target)) continue
    if (writesIntoProject(target, base)) {
      return deny(
        `redirection into ${target} modifies a file. Change files only with Edit and Write; use /dev/null to discard output.`,
      )
    }
  }

  const [first, ...args] = unwrap(words)
  if (first === undefined) return null
  const name = basename(first)

  if (SHELLS.has(name)) {
    const flag = args.findIndex((arg) => hasShortFlag(arg, 'c'))
    if (flag !== -1) {
      return args[flag + 1] === undefined ? null : checkCommand(args[flag + 1], base)
    }
    const fed = piped || redirects.some(({ operator }) => STDIN_OPERATORS.has(operator))
    return fed && readsScriptFromStdin(args)
      ? deny('run shell scripts through the Bash tool directly, not via stdin')
      : null
  }

  switch (name) {
    case 'eval':
      return checkCommand(args.join(' '), base)
    case 'git':
      return checkGit(args)
    case 'gh':
      return args[0] === 'pr' && (args[1] === 'create' || args[1] === 'merge')
        ? deny('opening and merging pull requests is reserved for the maintainer.')
        : null
    case 'rm':
      return args.some((arg) => arg.startsWith('--r') || hasShortFlag(arg, 'rR'))
        ? deny(RECURSIVE_DELETE)
        : null
    case 'find':
      if (args.includes('-delete')) return deny(RECURSIVE_DELETE)
      for (const exec of findExecCommands(args)) {
        const decision = checkSimpleCommand({ words: exec, redirects: [] }, base)
        if (decision) return decision
      }
      return null
    case 'docker':
      return args[0] === 'compose' ? checkComposeDown(args.slice(1)) : null
    case 'docker-compose':
      return checkComposeDown(args)
    case 'sed':
      return args.some((arg) => arg.startsWith('--i') || hasShortFlag(arg, 'i', 'efl'))
        ? deny(`sed -i modifies files through the shell. ${EDIT_ONLY}`)
        : null
    case 'perl':
      return args.some((arg) => hasShortFlag(arg, 'i', 'MmIeExdDCF'))
        ? deny(`perl -i modifies files through the shell. ${EDIT_ONLY}`)
        : null
    case 'truncate':
      return deny(`truncate modifies files through the shell. ${EDIT_ONLY}`)
    case 'tee': {
      const target = args.find((arg) => !arg.startsWith('-') && writesIntoProject(arg, base))
      return target === undefined ? null : deny(`tee into ${target} modifies a file. ${EDIT_ONLY}`)
    }
    default:
      return null
  }
}

function checkGit(args) {
  let i = 0
  while (i < args.length && args[i].startsWith('-')) {
    if (GIT_VALUE_OPTIONS.has(args[i])) i++
    i++
  }
  const subcommand = args[i]
  const rest = args.slice(i + 1)

  if (Object.hasOwn(GIT_DENIED, subcommand)) return deny(GIT_DENIED[subcommand])
  if (GIT_REWRITES.has(subcommand)) {
    return deny(
      `git ${subcommand} creates or rewrites commits, which is reserved for the maintainer.`,
    )
  }
  if (subcommand === 'checkout' && rest.includes('--')) {
    return deny(`git checkout -- <file> ${DISCARDS}`)
  }
  if (
    subcommand === 'clean' &&
    rest.some((arg) => arg === '--force' || hasShortFlag(arg, 'f', 'e'))
  ) {
    return deny('git clean deletes untracked files and is reserved for the maintainer.')
  }
  if (subcommand === 'reset' && rest.includes('--hard')) {
    return deny('git reset --hard discards uncommitted work and is reserved for the maintainer.')
  }
  return null
}

function checkComposeDown(args) {
  const down = args.indexOf('down')
  if (down === -1) return null
  const removesVolumes = args
    .slice(down + 1)
    .some((arg) => arg === '--volumes' || hasShortFlag(arg, 'v', 't'))
  return removesVolumes
    ? deny(
        'docker compose down -v deletes the database volumes and is reserved for the maintainer.',
      )
    : null
}

function checkPath(filePath, base) {
  const path = resolve(base, filePath)
  const name = basename(path)
  if (
    name === '.env' ||
    name.startsWith('.env.') ||
    path === join(repoRoot, '.claude', 'settings.local.json')
  ) {
    return deny('secret files are edited only by the maintainer.')
  }
  if (isInside(path, join(repoRoot, 'src', 'app'))) {
    return ask(
      "edits under src/app/ (routes, layouts, the server/client boundary) need the maintainer's approval.",
    )
  }
  if (isInside(path, join(repoRoot, '.claude'))) {
    return ask("edits under .claude/ (agents, hooks, settings) need the maintainer's approval.")
  }
  return null
}

function decide({ tool_name: tool, tool_input: toolInput, cwd }) {
  const base = typeof cwd === 'string' ? cwd : repoRoot
  if (tool === 'Edit' || tool === 'Write') return checkPath(toolInput.file_path, base)
  if (tool === 'NotebookEdit') return checkPath(toolInput.notebook_path, base)
  if (tool !== 'Bash') return null
  try {
    return checkCommand(toolInput.command, base)
  } catch (error) {
    if (!(error instanceof ParseError)) throw error
    return deny('this command could not be parsed safely. Split it into simpler commands.')
  }
}

try {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  const result = decide(JSON.parse(Buffer.concat(chunks).toString('utf8')))

  if (result) {
    const output = {
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: result.decision,
        permissionDecisionReason: PREFIX + result.reason,
      },
    }
    writeSync(1, JSON.stringify(output) + '\n')
  }
  process.exit(0)
} catch (error) {
  failClosed(error)
}
