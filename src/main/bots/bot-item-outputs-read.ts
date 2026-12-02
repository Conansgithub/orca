// The host's read of an item's outputs: each named file's existence, real path and modification time,
// its repo's history of it, the commits comments name and the documents each added, and which commit's
// version a comment attachment copies. Read-only, and bounded: history is read for the item's own paths.
import { realpath } from 'node:fs/promises'
import path from 'node:path'
import { mapWithConcurrency } from '../../shared/concurrency/map-with-concurrency'
import { isChatAttachmentStorePath } from '../../shared/native-chat/attachments/native-chat-text-attachment-references'
import {
  collectBotItemOutputs,
  type BotItemOutputCommit,
  type BotItemOutputFacts,
  type BotItemOutputGroup
} from '../../shared/bots/bot-item-outputs'
import { botItemOutputLookups } from '../../shared/bots/bot-item-output-refs'
import {
  botItemOutputFileFacts as fileFacts,
  botItemOutputRelativePath as relativeIn,
  parseBotItemOutputsCommitCheck,
  parseBotItemOutputsLog,
  type RawCommit
} from './bot-item-outputs-host-facts'
import type { BotItem, BotItemEvent } from '../../shared/bots/bot-items'

/** Runs git in `cwd`; rejects on a non-zero exit. */
export type BotItemOutputsGit = (args: string[], cwd: string, stdin?: string) => Promise<string>

// Bounds for an item that names far more than any step does.
const MAX_FILES = 400
const MAX_COMMITS = 200
const MAX_HISTORY = 2_000
const MAX_ADDED = 20
const ADDED_DOC = /\.(md|markdown|html?|pdf|png|jpe?g|gif|webp|svg)$/i
const VENDORED = /\/(third_party|vendor|node_modules)\//

async function repoRoot(git: BotItemOutputsGit, dir: string): Promise<string | null> {
  try {
    const top = (await git(['rev-parse', '--show-toplevel'], dir)).trim()
    return top ? path.resolve(await realpath(top)) : null
  } catch {
    return null
  }
}

/** The folders' repos, each folder read once; a folder outside any repo has none. */
async function rootsOf(
  git: BotItemOutputsGit,
  files: readonly string[]
): Promise<Map<string, string>> {
  const dirs = [...new Set(files.map((file) => path.dirname(file)))]
  const roots = await mapWithConcurrency(dirs, 4, (dir) => repoRoot(git, dir))
  const byFile = new Map<string, string>()
  for (const file of files) {
    const root = roots[dirs.indexOf(path.dirname(file))]
    if (root) {
      byFile.set(file, root)
    }
  }
  return byFile
}

async function quietly<T>(read: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await read()
  } catch {
    return fallback
  }
}

/** The commits comments name that exist in `root`, with the files each added there. */
async function namedCommits(
  git: BotItemOutputsGit,
  root: string,
  words: readonly string[]
): Promise<Map<string, RawCommit>> {
  if (words.length === 0) {
    return new Map()
  }
  const check = await quietly(
    () =>
      git(['cat-file', '--batch-check=%(objectname) %(objecttype)'], root, `${words.join('\n')}\n`),
    ''
  )
  const full = parseBotItemOutputsCommitCheck(words, check)
  if (full.size === 0) {
    return new Map()
  }
  const out = await quietly(
    () =>
      git(
        [
          'log',
          '--no-walk=unsorted',
          '--root',
          '--format=%x1e%H%x00%ct%x00%s',
          '--raw',
          '--no-abbrev',
          '--no-renames',
          '--diff-filter=A',
          ...new Set(full.values())
        ],
        root
      ),
    ''
  )
  const byHash = new Map(parseBotItemOutputsLog(out).map((commit) => [commit.hash, commit]))
  const named = new Map<string, RawCommit>()
  for (const [word, hash] of full) {
    const commit = byHash.get(hash)
    if (commit) {
      named.set(word, commit)
    }
  }
  return named
}

/** Each path's commits in `root`, newest first, with the blob each one left. */
async function histories(
  git: BotItemOutputsGit,
  root: string,
  rels: readonly string[]
): Promise<RawCommit[]> {
  if (rels.length === 0) {
    return []
  }
  const out = await quietly(
    () =>
      git(
        [
          '-c',
          'core.quotePath=false',
          'log',
          `--max-count=${MAX_HISTORY}`,
          '--format=%x1e%H%x00%ct%x00%s',
          '--raw',
          '--no-abbrev',
          '--no-renames',
          '--',
          ...rels
        ],
        root
      ),
    ''
  )
  return parseBotItemOutputsLog(out)
}

async function blobs(
  git: BotItemOutputsGit,
  root: string,
  files: readonly string[]
): Promise<Map<string, string>> {
  if (files.length === 0) {
    return new Map()
  }
  const out = await quietly(() => git(['hash-object', '--', ...files], root), '')
  const hashes = out.split('\n').filter(Boolean)
  return new Map(hashes.length === files.length ? files.map((file, i) => [file, hashes[i]!]) : [])
}

const commitOf = ({ hash, at, subject }: BotItemOutputCommit): BotItemOutputCommit => ({
  hash,
  at,
  subject
})

/** The facts the collector needs, read on this host. */
export async function readBotItemOutputFacts(
  git: BotItemOutputsGit,
  item: BotItem,
  events: readonly BotItemEvent[]
): Promise<BotItemOutputFacts> {
  const lookups = botItemOutputLookups(item, events)
  const named = lookups.files.slice(0, MAX_FILES)
  const facts: BotItemOutputFacts = { files: {}, mentions: {}, commits: {} }
  const read = await mapWithConcurrency(named, 8, fileFacts)
  named.forEach((file, i) => {
    const { real: _real, ...fact } = read[i]!
    facts.files[file] = fact
  })
  const attachments = named.filter(isChatAttachmentStorePath)
  const inRepos = named.filter((file) => !isChatAttachmentStorePath(file))
  const rootByFile = await rootsOf(
    git,
    inRepos.map((file) => facts.files[file]?.realPath ?? file)
  )
  const roots = [...new Set(rootByFile.values())]
  // Per repo: the paths to read history for, from links, reports, mentions and named commits.
  const tracked = new Map<string, Set<string>>(roots.map((root) => [root, new Set<string>()]))
  for (const file of inRepos) {
    const real = facts.files[file]?.realPath ?? file
    const root = rootByFile.get(real)
    const rel = root ? relativeIn(root, real) : null
    if (root && rel) {
      tracked.get(root)!.add(rel)
    }
  }
  // A relative path counts where one of the item's repos has it.
  for (const [eventId, rels] of Object.entries(lookups.mentions)) {
    for (const rel of rels) {
      for (const root of roots) {
        const file = path.join(root, rel)
        const { real: _real, ...fact } = await fileFacts(file)
        if (fact.exists) {
          facts.mentions[eventId] = [...(facts.mentions[eventId] ?? []), file]
          facts.files[file] = fact
          tracked.get(root)!.add(rel)
          break
        }
      }
    }
  }
  const words = lookups.commits.slice(0, MAX_COMMITS)
  for (const root of roots) {
    for (const [word, commit] of await namedCommits(git, root, words)) {
      if (facts.commits[word]) {
        continue
      }
      // Documents and pictures only: a step's code and check output are not what it hands over.
      const docs = commit.changes
        .map((change) => change.path)
        .filter((rel) => ADDED_DOC.test(rel) && !VENDORED.test(`/${rel}`))
        .slice(0, MAX_ADDED)
      facts.commits[word] = { ...commitOf(commit), added: docs.map((rel) => path.join(root, rel)) }
      for (const rel of docs) {
        tracked.get(root)!.add(rel)
      }
    }
  }
  // Histories, then which version each attachment and working copy is.
  const versions = new Map<string, { path: string; commit: BotItemOutputCommit }>()
  for (const root of roots) {
    const rels = [...tracked.get(root)!].slice(0, MAX_FILES)
    const commits = await histories(git, root, rels)
    const byPath = new Map<string, BotItemOutputCommit[]>()
    const newestBlob = new Map<string, string>()
    for (const commit of commits) {
      for (const change of commit.changes) {
        const file = path.join(root, change.path)
        byPath.set(file, [...(byPath.get(file) ?? []), commitOf(commit)])
        if (!newestBlob.has(file)) {
          newestBlob.set(file, change.blob)
        }
        // The oldest commit that left this content: later ones that left it again are reverts.
        versions.set(change.blob, { path: file, commit: commitOf(commit) })
      }
    }
    for (const file of byPath.keys()) {
      if (!facts.files[file]) {
        const { real: _real, ...fact } = await fileFacts(file)
        facts.files[file] = fact
      }
    }
    const present = [...byPath.keys()].filter((file) => facts.files[file]!.exists)
    const working = await blobs(git, root, [
      ...present,
      ...attachments.filter((file) => facts.files[file]?.exists)
    ])
    for (const [file, list] of byPath) {
      const fact = facts.files[file]!
      const blob = working.get(file)
      facts.files[file] = {
        exists: fact.exists,
        realPath: fact.realPath,
        mtime: fact.mtime,
        commits: list,
        dirty: fact.exists && blob !== undefined && blob !== newestBlob.get(file)
      }
    }
    for (const attachment of attachments) {
      const blob = working.get(attachment)
      const version = blob ? versions.get(blob) : undefined
      if (version && !facts.files[attachment]?.copyOf) {
        facts.files[attachment] = { ...facts.files[attachment]!, copyOf: version }
      }
    }
  }
  return facts
}

export async function readBotItemOutputs(
  git: BotItemOutputsGit,
  item: BotItem,
  events: readonly BotItemEvent[]
): Promise<BotItemOutputGroup[]> {
  return collectBotItemOutputs(item, events, await readBotItemOutputFacts(git, item, events))
}
