import type { createLowlight } from 'lowlight'
import type { MobileSyntaxSegment, MobileSyntaxTokenKind } from './mobile-file-syntax'
import { tokenKindForClasses } from './mobile-file-syntax-tokens'

type LowlightRoot = ReturnType<ReturnType<typeof createLowlight>['highlight']>
type LowlightChild = LowlightRoot['children'][number]

export function flattenLowlightNodesInto(
  nodes: readonly LowlightChild[],
  inheritedKind: MobileSyntaxTokenKind,
  out: MobileSyntaxSegment[],
  maxSegments: number,
  cursor: { consumedChars: number; limitReached: boolean }
): void {
  for (let index = 0; index < nodes.length && !cursor.limitReached; index += 1) {
    const node = nodes[index]!
    if (node.type === 'text' && node.value) {
      if (out.length >= maxSegments && out.at(-1)?.kind !== inheritedKind) {
        cursor.limitReached = true
        return
      }
      appendSegmentText(out, node.value, inheritedKind)
      cursor.consumedChars += node.value.length
    } else if (node.type === 'element') {
      const kind = tokenKindForClasses(node.properties?.className) ?? inheritedKind
      flattenLowlightNodesInto(node.children, kind, out, maxSegments, cursor)
    }
  }
}

export function splitLowlightNodesByLine(
  nodes: readonly LowlightChild[],
  inheritedKind: MobileSyntaxTokenKind,
  lines: MobileSyntaxSegment[][],
  cursor: { lineIndex: number }
): void {
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index]!
    if (node.type === 'text') {
      const value = node.value
      if (!value) {
        continue
      }
      let start = 0
      while (start <= value.length && cursor.lineIndex < lines.length) {
        const nl = value.indexOf('\n', start)
        if (nl === -1) {
          if (start < value.length) {
            appendSegmentText(lines[cursor.lineIndex]!, value.slice(start), inheritedKind)
          }
          break
        }
        if (nl > start) {
          appendSegmentText(lines[cursor.lineIndex]!, value.slice(start, nl), inheritedKind)
        }
        cursor.lineIndex += 1
        start = nl + 1
      }
      continue
    }
    if (node.type !== 'element') {
      continue
    }
    const kind = tokenKindForClasses(node.properties?.className) ?? inheritedKind
    splitLowlightNodesByLine(node.children, kind, lines, cursor)
  }
}

export function appendSegmentText(
  segments: MobileSyntaxSegment[],
  text: string,
  kind: MobileSyntaxTokenKind
): void {
  if (!text) {
    return
  }
  const previous = segments.at(-1)
  if (previous && previous.kind === kind) {
    previous.text += text
    return
  }
  segments.push({ text, kind })
}
