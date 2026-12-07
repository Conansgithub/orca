import { describe, expect, it } from 'vitest'
import { highlightPlainMobileDiffLine } from './mobile-diff-line-lazy-highlight'
import { markMobileDiffWordChanges, splitSegmentsAtChanges } from './mobile-diff-word-changes'

const line = (kind: string, text: string) => ({
  kind,
  text,
  segments: [{ text, kind: 'plain' as const }]
})
const changedText = (segments: { text: string; changed?: string | boolean }[]) =>
  segments.filter((segment) => segment.changed).map((segment) => segment.text)

describe('markMobileDiffWordChanges', () => {
  it('marks the differing words of a removed line and the added line paired with it', () => {
    const marked = markMobileDiffWordChanges([
      line('context', 'start'),
      line('delete', 'const a = foo(1, 2)'),
      line('add', 'const b = foo(1, 3)'),
      line('add', 'extra line')
    ])
    expect(changedText(marked[1].segments)).toEqual(['a', '2'])
    expect(changedText(marked[2].segments)).toEqual(['b', '3'])
    expect(marked[1].segments.map((segment) => segment.text).join('')).toBe('const a = foo(1, 2)')
    // The unpaired added line is wholly new: the row tint says so already.
    expect(changedText(marked[3].segments)).toEqual([])
  })

  it('reads the PR diff kinds and leaves a rewritten line unmarked', () => {
    const lines = [line('removed', 'alpha beta'), line('added', 'gamma delta')]
    expect(markMobileDiffWordChanges(lines)).toBe(lines)
  })

  it('splits a syntax segment where a change starts and ends', () => {
    expect(
      splitSegmentsAtChanges(
        [
          { text: 'const ', kind: 'keyword' },
          { text: 'value', kind: 'variable' }
        ],
        [[4, 8]],
        'add'
      )
    ).toEqual([
      { text: 'cons', kind: 'keyword' },
      { text: 't ', kind: 'keyword', changed: 'add' },
      { text: 'va', kind: 'variable', changed: 'add' },
      { text: 'lue', kind: 'variable' }
    ])
  })

  it('keeps the word marks when a plain row is colored on screen', () => {
    const [removed, added] = markMobileDiffWordChanges([
      { ...line('delete', 'const a = 1'), highlighted: false },
      { ...line('add', 'const b = 1'), highlighted: false }
    ])
    const colored = highlightPlainMobileDiffLine(added, 'typescript')
    expect(colored.some((segment) => segment.kind === 'keyword')).toBe(true)
    expect(changedText(colored)).toEqual(['b'])
    expect(changedText(removed.segments)).toEqual(['a'])
  })
})
