// Path guard: which paths a tool call touches, and whether each lies inside the project, a
// folder the project's CLAUDE.md allows, or a folder allowed for this session.
// Ported from the settings hook confirm_outside_dir.py, so both read the same CLAUDE.md list.

export const FILE_TOOLS = ['Read', 'Edit', 'Write', 'Glob', 'Grep', 'NotebookEdit']
export const SHELL_TOOLS = ['Bash', 'PowerShell']
export const READ_TOOLS = ['Read', 'Glob', 'Grep']

const PATH_KEYS = ['file_path', 'path', 'notebook_path']
const IGNORED_PATHS = new Set(['/dev/null', 'nul', '$null'])
const CD_COMMANDS = new Set(['cd', 'chdir', 'pushd', 'set-location', 'sl'])

// Bare tokens may contain backslash-escaped spaces (`Claude\ Project`).
const TOKEN_PATTERN = /"([^"]*)"|'([^']*)'|((?:\\ |\S)+)/g
const SPLIT_PATTERN = /[=<>|;&()]/
const DRIVE_PATTERN = /^[A-Za-z]:[\\/]/
const HOME_PATTERN = /^(~|\$HOME|%USERPROFILE%|\$env:USERPROFILE)(?=[\\/]|$)/i
const GIT_BASH_DRIVE_PATTERN = /^\/([A-Za-z])(\/|$)/
// A Windows switch such as `/c`, `/E`, `/MIR` or `/XD:x`: a word after one slash, no further slash.
// Git Bash's escaped form `//c` is one too.
const SWITCH_PATTERN = /^\/\/?[A-Za-z0-9?]+(:[^/]*)?$/

const ALLOWED_SECTION_PATTERN = /^#+\s*(Allowed External Directories|외부 허용 디렉토리)\s*$/i
const HEADING_PATTERN = /^#+\s/
const ALLOWED_ITEM_PATTERN = /^\s*-\s+`([^`]+)`/

/** The guard's words, in Korean when the settings' `language` is Korean, otherwise English. */
const GUARD_TEXT = {
  en: {
    allowOnce: 'Allow once',
    allowSession: 'Allow for this session',
    allowAlways: 'Always allow (add to CLAUDE.md)',
    refuse: 'Refuse',
    header: 'Path check',
    ask: (paths: string, root: string) => `[Outside the project] ${paths} is outside the project folder (${root}). Allow access?`,
    refused: (paths: string) => `The user refused access outside the project (${paths}).`,
    listAsk: (before: string, after: string) =>
      `[Allowed list change] CLAUDE.md's Allowed External Directories would change from ${before} to ${after}. Go ahead?`,
    listRefused: "The user refused the change to CLAUDE.md's Allowed External Directories.",
    failed: "The path check failed (or the question was closed), so the call didn't run.",
    allowedCall: 'Read allowed at the path check',
    allowedDir: 'Read in an allowed external folder',
  },
  ko: {
    allowOnce: '이번만 허용',
    allowSession: '이번 세션 동안 허용',
    allowAlways: '항상 허용 (CLAUDE.md 에 추가)',
    refuse: '거부',
    header: '경로 확인',
    ask: (paths: string, root: string) => `[프로젝트 외부 접근] ${paths} 은(는) 프로젝트 디렉토리(${root}) 밖입니다. 접근해도 될까요?`,
    refused: (paths: string) => `사용자가 프로젝트 밖 경로 접근(${paths})을 거부했습니다.`,
    listAsk: (before: string, after: string) =>
      `[예외 디렉토리 변경] CLAUDE.md 의 Allowed External Directories 목록이 ${before} → ${after} 로 바뀝니다. 진행할까요?`,
    listRefused: '사용자가 CLAUDE.md 의 Allowed External Directories 변경을 거부했습니다.',
    failed: '경로 확인 중 오류가 나서(또는 질문이 닫혀서) 실행하지 않았습니다.',
    allowedCall: '경로 확인에서 허용한 읽기',
    allowedDir: '허용된 외부 디렉토리 읽기',
  },
}

export type GuardText = (typeof GUARD_TEXT)['en']

export function guardText(language: unknown): GuardText {
  return typeof language === 'string' && /korean|한국어|한국말|한글/i.test(language) ? GUARD_TEXT.ko : GUARD_TEXT.en
}

/** A path touched by a call; `isDir` when the tool names a folder rather than a file. */
export type Candidate = { path: string; base: string; isDir: boolean }

/**
 * An absolute, `/`-separated path with `.` and `..` folded: `~` and the home variables expand,
 * Git Bash's `/d/x` reads as `d:/x`, and Windows paths are lower-cased (their case doesn't matter).
 */
export function normPath(path: string, base: string, home: string): string {
  let s = path.replace(HOME_PATTERN, home).replace(/\\/g, '/')
  s = s.replace(GIT_BASH_DRIVE_PATTERN, (_, drive: string) => `${drive}:/`)

  if (!/^[A-Za-z]:\//.test(s) && !s.startsWith('/')) {
    s = `${base.replace(/\\/g, '/')}/${s}`
  }

  const prefix = /^[A-Za-z]:\//.test(s) ? s.slice(0, 3) : s.startsWith('//') ? '//' : '/'
  const parts: string[] = []

  for (const part of s.slice(prefix.length).split('/')) {
    if (part === '..') {
      parts.pop()
    } else if (part !== '' && part !== '.') {
      parts.push(part)
    }
  }

  const joined = prefix + parts.join('/')
  return prefix === '/' ? joined : joined.toLowerCase()
}

export function isInside(path: string, dir: string): boolean {
  return path === dir || path.startsWith(dir.endsWith('/') ? dir : `${dir}/`)
}

export function parentDir(path: string): string {
  const cut = path.lastIndexOf('/')
  return cut <= 0 || path.slice(0, cut).endsWith(':') ? path.slice(0, cut + 1) : path.slice(0, cut)
}

function looksLikePath(token: string): boolean {
  // Slashes alone are operators (`/`, `/=` once split at `=`, `//`), not the root folder.
  if (/^\/+$/.test(token) || SWITCH_PATTERN.test(token)) {
    return false
  }
  // A network path names a server and a share (`\\server\share`); `\\x1b[0` is an escape.
  if (/^[\\/]{2}/.test(token) && !/^[\\/]{2}[^\\/]+[\\/][^\\/]/.test(token)) {
    return false
  }
  return (
    DRIVE_PATTERN.test(token) ||
    /^(\/|\\\\|~|\$HOME|%USERPROFILE%|\$env:USERPROFILE)/i.test(token) ||
    token.replace(/\\/g, '/').split('/').includes('..')
  )
}

/** Where Git Bash's own folders really are: `/` is Git's folder, `/bin` its `usr/bin`, `/tmp` the temp folder. */
export type Mounts = { root: string; tmp: string }

/** A Git Bash path as the Windows path it stands for; drive paths (`/c/x`) and others stay as they are. */
function mounted(token: string, mounts: Mounts): string {
  // A one-level token (`/s`) stays a switch, as in `cmd //c dir /s`.
  if (
    !token.startsWith('/') ||
    token.startsWith('//') ||
    GIT_BASH_DRIVE_PATTERN.test(token) ||
    SWITCH_PATTERN.test(token) ||
    IGNORED_PATHS.has(token.toLowerCase())
  ) {
    return token
  }
  if (/^\/tmp(\/|$)/.test(token)) {
    return mounts.tmp + token.slice(4)
  }
  if (/^\/bin(\/|$)/.test(token)) {
    return `${mounts.root}/usr/bin${token.slice(4)}`
  }
  return mounts.root + token
}

/**
 * The folder Claude Code keeps this project's own data in (memory, transcripts, tool results):
 * `<config>/projects/<the project path with every character but letters and digits as '-'>`.
 */
export function projectDataDir(configDir: string, root: string): string {
  return `${configDir}/projects/${root.replace(/[^A-Za-z0-9]/g, '-')}`
}

/** Paths listed as "- `<path>`" under the Allowed External Directories heading. */
export function loadAllowedDirs(text: string): string[] {
  const dirs: string[] = []
  let inSection = false

  for (const line of text.split(/\r?\n/)) {
    if (ALLOWED_SECTION_PATTERN.test(line)) {
      inSection = true
    } else if (HEADING_PATTERN.test(line)) {
      inSection = false
    } else if (inSection) {
      const item = ALLOWED_ITEM_PATTERN.exec(line)?.[1]
      if (item !== undefined) {
        dirs.push(item.trim())
      }
    }
  }

  return dirs
}

/**
 * CLAUDE.md's text with these folders added to its Allowed External Directories list (after the
 * last item, or as a new section at the end). Folders already listed are skipped; home reads as `~`.
 */
export function withAllowedDirs(text: string, dirs: string[], home: string): string {
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const listed = loadAllowedDirs(text).map(dir => normPath(dir, home, home))
  const homeDir = normPath(home, home, home)
  const items = [...new Set(dirs)]
    .filter(dir => !listed.includes(dir))
    .map(dir => `- \`${isInside(dir, homeDir) ? `~${dir.slice(homeDir.length)}` : dir}\``)

  if (items.length === 0) {
    return text
  }

  const lines = text.split(/\r?\n/)
  const start = lines.findIndex(line => ALLOWED_SECTION_PATTERN.test(line))

  if (start === -1) {
    const before = text === '' ? '' : text.replace(/(\r?\n)*$/, '') + eol + eol
    return `${before}# Allowed External Directories${eol}${eol}${items.join(eol)}${eol}`
  }

  let at = start + 1
  for (let i = start + 1; i < lines.length && !HEADING_PATTERN.test(lines[i]); i++) {
    if (ALLOWED_ITEM_PATTERN.test(lines[i])) {
      at = i + 1
    }
  }
  lines.splice(at, 0, ...items)
  return lines.join(eol)
}

/** The file's content after this Edit or Write, or null for other tools. */
export function editedText(tool: string, input: Record<string, unknown>, current: string): string | null {
  const str = (key: string) => (typeof input[key] === 'string' ? (input[key] as string) : '')

  if (tool === 'Write') {
    return str('content')
  }
  if (tool === 'Edit') {
    const [old, replacement] = [str('old_string'), str('new_string')]
    if (!old) {
      return current
    }
    return input.replace_all === true ? current.split(old).join(replacement) : current.replace(old, () => replacement)
  }
  return null
}

/**
 * Path-like tokens of a shell command, each with the folder it is relative to: a `cd <dir>`
 * moves that folder for the tokens after it, until a `)` leaves the subshell. With `mounts`
 * (Git Bash) a path reads as where it really is.
 */
export function shellCandidates(command: string, cwd: string, home: string, mounts?: Mounts): Candidate[] {
  const found: Candidate[] = []
  let base = cwd
  let expectCdTarget = false

  for (const [, dq, sq, bare] of command.matchAll(TOKEN_PATTERN)) {
    const parts = bare ? bare.replace(/\\ /g, ' ').split(SPLIT_PATTERN) : [dq ?? sq ?? '']

    parts.forEach((raw, i) => {
      if (i > 0) {
        expectCdTarget = false // a separator (; & | ...) ended the cd command
      }
      const trimmed = raw.trim()
      const part = mounts ? mounted(trimmed, mounts) : trimmed
      if (!part) {
        return
      }
      if (expectCdTarget) {
        if (part.startsWith('-') || SWITCH_PATTERN.test(part)) {
          return // cd option such as -L, PowerShell -Path or cmd /d
        }
        expectCdTarget = false
        if (!IGNORED_PATHS.has(part.toLowerCase()) && looksLikePath(part)) {
          found.push({ path: part, base, isDir: true })
        }
        base = normPath(part, base, home)
        return
      }
      if (bare && CD_COMMANDS.has(part.toLowerCase())) {
        expectCdTarget = true
        return
      }
      if (!IGNORED_PATHS.has(part.toLowerCase()) && looksLikePath(part)) {
        found.push({ path: part, base, isDir: false })
      }
    })

    if (bare && bare.includes(')')) {
      base = cwd // leaving a subshell: its cd no longer applies
    }
  }

  return found
}

/** The paths a call touches, or null for a tool the guard doesn't check. */
export function callCandidates(
  tool: string,
  input: Record<string, unknown>,
  cwd: string,
  home: string,
  mounts?: Mounts,
): Candidate[] | null {
  if (SHELL_TOOLS.includes(tool)) {
    const command = typeof input.command === 'string' ? input.command : ''
    return shellCandidates(command, cwd, home, tool === 'Bash' ? mounts : undefined)
  }
  if (!FILE_TOOLS.includes(tool)) {
    return null
  }

  const named = PATH_KEYS.filter(key => typeof input[key] === 'string' && input[key] !== '').map(key => ({
    path: input[key] as string,
    base: cwd,
    isDir: key === 'path',
  }))

  // Glob and Grep without a path search the working directory.
  return named.length > 0 ? named : [{ path: cwd, base: cwd, isDir: true }]
}

/** Where the guard lets a call go. All paths are normPath'd. */
export type Scope = { root: string; allowed: string[]; session: string[]; home: string }

/**
 * `outside`: the paths beyond the project and every allowed folder, as the call wrote them, with
 * the folder each would be allowed under; `external`: the allowed ones beyond the project.
 */
export function classify(candidates: Candidate[], scope: Scope) {
  const outside: { path: string; dir: string }[] = []
  const external: string[] = []

  for (const { path, base, isDir } of candidates) {
    const full = normPath(path, base, scope.home)

    if (isInside(full, scope.root)) {
      continue
    }
    if ([...scope.allowed, ...scope.session].some(dir => isInside(full, dir))) {
      external.push(path)
    } else {
      outside.push({ path, dir: isDir ? full : parentDir(full) })
    }
  }

  return { outside, external }
}
