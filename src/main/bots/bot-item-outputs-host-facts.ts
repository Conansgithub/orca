// The outputs read's low-level parts: a file's facts on this host, its path in a repo, and git's output
// (commits with the blob each change left; which words name commits).
import { realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import type {
  BotItemOutputCommit,
  BotItemOutputFileFacts
} from '../../shared/bots/bot-item-outputs'

export type RawCommit = BotItemOutputCommit & {
  changes: { path: string; blob: string; status: string }[]
}

/** `git log --format=%x1e%H%x00%ct%x00%s --raw --no-abbrev`: commits with each change's new blob. */
export function parseBotItemOutputsLog(out: string): RawCommit[] {
  return out
    .split('\x1e')
    .filter((record) => record.trim() !== '')
    .map((record) => {
      const [head = '', ...lines] = record.split('\n')
      const [hash = '', at = '0', subject = ''] = head.split('\0')
      const changes = lines.flatMap((line) => {
        if (!line.startsWith(':')) {
          return []
        }
        const tab = line.indexOf('\t')
        const meta = line.slice(1, tab).split(' ')
        return [{ path: line.slice(tab + 1), blob: meta[3] ?? '', status: meta[4] ?? '' }]
      })
      return { hash, at: Number(at) * 1000, subject, changes }
    })
    .filter((commit) => /^[0-9a-f]{40,64}$/.test(commit.hash))
}

/** `cat-file --batch-check`, one line per word asked: the full hash of each that names a commit. */
export function parseBotItemOutputsCommitCheck(
  words: readonly string[],
  out: string
): Map<string, string> {
  const lines = out.split('\n')
  const found = new Map<string, string>()
  words.forEach((word, index) => {
    const [hash, type] = (lines[index] ?? '').split(' ')
    if (type === 'commit' && hash) {
      found.set(word, hash)
    }
  })
  return found
}

/** A named file as this host has it; a folder or a missing path is not there. */
export async function botItemOutputFileFacts(
  file: string
): Promise<BotItemOutputFileFacts & { real?: string }> {
  try {
    const info = await stat(file)
    if (!info.isFile()) {
      return { exists: false }
    }
    const real = await realpath(file)
    return { exists: true, realPath: real, mtime: Math.round(info.mtimeMs), real }
  } catch {
    return { exists: false }
  }
}

/** Git's paths use `/`; ours are the platform's. */
export function botItemOutputRelativePath(root: string, file: string): string | null {
  const rel = path.relative(root, file)
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel)
    ? rel.split(path.sep).join('/')
    : null
}
