import { useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Platform,
  Pressable,
  Text,
  View,
  VirtualizedList,
  type ViewStyle,
  type VirtualizedListInstance
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { MobileHighlightedDiffLine } from '../session-documents/mobile-file-syntax'
import type { MobileDiffLine } from '../../source-control/review/diff-state/mobile-diff-lines'
import {
  MobileDiffReviewCharWidthProbe,
  MobileDiffReviewLine,
  mobileCodeRowWidth,
  mobileDiffReviewGutterWidth,
  mobileDiffReviewNumberWidth
} from '../../source-control/review/diff-screen/MobileDiffReviewLine'
import { formatPreviewByteLength } from './mobile-file-preview-response'
import {
  MOBILE_FILE_PREVIEW_LINE_HEIGHT,
  scrollOffsetForPreviewLine
} from './mobile-file-preview-line-column'
import {
  createMobileFilePreviewDocument,
  type MobileFilePreviewDocument
} from './mobile-file-preview-syntax'
import { filePreviewStylesSheet } from './mobile-file-preview-styles'
import { useMobileTranslation, useMobileUiLocale } from '../../i18n/use-mobile-translation'
import { spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'

type PreviewLine = MobileHighlightedDiffLine<MobileDiffLine>
type FullRead = { text: string } | 'loading' | { error: string }

const NO_NOTES: readonly never[] = []
const NO_STALE: ReadonlySet<string> = new Set()
const noop = () => {}
const getPreviewLineCount = (document: MobileFilePreviewDocument): number => document.lineCount
const getPreviewLine = (document: MobileFilePreviewDocument, index: number): PreviewLine =>
  document.getLine(index)
// codeListContent's top padding: room above line 1, so it doesn't sit against the bar.
const LIST_TOP = spacing.sm

/** Source on the diff screen's renderer: a pinned line-number gutter, lines that scroll sideways, the target line tinted. */
export function MobileFilePreviewSourceText({
  relativePath,
  content,
  truncated,
  byteLength,
  initialLine,
  loadFull
}: {
  relativePath: string
  content: string
  truncated?: boolean
  byteLength?: number
  initialLine?: number
  /** Fork: read past the preview cap; offered under the truncation note. */
  loadFull?: () => Promise<string>
}) {
  const styles = useThemedStyles(filePreviewStylesSheet)
  const sourceStyles = useThemedStyles(sourceStylesSheet)
  const colors = useMobileColors()
  const insets = useSafeAreaInsets()
  // Fork (Conansgithub/orca): a wrap switch and a full read past the preview cap.
  const [wrap, setWrap] = useState(true)
  // Held with the file it was read for, so another file starts from its preview without an effect.
  const [fullRead, setFullRead] = useState<{
    content: string
    relativePath: string
    read: FullRead
  }>()
  const full =
    fullRead?.content === content && fullRead.relativePath === relativePath ? fullRead.read : null
  const setFull = (read: FullRead) => setFullRead({ content, relativePath, read })
  const fullText = full !== null && typeof full === 'object' && 'text' in full ? full.text : null
  const shownTruncated = truncated && fullText === null
  const document = useMemo(
    () => createMobileFilePreviewDocument(relativePath, fullText ?? content),
    [content, fullText, relativePath]
  )
  const [charWidth, setCharWidth] = useState(0)
  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  const numberWidth = mobileDiffReviewNumberWidth(String(document.lineCount).length, charWidth)
  const rowFrame: ViewStyle =
    !wrap && Platform.OS === 'web' && charWidth > 0
      ? {
          width: Math.max(
            viewport.width,
            mobileCodeRowWidth(
              mobileDiffReviewGutterWidth(numberWidth, 'file'),
              document.maxColumns,
              charWidth
            )
          )
        }
      : {}
  const t = useMobileTranslation()
  const target = initialLine && initialLine <= document.lineCount ? initialLine : null
  // A line past what loaded (a truncated file, or one that shrank since the link) opens at the end, saying so.
  const pastEnd = initialLine !== undefined && initialLine > document.lineCount
  const bottomPadding = insets.bottom + spacing.xl

  // One jump per file and target, once the list knows its height.
  const listRef = useRef<VirtualizedListInstance>(null)
  const revealedRef = useRef<string | null>(null)
  const revealKey = initialLine ? `${relativePath}:${initialLine}` : null
  const reveal = (viewportHeight: number) => {
    if (!revealKey || viewportHeight === 0 || revealedRef.current === revealKey) {
      return
    }
    revealedRef.current = revealKey
    if (wrap) {
      // Wrapped rows have no fixed height, so let the list find the line.
      if (target) {
        listRef.current?.scrollToIndex({ index: target - 1, viewPosition: 1 / 3, animated: false })
      } else {
        listRef.current?.scrollToEnd({ animated: false })
      }
      return
    }
    const listEnd = LIST_TOP + document.lineCount * MOBILE_FILE_PREVIEW_LINE_HEIGHT + bottomPadding
    listRef.current?.scrollToOffset({
      offset: target
        ? scrollOffsetForPreviewLine(target, { topInset: LIST_TOP, viewportHeight })
        : Math.max(0, listEnd - viewportHeight),
      animated: false
    })
  }

  const startLoadFull = () => {
    if (!loadFull) {
      return
    }
    setFull('loading')
    loadFull().then(
      (text) => setFull({ text }),
      (error: unknown) => setFull({ error: error instanceof Error ? error.message : String(error) })
    )
  }

  return (
    <View style={styles.scroll}>
      {shownTruncated ? (
        <MobileFilePreviewTruncatedNote byteLength={byteLength ?? content.length} bar />
      ) : null}
      <View style={sourceStyles.bar}>
        {shownTruncated && loadFull && full === null ? (
          <Pressable onPress={startLoadFull} accessibilityRole="button">
            <Text style={sourceStyles.action}>
              {t('files.filePreviewSourceText.loadFull', 'Load the full file')}
            </Text>
          </Pressable>
        ) : null}
        {full === 'loading' ? <ActivityIndicator color={colors.textSecondary} /> : null}
        {full !== null && typeof full === 'object' && 'error' in full ? (
          <Text style={sourceStyles.barText}>{full.error}</Text>
        ) : null}
        <Pressable
          onPress={() => setWrap(!wrap)}
          accessibilityRole="switch"
          accessibilityState={{ checked: wrap }}
          style={sourceStyles.wrapToggle}
        >
          <Text style={sourceStyles.barText}>
            {wrap
              ? t('files.filePreviewSourceText.wrapOn', 'Wrap: on')
              : t('files.filePreviewSourceText.wrapOff', 'Wrap: off')}
          </Text>
        </Pressable>
      </View>
      {pastEnd ? (
        <Text style={styles.truncatedBar}>
          {shownTruncated
            ? t(
                'files.filePreviewSourceText.lineNotLoaded',
                "Line {{line}} isn't in the loaded part. Showing the end.",
                { line: initialLine }
              )
            : t(
                'files.filePreviewSourceText.linePastEnd',
                'Line {{line}} is past the end of the file. Showing the end.',
                { line: initialLine }
              )}
        </Text>
      ) : null}
      <MobileDiffReviewCharWidthProbe onCharWidth={setCharWidth} />
      <VirtualizedList
        ref={listRef}
        data={document}
        getItemCount={getPreviewLineCount}
        getItem={getPreviewLine}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        style={styles.scroll}
        contentContainerStyle={[styles.codeListContent, { paddingBottom: bottomPadding }]}
        keyExtractor={(line: PreviewLine) => String(line.newLineNumber)}
        getItemLayout={
          wrap
            ? undefined
            : (_data, index) => ({
                length: MOBILE_FILE_PREVIEW_LINE_HEIGHT,
                offset: LIST_TOP + index * MOBILE_FILE_PREVIEW_LINE_HEIGHT,
                index
              })
        }
        onScrollToIndexFailed={({ index }) =>
          setTimeout(() => listRef.current?.scrollToIndex({ index, animated: false }), 60)
        }
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout
          setViewport({ width, height })
          reveal(height)
        }}
        renderItem={({ item: line }: { item: PreviewLine }) => (
          <View style={rowFrame}>
            <MobileDiffReviewLine
              line={line}
              comments={NO_NOTES}
              staleCommentIds={NO_STALE}
              numberWidth={numberWidth}
              selected={line.newLineNumber === target}
              onEditNote={noop}
              variant="file"
              wrap={wrap}
            />
          </View>
        )}
      />
    </View>
  )
}

const sourceStylesSheet = themedStyleSheet((colors) => ({
  bar: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs
  },
  wrapToggle: { marginLeft: 'auto' as const, paddingVertical: 4 },
  barText: { color: colors.textSecondary, fontSize: 12 },
  action: { color: colors.accentBlue, fontSize: 13 }
}))

export function MobileFilePreviewTruncatedNote({
  byteLength,
  bar = false
}: {
  byteLength: number
  /** Above the code list, on the page's edge instead of inside a padded scroll. */
  bar?: boolean
}) {
  const styles = useThemedStyles(filePreviewStylesSheet)
  const t = useMobileTranslation()
  const locale = useMobileUiLocale()
  return (
    <Text style={bar ? styles.truncatedBar : styles.truncatedNote}>
      {t('files.filePreviewSourceText.truncatedNote', 'Preview truncated. File size: {{size}}.', {
        size: formatPreviewByteLength(byteLength, t, locale)
      })}
    </Text>
  )
}
