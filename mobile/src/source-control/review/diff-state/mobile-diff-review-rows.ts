import type { MobileDiffLine } from './mobile-diff-lines'
import type { MobileDiffReviewThread } from '../diff-actions/mobile-diff-review-github'
import { safeMobileLinePrefix } from '../../../files/session-documents/mobile-code-line-display'

// Monaco's hideUnchangedRegions defaults, which desktop's diff uses: 3 lines of context each side, fold 3 or more.
const CONTEXT_LINES = 3
const MINIMUM_FOLDED_LINES = 3

export type MobileDiffReviewRow<Line extends MobileDiffLine = MobileDiffLine> =
  | { kind: 'line'; key: string; line: Line; lineIndex: number }
  | {
      kind: 'fold'
      key: string
      hiddenCount: number
      startIndex: number
      endIndex: number
      /** The line the folded code sits inside, shown on the fold like GitHub's hunk header. */
      enclosingLine: string | null
    }
  | { kind: 'thread'; key: string; thread: MobileDiffReviewThread }

/**
 * Unchanged runs fold into one row each. Lines the reader opened stay open even when a later
 * note splits their run, and annotated lines never fold.
 */
export function buildMobileDiffReviewRows<Line extends MobileDiffLine>(
  lines: readonly Line[],
  openedLineIndexes: ReadonlySet<number>,
  annotatedLineNumbers: ReadonlySet<number> = new Set(),
  /** GitHub threads by the new-side line they end on; each renders under that line. */
  threadsByLine: ReadonlyMap<number, readonly MobileDiffReviewThread[]> = new Map()
): MobileDiffReviewRow<Line>[] {
  // A note on an unchanged line anchors it like a change, so the note is never hidden in a fold.
  const foldable = (lineIndex: number) => {
    const line = lines[lineIndex]
    return (
      line?.kind === 'context' &&
      !openedLineIndexes.has(lineIndex) &&
      (line.newLineNumber === undefined ||
        (!annotatedLineNumbers.has(line.newLineNumber) && !threadsByLine.has(line.newLineNumber)))
    )
  }
  const rows: MobileDiffReviewRow<Line>[] = []
  const pushLine = (lineIndex: number) => {
    const line = lines[lineIndex]
    if (!line) {
      return
    }
    rows.push({ kind: 'line', key: `line:${lineIndex}`, line, lineIndex })
    // Threads sit on the new side, so a deleted line never carries one.
    const threads =
      line.kind !== 'delete' && line.newLineNumber !== undefined
        ? threadsByLine.get(line.newLineNumber)
        : undefined
    for (const thread of threads ?? []) {
      rows.push({ kind: 'thread', key: `thread:${thread.threadId}`, thread })
    }
  }
  let index = 0
  while (index < lines.length) {
    if (!foldable(index)) {
      pushLine(index)
      index += 1
      continue
    }
    const runStart = index
    while (index < lines.length && foldable(index)) {
      index += 1
    }
    const runEnd = index
    // A run touching the file's start or end has no change on that side to keep context for.
    const keepBefore = runStart === 0 ? 0 : CONTEXT_LINES
    const keepAfter = runEnd === lines.length ? 0 : CONTEXT_LINES
    const foldStart = runStart + keepBefore
    const foldEnd = runEnd - keepAfter
    const folds = foldEnd - foldStart >= MINIMUM_FOLDED_LINES
    for (let lineIndex = runStart; lineIndex < runEnd; lineIndex += 1) {
      if (folds && lineIndex === foldStart) {
        rows.push({
          kind: 'fold',
          key: `fold:${foldStart}`,
          hiddenCount: foldEnd - foldStart,
          startIndex: foldStart,
          endIndex: foldEnd,
          enclosingLine: null
        })
        lineIndex = foldEnd - 1
        continue
      }
      pushLine(lineIndex)
    }
  }
  populateFoldScopes(lines, rows)
  return rows
}

const TAB_COLUMNS = 4
const MAX_FOLD_CONTEXT_CHARS = 240

function indentColumns(text: string): number {
  let columns = 0
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index)
    if (code === 32) {
      columns += 1
    } else if (code === 9) {
      columns += TAB_COLUMNS
    } else {
      break
    }
  }
  return columns
}

// Track enclosing indentation once instead of scanning backward separately for every fold.
function populateFoldScopes(lines: readonly MobileDiffLine[], rows: MobileDiffReviewRow[]): void {
  const folds = rows.filter((row) => row.kind === 'fold')
  if (folds.length === 0) {
    return
  }
  const scopes: { indent: number; text: string }[] = []
  let foldIndex = 0
  for (let index = 0; index < lines.length && foldIndex < folds.length; index += 1) {
    const line = lines[index]
    if (line.kind === 'delete') {
      continue
    }
    const sample = safeMobileLinePrefix(line.text, MAX_FOLD_CONTEXT_CHARS)
    const text = sample.trim()
    if (text.length === 0) {
      continue
    }
    const indent = indentColumns(sample)
    while ((scopes.at(-1)?.indent ?? -1) >= indent) {
      scopes.pop()
    }
    while (foldIndex < folds.length && folds[foldIndex].endIndex <= index) {
      folds[foldIndex].enclosingLine = scopes.at(-1)?.text ?? null
      foldIndex += 1
    }
    scopes.push({ indent, text })
  }
}

export type MobileDiffReviewSplitRow<Line extends MobileDiffLine = MobileDiffLine> =
  | Exclude<MobileDiffReviewRow<Line>, { kind: 'line' }>
  | { kind: 'pair'; key: string; left: Line | null; right: Line | null }

/**
 * Fork (Conansgithub/orca): side-by-side rows. A context line fills both sides; a run of removed lines
 * sits beside the added run after it. Threads inside a change block move below the block.
 */
export function pairMobileDiffReviewRows<Line extends MobileDiffLine>(
  rows: readonly MobileDiffReviewRow<Line>[]
): MobileDiffReviewSplitRow<Line>[] {
  const out: MobileDiffReviewSplitRow<Line>[] = []
  let index = 0
  const lineAt = (at: number, kind: MobileDiffLine['kind']) => {
    const row = rows[at]
    return row?.kind === 'line' && row.line.kind === kind ? row : null
  }
  while (index < rows.length) {
    const row = rows[index]
    if (row.kind !== 'line') {
      out.push(row)
      index += 1
      continue
    }
    if (row.line.kind === 'context') {
      out.push({ kind: 'pair', key: row.key, left: row.line, right: row.line })
      index += 1
      continue
    }
    const removed: Extract<MobileDiffReviewRow<Line>, { kind: 'line' }>[] = []
    const added: typeof removed = []
    const threads: Extract<MobileDiffReviewRow<Line>, { kind: 'thread' }>[] = []
    for (let next = lineAt(index, 'delete'); next; next = lineAt(index, 'delete')) {
      removed.push(next)
      index += 1
    }
    for (;;) {
      const next = rows[index]
      if (next?.kind === 'thread') {
        threads.push(next)
      } else if (next?.kind === 'line' && next.line.kind === 'add') {
        added.push(next)
      } else {
        break
      }
      index += 1
    }
    for (let pair = 0; pair < Math.max(removed.length, added.length); pair += 1) {
      const left = removed[pair]
      const right = added[pair]
      out.push({
        kind: 'pair',
        key: `pair:${(left ?? right).key}`,
        left: left?.line ?? null,
        right: right?.line ?? null
      })
    }
    out.push(...threads)
  }
  return out
}
