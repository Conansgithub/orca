// Fork (Conansgithub/orca): styles, scripts, fonts and images that a workspace HTML page loads from an
// allowlisted folder outside its workspace, so the phone's HTML viewer renders it as the desktop does.
// html-plan pages, for one, link the plugin runtime under ~/.claude/plugins by absolute path.
import { open, realpath, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { extname, join, sep } from 'node:path'

export const PAGE_ASSET_MAX_BYTES = 16 * 1024 * 1024

const PAGE_ASSET_EXTENSIONS = new Set([
  '.css',
  '.js',
  '.mjs',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.avif',
  '.svg',
  '.ico'
])

export function defaultPageAssetRoots(): string[] {
  return [join(homedir(), '.claude', 'plugins')]
}

export type PageAssetChunk = {
  contentBase64: string
  bytesRead: number
  eof: boolean
  size: number
}

export async function readPageAssetChunk(
  path: string,
  offset: number,
  length: number,
  roots: readonly string[] = defaultPageAssetRoots()
): Promise<PageAssetChunk> {
  // Resolve links first: an allowlisted name must not point at a key or a source file elsewhere.
  const real = await realpath(path).catch(() => {
    throw new Error('page_asset_not_found')
  })
  if (!PAGE_ASSET_EXTENSIONS.has(extname(real).toLowerCase())) {
    throw new Error('page_asset_type_refused')
  }
  const realRoots = await Promise.all(roots.map((root) => realpath(root).catch(() => null)))
  if (!realRoots.some((root) => root !== null && real.startsWith(root + sep))) {
    throw new Error('page_asset_outside_allowlist')
  }
  const info = await stat(real)
  if (!info.isFile() || info.size > PAGE_ASSET_MAX_BYTES) {
    throw new Error('page_asset_not_servable')
  }
  const handle = await open(real, 'r')
  try {
    const buffer = Buffer.alloc(Math.max(0, Math.min(length, info.size - offset)))
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, offset)
    return {
      contentBase64: buffer.subarray(0, bytesRead).toString('base64'),
      bytesRead,
      eof: offset + bytesRead >= info.size,
      size: info.size
    }
  } finally {
    await handle.close()
  }
}
