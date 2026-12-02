// An item's outputs: the files, PRs and links its work produced, gathered from its links, comment
// attachments, the paths comments name and workers' reports, merged by real path, and put under the
// step that produced each. Pure: the host reads the files and git facts it is given.
import { botItemFileName } from './bot-item-link-names'
import {
  BOT_ITEM_OUTPUT_KINDS,
  botItemOutputKind,
  type BotItemOutputKind
} from './bot-item-output-kind'
import {
  botItemCommentAttachments,
  botItemCommentWords,
  botItemCommitWords,
  botItemFirstSentence,
  botItemOutputPrRef,
  botItemOutputRefOfLink,
  botItemReportPaths
} from './bot-item-output-refs'
import type { BotItem, BotItemEvent, BotItemLinkView } from './bot-items'

export type BotItemOutputCommit = { hash: string; at: number; subject: string }

export type BotItemOutputFileFacts = {
  exists: boolean
  realPath?: string
  mtime?: number
  /** The file's commits in its repo, newest first. */
  commits?: BotItemOutputCommit[]
  dirty?: boolean
  /** A comment attachment whose content a repo holds: that file, and the commit that version came from. */
  copyOf?: { path: string; commit: BotItemOutputCommit }
}

export type BotItemOutputFacts = {
  files: Record<string, BotItemOutputFileFacts>
  /** Relative paths a comment names, resolved in the item's repos: event id → absolute paths. */
  mentions: Record<string, string[]>
  /** Commits comments name, keyed as written, with the documents each added. */
  commits: Record<string, BotItemOutputCommit & { added: string[] }>
}

export type BotItemOutputSource = 'link' | 'comment' | 'mention' | 'report' | 'commit'

export type BotItemOutputStep =
  | { kind: 'comment'; eventId: string; at: number; text: string }
  | { kind: 'worker'; ref: string; at: number | null; text: string }
  | { kind: 'linked'; eventId: string; at: number }
  /** Only linked: the commit that first added it, or for a file outside any repo, its last change. */
  | { kind: 'commit'; hash: string; at: number; text: string }
  | { kind: 'modified'; at: number }
  | { kind: 'unknown' }

export type BotItemOutput = {
  key: string
  kind: BotItemOutputKind
  title: string
  path: string | null
  url: string | null
  /** When it was made: its first commit, or when it first showed on the item. */
  at: number | null
  /** Its newest change: last commit or modification time. */
  updatedAt: number | null
  commits: BotItemOutputCommit[]
  dirty: boolean
  /** Comment attachments that are copies of it, and the version each one is. */
  copies: { path: string; at: number; commit: BotItemOutputCommit | null }[]
  sources: BotItemOutputSource[]
  step: BotItemOutputStep
  missing: boolean
  pr: { state: 'open' | 'draft' | 'merged' | 'closed' | null; checks: string | null } | null
  /** Only a commit a step names added it: shown folded under that step. */
  extra: boolean
}

export type BotItemOutputGroup = { step: BotItemOutputStep; outputs: BotItemOutput[] }

type Sighting = {
  ref: string
  source: BotItemOutputSource
  at: number | null
  step: BotItemOutputStep
}

/** Every place the item names an output, oldest first, with the step each sighting belongs to. */
function sightings(
  item: BotItem,
  events: readonly BotItemEvent[],
  facts: BotItemOutputFacts
): { seen: Sighting[]; commitSteps: Map<string, BotItemOutputStep> } {
  const seen: Sighting[] = []
  const commitSteps = new Map<string, BotItemOutputStep>()
  for (const event of events) {
    if (event.kind === 'made' || event.kind === 'linked') {
      const step: BotItemOutputStep = { kind: 'linked', eventId: event.id, at: event.at }
      const links = Array.isArray(event.data.links) ? event.data.links : []
      for (const link of links) {
        const ref = typeof link === 'string' ? botItemOutputRefOfLink(link) : null
        if (ref) {
          seen.push({ ref, source: 'link', at: event.at, step })
        }
      }
      continue
    }
    if (event.kind !== 'commented' || typeof event.data.text !== 'string') {
      continue
    }
    const text = event.data.text
    const step: BotItemOutputStep = {
      kind: 'comment',
      eventId: event.id,
      at: event.at,
      text: botItemFirstSentence(text)
    }
    for (const path of botItemCommentAttachments(event)) {
      seen.push({ ref: `file:${path}`, source: 'comment', at: event.at, step })
    }
    for (const path of facts.mentions[event.id] ?? []) {
      seen.push({ ref: `file:${path}`, source: 'mention', at: event.at, step })
    }
    for (const written of botItemCommitWords(botItemCommentWords(text))) {
      const commit = facts.commits[written]
      if (commit && !commitSteps.has(commit.hash)) {
        commitSteps.set(commit.hash, step)
        for (const path of commit.added) {
          seen.push({ ref: `file:${path}`, source: 'commit', at: commit.at, step })
        }
      }
    }
  }
  for (const link of item.links) {
    if (link.kind === 'dispatch') {
      const at = link.settledAt ?? link.startedAt
      const step: BotItemOutputStep = {
        kind: 'worker',
        ref: link.ref,
        at,
        text: link.report?.subject ?? link.title ?? link.ref
      }
      for (const path of botItemReportPaths(link.report?.body ?? '')) {
        seen.push({ ref: `file:${path}`, source: 'report', at, step })
      }
      for (const m of (link.report?.body ?? '').matchAll(
        /https:\/\/github\.com\/\S+?\/pull\/\d+/g
      )) {
        seen.push({ ref: `pr:${botItemOutputPrRef(m[0])}`, source: 'report', at, step })
      }
      if (link.pr?.shown) {
        seen.push({ ref: `pr:${link.pr.ref}`, source: 'report', at, step })
      }
    } else if (link.kind !== 'automation') {
      const ref = botItemOutputRefOfLink(`${link.kind}:${link.ref}`)
      if (ref && !seen.some((s) => s.ref === ref && s.source === 'link')) {
        seen.push({ ref, source: 'link', at: null, step: { kind: 'unknown' } })
      }
    }
  }
  return { seen, commitSteps }
}

function fileKey(path: string, facts: BotItemOutputFacts): string {
  const fact = facts.files[path]
  return `file:${fact?.copyOf?.path ?? fact?.realPath ?? path}`
}

const STEP_RANK: Record<BotItemOutputSource, number> = {
  comment: 0,
  mention: 1,
  commit: 2,
  report: 3,
  link: 4
}

function prOf(ref: string, links: readonly BotItemLinkView[]): BotItemOutput['pr'] {
  for (const link of links) {
    const pr = link.kind === 'pr' || link.kind === 'dispatch' ? link.pr : null
    if (pr?.shown && pr.ref.toLowerCase() === ref.toLowerCase()) {
      return { state: pr.state, checks: pr.checks }
    }
  }
  return { state: null, checks: null }
}

function prTitle(ref: string, links: readonly BotItemLinkView[]): string {
  for (const link of links) {
    const pr = link.kind === 'pr' || link.kind === 'dispatch' ? link.pr : null
    if (pr?.shown && pr.ref.toLowerCase() === ref.toLowerCase() && pr.title) {
      return pr.title
    }
  }
  return ref
}

/** A file only linked dates from its first commit, or its modification time, when that came first. */
function ownStep(
  best: Sighting,
  first: BotItemOutputCommit | undefined,
  mtime: number | undefined
): BotItemOutputStep {
  if (best.source !== 'link') {
    return best.step
  }
  const linkedAt = best.at ?? Infinity
  if (first && first.at < linkedAt) {
    return { kind: 'commit', hash: first.hash, at: first.at, text: first.subject }
  }
  return mtime !== undefined && mtime < linkedAt ? { kind: 'modified', at: mtime } : best.step
}

function stepAt(step: BotItemOutputStep): number | null {
  return step.kind === 'unknown' ? null : step.at
}

/** A step's stable id, for grouping and list keys. */
export function botItemOutputStepKey(step: BotItemOutputStep): string {
  switch (step.kind) {
    case 'worker':
      return `worker:${step.ref}`
    case 'commit':
      return `commit:${step.hash}`
    case 'modified':
      return `modified:${step.at}`
    case 'unknown':
      return 'unknown'
    case 'comment':
    case 'linked':
      return step.eventId
  }
}

export function collectBotItemOutputs(
  item: BotItem,
  events: readonly BotItemEvent[],
  facts: BotItemOutputFacts
): BotItemOutputGroup[] {
  // `commitSteps`: the comment that first names each commit, the step of a file it first committed.
  const { seen: all, commitSteps } = sightings(item, events, facts)
  const byKey = new Map<string, Sighting[]>()
  for (const s of all) {
    const key = s.ref.startsWith('file:') ? fileKey(s.ref.slice(5), facts) : s.ref.toLowerCase()
    byKey.set(key, [...(byKey.get(key) ?? []), s])
  }
  const outputs = [...byKey.entries()].map(([key, group]): BotItemOutput => {
    const isFile = key.startsWith('file:')
    const path = isFile ? key.slice(5) : null
    const fact = path ? facts.files[path] : undefined
    const commits = fact?.commits ?? []
    const copies = group.flatMap((s) => {
      const copy = s.ref.startsWith('file:') ? facts.files[s.ref.slice(5)]?.copyOf : undefined
      return copy && s.at !== null ? [{ path: s.ref.slice(5), at: s.at, commit: copy.commit }] : []
    })
    const ranked = [...group].sort(
      (a, b) => STEP_RANK[a.source] - STEP_RANK[b.source] || (a.at ?? Infinity) - (b.at ?? Infinity)
    )
    const first = commits.at(-1)
    const byCommit = first ? commitSteps.get(first.hash) : undefined
    const best = ranked[0]!
    // An attachment or a naming comment says best when it was shown; else the comment naming its first commit.
    // Outside any repo, the file's modification time is the best date there is.
    const mtime = commits.length === 0 || fact?.dirty ? fact?.mtime : undefined
    const step =
      best.source === 'comment' || best.source === 'mention'
        ? best.step
        : (byCommit ?? ownStep(best, first, mtime))
    const seenAt = group.flatMap((s) => (s.at === null ? [] : [s.at]))
    const madeAt = [...seenAt, ...(first ? [first.at] : []), ...(mtime && !first ? [mtime] : [])]
    const updates = [...(commits[0] ? [commits[0].at] : []), ...(mtime ? [mtime] : [])]
    const ref = key.slice(key.indexOf(':') + 1)
    return {
      key,
      kind: isFile ? botItemOutputKind(path!) : key.startsWith('pr:') ? 'pr' : 'link',
      title: isFile
        ? botItemFileName(path!)
        : key.startsWith('pr:')
          ? prTitle(ref, item.links)
          : ref,
      path,
      url: isFile
        ? null
        : key.startsWith('pr:')
          ? `https://github.com/${ref.replace('#', '/pull/')}`
          : group[0]!.ref.slice(4),
      at: madeAt.length > 0 ? Math.min(...madeAt) : null,
      updatedAt: updates.length > 0 ? Math.max(...updates) : null,
      commits,
      dirty: fact?.dirty ?? false,
      copies,
      sources: [...new Set(group.map((s) => s.source))],
      step,
      missing: isFile && !(fact?.exists ?? false),
      pr: key.startsWith('pr:') ? prOf(ref, item.links) : null,
      // A commit's screenshot is shown as a deliverable; its other documents fold under the step.
      extra:
        group.every((s) => s.source === 'commit') &&
        (!isFile || botItemOutputKind(path!) !== 'screenshot')
    }
  })
  const groups = new Map<string, BotItemOutputGroup>()
  for (const output of outputs) {
    const id = botItemOutputStepKey(output.step)
    const group = groups.get(id) ?? { step: output.step, outputs: [] }
    group.outputs.push(output)
    groups.set(id, group)
  }
  for (const group of groups.values()) {
    group.outputs.sort(
      (a, b) =>
        Number(a.extra) - Number(b.extra) ||
        BOT_ITEM_OUTPUT_KINDS.indexOf(a.kind) - BOT_ITEM_OUTPUT_KINDS.indexOf(b.kind) ||
        a.title.localeCompare(b.title)
    )
  }
  return [...groups.values()].sort(
    (a, b) => (stepAt(b.step) ?? -Infinity) - (stepAt(a.step) ?? -Infinity)
  )
}
