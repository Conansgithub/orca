import { memo, useMemo } from 'react'
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { MessageSquare } from 'lucide-react-native'
import type { Translate } from '../../../i18n/mobile-i18n'
import { useMobileTranslation } from '../../../i18n/use-mobile-translation'
import type { DiffComment } from '../../../../../src/shared/file-review/diff-comment-types'
import type { MobileDiffLine } from '../diff-state/mobile-diff-lines'
import type { MobileHighlightedDiffLine } from '../../../files/session-documents/mobile-file-syntax'
import {
  MAX_MOBILE_CODE_LINE_COLUMNS,
  MAX_MOBILE_CODE_LINE_DISPLAY_CHARS,
  MAX_MOBILE_CODE_LINE_EXPANDED_CHARS,
  TRUNCATED_LINE_SUFFIX,
  clipMobileCodeLineSegments,
  mobileCodeLinePrefixBudget
} from '../../../files/session-documents/mobile-code-line-display'
import { highlightPlainMobileDiffLine } from '../../../files/session-documents/mobile-diff-line-lazy-highlight'
import { mobileDiffLineNumber, mobileDiffLinePrefix } from '../diff-state/mobile-diff-format'
import { useThemedStyles } from '../../../theme/themed-styles'
import { useMobileColors } from '../../../theme/use-mobile-color-scheme'
import { MobileSyntaxSegments } from '../../../components/code-presentation/MobileSyntaxSegments'
import {
  DIFF_LINE_CODE_END_PADDING,
  DIFF_LINE_CODE_START_PADDING,
  DIFF_LINE_SIGN_WIDTH,
  mobileDiffReviewLineStylesSheet
} from './mobile-diff-review-line-styles'

// Each pickable line row carries this id, so a drag finds the row under the finger in the page itself.
export const DIFF_LINE_ID_PREFIX = 'orca-review-diff-line-'

type Props = {
  line: MobileHighlightedDiffLine<MobileDiffLine>
  comments: readonly DiffComment[]
  staleCommentIds: ReadonlySet<string>
  /** Part of the picked lines. */
  selected?: boolean
  /** Fits the file's longest line number, so every row's gutter lines up. */
  numberWidth: number
  /** Absent where lines take no notes, e.g. a past commit's files. */
  onSelectLine?: (lineNumber: number) => void
  onEditNote: (comment: DiffComment) => void
  /** Parent-owned character cap for this line so expansion survives virtualization and keeps rowFrame in sync. */
  lineIndex?: number
  displayLimit?: number
  onExpandLine?: (lineIndex: number) => void
  /** 'file' draws a whole file's line: no +/− cell, and its code can be selected. */
  variant?: 'diff' | 'file'
  /** Fork (Conansgithub/orca): wrap long lines instead of scrolling the file sideways. */
  wrap?: boolean
  /** Fork (Conansgithub/orca): one side of a side-by-side row, numbered for that side, wrapping instead of scrolling. */
  side?: 'old' | 'new'
  /** Fork (Conansgithub/orca): colors a row the loader's budget left plain, once it renders. */
  language?: string
}

function accessibilityLabelForLine(
  line: MobileDiffLine,
  t: Translate,
  variant: 'diff' | 'file',
  displayLimit: number
): string {
  const number = mobileDiffLineNumber(line)
  if (variant === 'file') {
    const { end } = mobileCodeLinePrefixBudget(line.text, displayLimit, displayLimit)
    const text =
      end < line.text.length ? `${line.text.slice(0, end)}${TRUNCATED_LINE_SUFFIX}` : line.text
    return t('components.diffReviewLine.fileLine', 'Line {{number}}, {{text}}', {
      number,
      text
    })
  }
  if (line.kind === 'add') {
    return number
      ? t('components.diffReviewLine.addedLineNumber', 'Added line {{number}}', { number })
      : t('components.diffReviewLine.addedLine', 'Added line')
  }
  if (line.kind === 'delete') {
    return number
      ? t('components.diffReviewLine.deletedLineNumber', 'Deleted line {{number}}', { number })
      : t('components.diffReviewLine.deletedLine', 'Deleted line')
  }
  return number
    ? t('components.diffReviewLine.contextLineNumber', 'Context line {{number}}', { number })
    : t('components.diffReviewLine.contextLine', 'Context line')
}

function canCommentOnLine(line: MobileDiffLine): boolean {
  return line.kind !== 'delete' && line.newLineNumber !== undefined
}

export const MobileDiffReviewLine = memo(function MobileDiffReviewLine({
  line,
  comments,
  staleCommentIds,
  selected = false,
  numberWidth,
  onSelectLine,
  onEditNote,
  lineIndex,
  displayLimit = MAX_MOBILE_CODE_LINE_DISPLAY_CHARS,
  onExpandLine,
  variant = 'diff',
  wrap = false,
  side,
  language
}: Props) {
  const styles = useThemedStyles(mobileDiffReviewLineStylesSheet)
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const lineNumber =
    side === 'old'
      ? (line.oldLineNumber ?? '')
      : side === 'new'
        ? (line.newLineNumber ?? '')
        : mobileDiffLineNumber(line)
  const segments = useMemo(
    () => (language ? highlightPlainMobileDiffLine(line, language) : line.segments),
    [language, line]
  )
  const canComment = onSelectLine !== undefined && canCommentOnLine(line)
  const { segments: displaySegments, truncated: lineTruncated } = useMemo(
    () => clipMobileCodeLineSegments(line.text, segments, displayLimit),
    [displayLimit, segments, line.text]
  )
  const canExpand =
    lineTruncated &&
    displayLimit < MAX_MOBILE_CODE_LINE_EXPANDED_CHARS &&
    onExpandLine !== undefined &&
    lineIndex !== undefined
  const showTrailingTruncated =
    lineTruncated && onExpandLine !== undefined && lineIndex !== undefined
  const ground = [
    line.kind === 'add' && styles.addedRow,
    line.kind === 'delete' && styles.deletedRow,
    selected && styles.selectedRow
  ]

  return (
    <View
      style={[styles.row, ...ground]}
      accessible
      accessibilityLabel={accessibilityLabelForLine(line, t, variant, displayLimit)}
      {...(canComment && line.newLineNumber !== undefined
        ? { nativeID: `${DIFF_LINE_ID_PREFIX}${line.newLineNumber}` }
        : {})}
    >
      {/* Pinned while the file scrolls sideways, so it repaints the row's tint over an opaque ground. */}
      <View style={[styles.pinned, styles.pinnedLeft]}>
        <View style={[styles.gutter, ...ground]}>
          <Text
            style={[
              styles.lineNumber,
              { width: numberWidth },
              line.kind === 'add' && styles.addedNumber,
              line.kind === 'delete' && styles.deletedNumber
            ]}
          >
            {lineNumber ? String(lineNumber) : ''}
          </Text>
          {variant === 'diff' ? (
            <Text
              style={[
                styles.sign,
                line.kind === 'add' && styles.addedSign,
                line.kind === 'delete' && styles.deletedSign
              ]}
            >
              {mobileDiffLinePrefix(line.kind)}
            </Text>
          ) : null}
        </View>
      </View>
      <Pressable
        style={({ pressed }) => [styles.code, pressed && canComment && styles.codePressed]}
        disabled={!canComment}
        onPress={() => {
          if (canComment && line.newLineNumber !== undefined) {
            onSelectLine?.(line.newLineNumber)
          }
        }}
        accessibilityRole={canComment ? 'button' : 'text'}
        accessibilityState={canComment ? { selected } : undefined}
        accessibilityLabel={
          canComment && line.newLineNumber !== undefined
            ? t('components.diffReviewLine.selectLine', 'Select line {{number}}', {
                number: line.newLineNumber
              })
            : accessibilityLabelForLine(line, t, variant, displayLimit)
        }
      >
        <Text
          style={[styles.codeText, (wrap || side) && styles.wrappedCodeText]}
          selectable={variant === 'file'}
        >
          <MobileSyntaxSegments segments={displaySegments} />
        </Text>
      </Pressable>
      {showTrailingTruncated || comments.length > 0 ? (
        <View style={[styles.pinned, styles.pinnedRight]}>
          <View style={[styles.trailingPinned, ...ground]}>
            {showTrailingTruncated ? (
              <Pressable
                style={({ pressed }) => [
                  styles.expandButton,
                  pressed && canExpand && styles.noteButtonPressed
                ]}
                disabled={!canExpand}
                onPress={() => canExpand && onExpandLine(lineIndex)}
                accessibilityRole={canExpand ? 'button' : 'text'}
                accessibilityLabel={
                  canExpand
                    ? t('pullRequest.tab.showMore', 'Show more')
                    : t(
                        'components.diffReviewBody.diffTruncated',
                        'Diff truncated for mobile preview.'
                      )
                }
              >
                <Text style={styles.expandText}>{TRUNCATED_LINE_SUFFIX}</Text>
              </Pressable>
            ) : null}
            {comments.length > 0 ? (
              <View style={styles.notes}>
                {comments.map((comment) => (
                  <Pressable
                    key={comment.id}
                    style={({ pressed }) => [
                      styles.noteButton,
                      pressed && styles.noteButtonPressed
                    ]}
                    onPress={() => onEditNote(comment)}
                    accessibilityRole="button"
                    accessibilityLabel={t(
                      'components.diffReviewLine.editNoteOnLine',
                      'Edit note on line {{number}}',
                      {
                        number: comment.lineNumber
                      }
                    )}
                  >
                    <MessageSquare
                      size={13}
                      color={
                        staleCommentIds.has(comment.id) ? colors.statusAmber : colors.textSecondary
                      }
                      strokeWidth={2}
                    />
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  )
})

/** Renders one code line's worth of a known string, so the list can size its columns and scaled row height to the code font. */
export function MobileDiffReviewCharWidthProbe({
  onCharWidth,
  onLineHeight
}: {
  onCharWidth: (width: number) => void
  onLineHeight?: (height: number) => void
}) {
  const styles = useThemedStyles(mobileDiffReviewLineStylesSheet)
  return (
    <Text
      aria-hidden
      // On web, RN Web turns numberOfLines={1} into maxWidth: 100%, which would clamp the 100-char probe to viewport width.
      {...(Platform.OS === 'web' ? {} : { numberOfLines: 1 })}
      style={[styles.codeText, styles.probe]}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout
        onCharWidth(width / PROBE_TEXT.length)
        if (height > 0) {
          onLineHeight?.(height)
        }
      }}
    >
      {PROBE_TEXT}
    </Text>
  )
}

const PROBE_TEXT = '0'.repeat(100)
// Room either side of the line number.
const NUMBER_PADDING = 12

export function mobileDiffReviewGutterWidth(
  numberWidth: number,
  variant: 'diff' | 'file' = 'diff'
): number {
  return numberWidth + (variant === 'diff' ? DIFF_LINE_SIGN_WIDTH : 0) + StyleSheet.hairlineWidth
}

export function mobileCodeLineColumns(
  text: string,
  maxColumns = MAX_MOBILE_CODE_LINE_COLUMNS
): number {
  return mobileCodeLinePrefixBudget(text, text.length, maxColumns).columns
}

/** How wide a row must be to hold the longest line, so every row scrolls sideways together. */
export function mobileCodeRowWidth(gutterWidth: number, codeColumns: number, charWidth: number) {
  return Math.ceil(
    gutterWidth +
      DIFF_LINE_CODE_START_PADDING +
      codeColumns * charWidth +
      DIFF_LINE_CODE_END_PADDING
  )
}

export function mobileDiffReviewNumberWidth(digits: number, charWidth: number): number {
  return Math.ceil(digits * charWidth + NUMBER_PADDING)
}
