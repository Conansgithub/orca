import { describe, expect, it } from 'vitest'
import type { MobileDiffLine } from './mobile-diff-lines'
import { buildMobileDiffReviewRows, pairMobileDiffReviewRows } from './mobile-diff-review-rows'
import type { MobileDiffReviewThread } from '../diff-actions/mobile-diff-review-github'

describe('pairMobileDiffReviewRows', () => {
  it('puts removed lines beside the added lines after them and moves threads below the block', () => {
    const lines: MobileDiffLine[] = [
      { kind: 'context', text: 'a', oldLineNumber: 1, newLineNumber: 1 },
      { kind: 'delete', text: 'b', oldLineNumber: 2 },
      { kind: 'delete', text: 'c', oldLineNumber: 3 },
      { kind: 'add', text: 'B', newLineNumber: 2 },
      { kind: 'add', text: 'x', newLineNumber: 3 },
      { kind: 'add', text: 'y', newLineNumber: 4 }
    ]
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: pairing only carries the thread through; no field is read.
    const thread = { threadId: 't1' } as MobileDiffReviewThread
    const rows = buildMobileDiffReviewRows(lines, new Set(), new Set(), new Map([[3, [thread]]]))
    const shown = pairMobileDiffReviewRows(rows).map((row) =>
      row.kind === 'pair' ? [row.left?.text ?? null, row.right?.text ?? null] : row.kind
    )
    expect(shown).toEqual([['a', 'a'], ['b', 'B'], ['c', 'x'], [null, 'y'], 'thread'])
  })
})
