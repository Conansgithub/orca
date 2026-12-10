// Fork (Conansgithub/orca): pure rules for the loopback file server — which URL means which file, what may be
// served, and which bytes a Range header asks for.

const CONTENT_TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  htm: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  woff: 'font/woff',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  otf: 'font/otf',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  flac: 'audio/flac'
}

/**
 * Pages, styles, scripts, images, fonts and media only: a page's script can request any URL on its own
 * origin, so source files, keys and configs must not be readable through it.
 */
export function fileServerContentType(path: string): string | null {
  const dot = path.lastIndexOf('.')
  const slash = path.lastIndexOf('/')
  return dot > slash ? (CONTENT_TYPES[path.slice(dot + 1).toLowerCase()] ?? null) : null
}

export function isHtmlPath(path: string): boolean {
  return /\.html?$/i.test(path)
}

/** Each opened file gets its own origin: http://<token>.localhost:<port>/... */
export function tokenFromHost(host: string | undefined): string | null {
  const match = /^([0-9a-f]{32})\.localhost(?::\d+)?$/i.exec(host ?? '')
  return match ? match[1].toLowerCase() : null
}

export function tokenFromHeader(value: string | undefined): string | null {
  const match = /^[0-9a-f]{32}$/i.exec(value ?? '')
  return match ? match[0].toLowerCase() : null
}

export type ResolvedTarget =
  | { kind: 'workspace'; relativePath: string }
  | { kind: 'absolute'; path: string }

/**
 * Map a request target to a file. Relative references arrive as workspace paths; absolute ones
 * (`/Users/me/repo/x.css`) are made relative when they sit under the workspace root.
 */
export function resolveFileTarget(target: string, rootPath: string | null): ResolvedTarget | null {
  const pathPart = target.split(/[?#]/, 1)[0]
  let decoded: string
  try {
    decoded = decodeURIComponent(pathPart)
  } catch {
    return null
  }
  const segments = decoded.split('/')
  if (
    !decoded.startsWith('/') ||
    decoded.includes('\0') ||
    decoded.includes('\\') ||
    segments.some((segment) => segment === '..' || segment === '.')
  ) {
    return null
  }
  const root = rootPath?.replace(/\/+$/, '')
  if (root && decoded.startsWith(`${root}/`)) {
    return { kind: 'workspace', relativePath: decoded.slice(root.length + 1) }
  }
  if (root && looksAbsoluteOnHost(decoded)) {
    return { kind: 'absolute', path: decoded }
  }
  const relativePath = decoded.slice(1)
  return relativePath === '' ? null : { kind: 'workspace', relativePath }
}

// A first segment the workspace itself would not have: the page pointed outside it.
function looksAbsoluteOnHost(path: string): boolean {
  return /^\/(Users|home|private|var|opt|tmp|Volumes)\//.test(path)
}

export function encodeWorkspacePath(relativePath: string): string {
  return relativePath.split('/').map(encodeURIComponent).join('/')
}

/** Splits a host attachment store path (POSIX or Windows) into its directory and file name. */
export function splitAttachmentPath(path: string): { dir: string; name: string } | null {
  const slash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  if (slash <= 0 || slash === path.length - 1) {
    return null
  }
  const name = path.slice(slash + 1)
  if (!name || name === '.' || name === '..' || name.includes('\0')) {
    return null
  }
  return { dir: path.slice(0, slash), name }
}

/** Joins a single-segment relative resource name beside an attachment in the same upload directory. */
export function joinAttachmentSibling(dir: string, relativePath: string): string | null {
  if (
    !dir ||
    !relativePath ||
    relativePath === '.' ||
    relativePath === '..' ||
    relativePath.includes('/') ||
    relativePath.includes('\\') ||
    relativePath.includes('\0')
  ) {
    return null
  }
  const sep = dir.includes('\\') && !dir.includes('/') ? '\\' : '/'
  return `${dir}${sep}${relativePath}`
}

export type ByteRange = { start: number; end: number }

/** One `bytes=` range, clamped to the file; null means serve it whole; 'unsatisfiable' is a 416. */
export function parseByteRange(
  header: string | undefined,
  size: number
): ByteRange | null | 'unsatisfiable' {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? '')
  if (!match || (match[1] === '' && match[2] === '')) {
    return null
  }
  if (match[1] === '') {
    const suffix = Number(match[2])
    return suffix === 0 || size === 0
      ? 'unsatisfiable'
      : { start: Math.max(0, size - suffix), end: size - 1 }
  }
  const start = Number(match[1])
  const end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1)
  return start >= size || end < start ? 'unsatisfiable' : { start, end }
}
