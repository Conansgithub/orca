// Fork (Conansgithub/orca): within a changed line, shade the words that changed, as desktop's diff does.
import { diffWordsWithSpace } from 'diff'
import type { MobileSyntaxSegment } from './mobile-file-syntax'

export type MobileDiffWordSide = 'add' | 'delete'
type Range = readonly [start: number, end: number]

const MAX_PAIRED_LINE_CHARS = 1_000
const MAX_PAIRS = 2_000
// Past this share on both sides the line was rewritten; shading nearly all of it tells the reader nothing.
const MAX_CHANGED_SHARE = 0.6

function sideOf(line: { kind?: string }): MobileDiffWordSide | null {
  switch (line.kind) {
    case 'add':
    case 'added':
      return 'add'
    case 'delete':
    case 'removed':
    case 'del':
      return 'delete'
    case undefined:
    default:
      return null
  }
}

/** Pairs each run of removed lines with the added run right after it, line by line, and marks the words that differ. */
export function markMobileDiffWordChanges<
  TLine extends { text: string; kind?: string; segments: MobileSyntaxSegment[] }
>(lines: TLine[]): TLine[] {
  let marked: TLine[] | null = null
  let pairs = 0
  let index = 0
  while (index < lines.length && pairs < MAX_PAIRS) {
    if (sideOf(lines[index]) !== 'delete') {
      index += 1
      continue
    }
    const removedStart = index
    while (index < lines.length && sideOf(lines[index]) === 'delete') {
      index += 1
    }
    const addedStart = index
    while (index < lines.length && sideOf(lines[index]) === 'add') {
      index += 1
    }
    const count = Math.min(addedStart - removedStart, index - addedStart)
    for (let offset = 0; offset < count && pairs < MAX_PAIRS; offset += 1, pairs += 1) {
      const removed = lines[removedStart + offset]
      const added = lines[addedStart + offset]
      const ranges = wordChangeRanges(removed.text, added.text)
      if (!ranges) {
        continue
      }
      marked ??= lines.slice()
      marked[removedStart + offset] = {
        ...removed,
        segments: splitSegmentsAtChanges(removed.segments, ranges.removed, 'delete')
      }
      marked[addedStart + offset] = {
        ...added,
        segments: splitSegmentsAtChanges(added.segments, ranges.added, 'add')
      }
    }
  }
  return marked ?? lines
}

function wordChangeRanges(
  oldText: string,
  newText: string
): { removed: Range[]; added: Range[] } | null {
  if (
    oldText === newText ||
    oldText.length > MAX_PAIRED_LINE_CHARS ||
    newText.length > MAX_PAIRED_LINE_CHARS
  ) {
    return null
  }
  const removed: Range[] = []
  const added: Range[] = []
  let oldAt = 0
  let newAt = 0
  for (const part of diffWordsWithSpace(oldText, newText)) {
    const length = part.value.length
    if (part.removed) {
      removed.push([oldAt, oldAt + length])
      oldAt += length
    } else if (part.added) {
      added.push([newAt, newAt + length])
      newAt += length
    } else {
      oldAt += length
      newAt += length
    }
  }
  const share = (ranges: Range[], total: number) =>
    ranges.reduce((sum, [start, end]) => sum + end - start, 0) / Math.max(1, total)
  if (
    share(removed, oldText.length) > MAX_CHANGED_SHARE &&
    share(added, newText.length) > MAX_CHANGED_SHARE
  ) {
    return null
  }
  return { removed, added }
}

/** Splits segments at the range edges and flags the parts inside a range as changed on `side`. */
export function splitSegmentsAtChanges(
  segments: MobileSyntaxSegment[],
  ranges: readonly Range[],
  side: MobileDiffWordSide
): MobileSyntaxSegment[] {
  if (ranges.length === 0) {
    return segments
  }
  const out: MobileSyntaxSegment[] = []
  let at = 0
  let rangeIndex = 0
  for (const segment of segments) {
    let start = 0
    while (start < segment.text.length) {
      const position = at + start
      while (rangeIndex < ranges.length && ranges[rangeIndex][1] <= position) {
        rangeIndex += 1
      }
      const range = ranges[rangeIndex]
      const inside = range !== undefined && range[0] <= position
      const boundary = range === undefined ? Infinity : inside ? range[1] : range[0]
      const end = Math.min(segment.text.length, boundary - at)
      out.push({
        text: segment.text.slice(start, end),
        kind: segment.kind,
        ...(inside ? { changed: side } : {})
      })
      start = end
    }
    at += segment.text.length
  }
  return out
}

/** The changed ranges a line's segments carry, so a later highlight can keep them. */
export function changedRangesOf(
  segments: readonly MobileSyntaxSegment[]
): { side: MobileDiffWordSide; ranges: Range[] } | null {
  let side: MobileDiffWordSide | null = null
  const ranges: [number, number][] = []
  let at = 0
  for (const segment of segments) {
    const end = at + segment.text.length
    if (segment.changed === 'add' || segment.changed === 'delete') {
      side = segment.changed
      const last = ranges.at(-1)
      if (last && last[1] === at) {
        last[1] = end
      } else {
        ranges.push([at, end])
      }
    }
    at = end
  }
  return side ? { side, ranges } : null
}
