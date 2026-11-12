// Fork (Conansgithub/orca): big diffs reveal in chunks, and the side-by-side view pairs the unified rows.
import { useMemo, useState } from 'react'
import type { DiffComment } from '../../../../../src/shared/file-review/diff-comment-types'
import type { MobileDiffReviewThread } from '../diff-actions/mobile-diff-review-github'
import { useDiffReviewSplit } from '../diff-state/diff-review-split'
import {
  buildMobileDiffReviewRows,
  pairMobileDiffReviewRows,
  type MobileDiffReviewRow,
  type MobileDiffReviewSplitRow
} from '../diff-state/mobile-diff-review-rows'
import type { ReviewDiffLine } from '../diff-state/mobile-diff-review-screen-model'

export type ShownRow =
  | MobileDiffReviewRow<ReviewDiffLine>
  | MobileDiffReviewSplitRow<ReviewDiffLine>

// A big diff reveals this many lines at a time.
export const DIFF_CHUNK_LINES = 2_000

export function useMobileDiffReviewShownRows(args: {
  lines: ReviewDiffLine[]
  openedLines: ReadonlySet<number>
  commentsByLine: ReadonlyMap<number, DiffComment[]>
  threadsByLine: ReadonlyMap<number, readonly MobileDiffReviewThread[]>
}) {
  const { lines, openedLines, commentsByLine, threadsByLine } = args
  const [reveal, setReveal] = useState({ lines, count: DIFF_CHUNK_LINES })
  const shownCount = reveal.lines === lines ? reveal.count : DIFF_CHUNK_LINES
  const split = useDiffReviewSplit()
  const rows = useMemo((): ShownRow[] => {
    const unified = buildMobileDiffReviewRows(
      lines.length > shownCount ? lines.slice(0, shownCount) : lines,
      openedLines,
      new Set(commentsByLine.keys()),
      threadsByLine
    )
    return split ? pairMobileDiffReviewRows(unified) : unified
  }, [commentsByLine, lines, openedLines, shownCount, split, threadsByLine])
  return {
    rows,
    split,
    shownCount,
    hiddenLineCount: Math.max(0, lines.length - shownCount),
    revealMore: () => setReveal({ lines, count: shownCount + DIFF_CHUNK_LINES }),
    revealThrough: (lineIndex: number) => setReveal({ lines, count: lineIndex + DIFF_CHUNK_LINES })
  }
}
