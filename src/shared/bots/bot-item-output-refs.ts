// Where an item names its outputs: link refs, comment attachments and images, relative paths and commit
// hashes in comment text, and absolute paths and PRs in workers' reports. The host reads the files and
// commits these name; the collector merges what they turn out to be.
import { botItemCommentFiles } from './bot-item-comment-files'
import { botItemFileName, botItemGitHubRefOfUrl } from './bot-item-link-names'
import { parseBotItemEventId, type BotItem, type BotItemEvent } from './bot-items'

/** A comment's first sentence: past list marks, bold and attachment lines, cut at its first stop. */
export function botItemFirstSentence(text: string, max = 80): string {
  const lines = text
    .split('\n')
    .map((l) =>
      l
        .replace(/^\s*(?:[>#]+\s*|[-*+]\s+|\d+[.)、]\s+)*/, '')
        .replace(/\*\*|`/g, '')
        .trim()
    )
    .filter((l) => l !== '' && !l.startsWith('@'))
  // A lone label line ("进度：", "Update:") joins the line under it.
  const label = lines[0] && /^.{0,12}[：:]$/.test(lines[0]) ? lines[0] : ''
  const line = `${label}${lines[label ? 1 : 0] ?? ''}`
  const sentence = (line.match(/^.*?(?:[。！？!?]|[.;](?=\s|$)|$)/)?.[0] ?? line).replace(
    /[。.;]$/,
    ''
  )
  return sentence.length > max ? `${sentence.slice(0, max - 1)}…` : sentence
}

/** Absolute file paths in a worker's report (with an extension; folders don't count). */
export function botItemReportPaths(body: string): string[] {
  const found: string[] = []
  for (const m of body.matchAll(/(?:^|[\s`"'(（：:])(\/[^\s`"'<>()（），。；、]+)/g)) {
    const path = m[1]!.replace(/[.,;:]+$/, '')
    if (/\.[A-Za-z0-9]{1,10}$/.test(botItemFileName(path)) && !found.includes(path)) {
      found.push(path)
    }
  }
  return found
}

/** `owner/repo#n` for a PR ref or a GitHub PR URL; null for anything else. */
export function botItemOutputPrRef(ref: string): string | null {
  const url = botItemGitHubRefOfUrl(ref)
  if (url?.type === 'pr') {
    return `${url.repo}#${url.number}`
  }
  return /^[\w.-]+\/[\w.-]+#\d+$/.test(ref) ? ref : null
}

/** A link (`file:…`, `pr:…`, `url:…`) as an output ref; null for workers and automations. */
export function botItemOutputRefOfLink(link: string): string | null {
  const colon = link.indexOf(':')
  const kind = link.slice(0, colon)
  const value = link.slice(colon + 1)
  if (kind === 'file') {
    return `file:${value}`
  }
  if (kind === 'pr') {
    return `pr:${value}`
  }
  if (kind === 'url') {
    const pr = botItemOutputPrRef(value)
    return pr ? `pr:${pr}` : `url:${value}`
  }
  return null
}

/** A comment's attached files and images, by their paths on the bot's host. */
export function botItemCommentAttachments(event: BotItemEvent): string[] {
  if (event.kind !== 'commented' || typeof event.data.text !== 'string') {
    return []
  }
  const images = Array.isArray(event.data.images) ? event.data.images : []
  return [
    ...botItemCommentFiles(event.data.text).files,
    ...images.flatMap((image: unknown) =>
      image && typeof image === 'object' && 'path' in image && typeof image.path === 'string'
        ? [image.path]
        : []
    )
  ]
}

/** A comment's words without its attachment paths, whose folders and ids are no mentions or commits. */
export function botItemCommentWords(text: string): string {
  return botItemCommentFiles(text).words
}

const MENTION =
  /(?<![@"'/\\\w.])((?:[\w.-]+\/)+[\w.-]+\.(?:md|html?|png|jpe?g|gif|webp|svg|log|txt|pdf|csv))(?![\w/])/g

/** Relative document paths a comment's text names (`docs/tasks/x-REPORT.md`). */
export function botItemMentionedPaths(text: string): string[] {
  return [...new Set([...text.matchAll(MENTION)].map((m) => m[1]!))]
}

/** Words that may be commit hashes: 7 to 40 hex characters with a letter and a digit. */
export function botItemCommitWords(text: string): string[] {
  return [
    ...new Set(
      (text.match(/\b[0-9a-f]{7,40}\b/g) ?? []).filter(
        (word) => /[a-f]/.test(word) && /\d/.test(word)
      )
    )
  ]
}

export type BotItemOutputLookups = {
  /** Absolute paths the item names: linked files, attachments, report paths. */
  files: string[]
  /** Relative paths each comment names, by event id. */
  mentions: Record<string, string[]>
  /** Commit hashes as comments write them. */
  commits: string[]
  /** When each comment attachment was first attached: its copy is searched for in commits near then. */
  attachedAt: Record<string, number>
}

/** What the host must read for an item's outputs. */
export function botItemOutputLookups(
  item: BotItem,
  events: readonly BotItemEvent[]
): BotItemOutputLookups {
  const files = new Set<string>()
  const mentions: Record<string, string[]> = {}
  const commits = new Set<string>()
  const attachedAt: Record<string, number> = {}
  for (const event of events) {
    if (event.kind === 'made' || event.kind === 'linked') {
      const links = Array.isArray(event.data.links) ? event.data.links : []
      for (const link of links) {
        if (typeof link === 'string' && link.startsWith('file:')) {
          files.add(link.slice(5))
        }
      }
    }
    for (const path of botItemCommentAttachments(event)) {
      files.add(path)
      attachedAt[path] = Math.min(attachedAt[path] ?? event.at, event.at)
    }
    if (event.kind === 'commented' && typeof event.data.text === 'string') {
      const words = botItemCommentWords(event.data.text)
      const named = botItemMentionedPaths(words)
      if (named.length > 0) {
        mentions[event.id] = named
      }
      for (const word of botItemCommitWords(words)) {
        commits.add(word)
      }
    }
  }
  for (const link of item.links) {
    if (link.kind === 'file') {
      files.add(link.ref)
    } else if (link.kind === 'dispatch') {
      for (const path of botItemReportPaths(link.report?.body ?? '')) {
        files.add(path)
      }
    }
  }
  return { files: [...files], mentions, commits: [...commits], attachedAt }
}

/** Every event of an item in order, read a page at a time from `after` (0: the start). */
export async function readAllBotItemEvents(
  page: (afterId: number) => Promise<BotItemEvent[]>
): Promise<BotItemEvent[]> {
  const all: BotItemEvent[] = []
  let after = 0
  for (;;) {
    const events = await page(after)
    all.push(...events)
    const last = events.at(-1)
    const next = last ? parseBotItemEventId(last.id) : null
    if (next === null || next <= after) {
      return all
    }
    after = next
  }
}
