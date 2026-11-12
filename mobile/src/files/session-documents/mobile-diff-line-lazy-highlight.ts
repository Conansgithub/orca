import { changedRangesOf, splitSegmentsAtChanges } from './mobile-diff-word-changes'
import {
  MAX_DIFF_LINE_HIGHLIGHT_SEGMENTS,
  highlightMobileCode,
  type MobileSyntaxSegment
} from './mobile-file-syntax'

/**
 * Fork (Conansgithub/orca): colors one row the batch budget left plain, when that row comes on screen,
 * keeping its word marks.
 */
export function highlightPlainMobileDiffLine(
  line: { text: string; segments: MobileSyntaxSegment[]; highlighted: boolean },
  language: string
): MobileSyntaxSegment[] {
  if (line.highlighted || line.text.trim().length === 0) {
    return line.segments
  }
  const result = highlightMobileCode(line.text, language, 8_000, MAX_DIFF_LINE_HIGHLIGHT_SEGMENTS)
  if (!result.highlighted) {
    return line.segments
  }
  const changes = changedRangesOf(line.segments)
  return changes
    ? splitSegmentsAtChanges(result.segments, changes.ranges, changes.side)
    : result.segments
}
