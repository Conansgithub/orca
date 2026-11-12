import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Platform,
  Pressable,
  Text,
  View,
  VirtualizedList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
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
import {
  EXPAND_LINE_BUTTON_WIDTH,
  computeExpandedCodeColumns,
  nextExpandedLineLimits
} from '../session-documents/mobile-code-line-display'
import { formatPreviewByteLength } from './mobile-file-preview-response'
import {
  MOBILE_FILE_PREVIEW_LINE_HEIGHT,
  scrollOffsetForPreviewLine
} from './mobile-file-preview-line-column'
import {
  createPreviewHighlightScheduler,
  visibleHighlightBlockRange,
  type PreviewHighlightScheduler
} from './mobile-file-preview-highlight-blocks'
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
const keyExtractor = (line: PreviewLine): string => String(line.newLineNumber)
// codeListContent's top padding: room above line 1, so it doesn't sit against the bar.
const LIST_TOP = spacing.sm
const FALLBACK_VIEWPORT_HEIGHT = MOBILE_FILE_PREVIEW_LINE_HEIGHT * 40

/** Source on the diff screen's renderer: a pinned line-number gutter, lines that scroll sideways, the target line tinted. */
export function MobileFilePreviewSourceText({
  relativePath,
  content,
  language,
  truncated,
  byteLength,
  initialLine,
  accessibilityLabel,
  loadFull
}: {
  relativePath: string
  content: string
  language?: string
  truncated?: boolean
  byteLength?: number
  initialLine?: number
  accessibilityLabel?: string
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
    () => createMobileFilePreviewDocument(relativePath, fullText ?? content, language),
    [content, fullText, language, relativePath]
  )
  const [charWidth, setCharWidth] = useState(0)
  const [measuredLineHeight, setMeasuredLineHeight] = useState(0)
  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  const [highlightRevision, setHighlightRevision] = useState(0)
  const effectiveLineHeight =
    measuredLineHeight > 0 ? measuredLineHeight : MOBILE_FILE_PREVIEW_LINE_HEIGHT
  const [expanded, setExpanded] = useState<{
    doc: MobileFilePreviewDocument
    limits: ReadonlyMap<number, number>
  }>(() => ({ doc: document, limits: new Map() }))
  const expandedLimits = expanded.doc === document ? expanded.limits : null
  const expandLine = useCallback(
    (lineIndex: number) =>
      setExpanded((cur) => ({
        doc: document,
        limits: nextExpandedLineLimits(cur.doc === document ? cur.limits : undefined, lineIndex)
      })),
    [document]
  )
  const numberWidth = mobileDiffReviewNumberWidth(String(document.lineCount).length, charWidth)
  const displayColumns = useMemo(
    () =>
      computeExpandedCodeColumns(
        document.maxColumns,
        expandedLimits,
        (index) => document.getLine(index).text
      ),
    [document, expandedLimits]
  )
  const rowFrame = useMemo<ViewStyle>(
    () =>
      !wrap && Platform.OS === 'web' && charWidth > 0
        ? {
            width: Math.max(
              viewport.width,
              mobileCodeRowWidth(
                mobileDiffReviewGutterWidth(numberWidth, 'file'),
                displayColumns,
                charWidth
              ) + (document.hasLongLines ? EXPAND_LINE_BUTTON_WIDTH : 0)
            )
          }
        : {},
    [charWidth, displayColumns, document.hasLongLines, numberWidth, viewport.width, wrap]
  )
  const t = useMobileTranslation()
  const target = initialLine && initialLine <= document.lineCount ? initialLine : null
  // A line past what loaded (a truncated file, or one that shrank since the link) opens at the end, saying so.
  const pastEnd = initialLine !== undefined && initialLine > document.lineCount
  const bottomPadding = spacing.xl
  const renderLine = useCallback(
    ({ item: line, index }: { item: PreviewLine; index: number }) => (
      <View style={rowFrame}>
        <MobileDiffReviewLine
          line={line}
          comments={NO_NOTES}
          staleCommentIds={NO_STALE}
          numberWidth={numberWidth}
          selected={line.newLineNumber === target}
          onEditNote={noop}
          lineIndex={index}
          displayLimit={expandedLimits?.get(index)}
          onExpandLine={expandLine}
          variant="file"
          wrap={wrap}
        />
      </View>
    ),
    [expandLine, expandedLimits, numberWidth, rowFrame, target, wrap]
  )

  // Wait for both list height and measured scaled line height so initialLine lands accurately under font scaling.
  const listRef = useRef<VirtualizedListInstance>(null)
  const revealedRef = useRef<string | null>(null)
  const revealKey = initialLine ? `${relativePath}:${initialLine}` : null
  const schedulerRef = useRef<PreviewHighlightScheduler | null>(null)
  const scrollOffsetRef = useRef(0)
  const lastPathRef = useRef(relativePath)
  const layoutRef = useRef({ height: 0, lineHeight: MOBILE_FILE_PREVIEW_LINE_HEIGHT })

  const resolveOffset = useCallback(
    (viewportHeight: number, lineHeight: number) => {
      if (!revealKey || revealedRef.current === revealKey) {
        return scrollOffsetRef.current
      }
      const height = viewportHeight > 0 ? viewportHeight : FALLBACK_VIEWPORT_HEIGHT
      if (target) {
        return scrollOffsetForPreviewLine(target, {
          topInset: LIST_TOP,
          viewportHeight: height,
          lineHeight
        })
      }
      return Math.max(0, LIST_TOP + document.lineCount * lineHeight + bottomPadding - height)
    },
    [bottomPadding, document.lineCount, revealKey, target]
  )

  const syncVisibleRange = useCallback(
    (offset: number, viewportHeight: number, lineHeight: number) => {
      schedulerRef.current?.setVisibleRange(
        visibleHighlightBlockRange(document, offset, viewportHeight, LIST_TOP, lineHeight)
      )
    },
    [document]
  )

  useEffect(() => {
    layoutRef.current = { height: viewport.height, lineHeight: effectiveLineHeight }
    syncVisibleRange(
      resolveOffset(viewport.height, effectiveLineHeight),
      viewport.height,
      effectiveLineHeight
    )
  }, [effectiveLineHeight, resolveOffset, syncVisibleRange, viewport.height])

  // Paint plain text on frame 1, then highlight visible blocks + overscan asynchronously.
  useEffect(() => {
    if (lastPathRef.current !== relativePath) {
      lastPathRef.current = relativePath
      scrollOffsetRef.current = 0
      revealedRef.current = null
    }
    if (!document.highlightable) {
      schedulerRef.current = null
      return undefined
    }
    const scheduler = createPreviewHighlightScheduler(document, () =>
      setHighlightRevision((revision) => revision + 1)
    )
    schedulerRef.current = scheduler
    const { height, lineHeight } = layoutRef.current
    const initialOffset = resolveOffset(height, lineHeight)
    scrollOffsetRef.current = initialOffset
    syncVisibleRange(initialOffset, height, lineHeight)
    return () => {
      scheduler.dispose()
      if (schedulerRef.current === scheduler) {
        schedulerRef.current = null
      }
    }
  }, [document, relativePath, resolveOffset, syncVisibleRange])

  useEffect(() => {
    if (
      !revealKey ||
      viewport.height === 0 ||
      measuredLineHeight === 0 ||
      revealedRef.current === revealKey
    ) {
      return
    }
    const offset = resolveOffset(viewport.height, measuredLineHeight)
    revealedRef.current = revealKey
    scrollOffsetRef.current = offset
    syncVisibleRange(offset, viewport.height, measuredLineHeight)
    if (wrap) {
      // Wrapped rows have no fixed height, so let the list find the line.
      if (target) {
        listRef.current?.scrollToIndex({ index: target - 1, viewPosition: 1 / 3, animated: false })
      } else {
        listRef.current?.scrollToEnd({ animated: false })
      }
      return
    }
    listRef.current?.scrollToOffset({ offset, animated: false })
  }, [
    measuredLineHeight,
    resolveOffset,
    revealKey,
    syncVisibleRange,
    target,
    viewport.height,
    wrap
  ])

  const getItemLayout = useCallback(
    (_data: unknown, index: number) => ({
      length: effectiveLineHeight,
      offset: LIST_TOP + index * effectiveLineHeight,
      index
    }),
    [effectiveLineHeight]
  )

  const listExtraData = useMemo(
    () => ({ highlightRevision, expandedLimits, numberWidth, rowFrame, target, wrap }),
    [expandedLimits, highlightRevision, numberWidth, rowFrame, target, wrap]
  )

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offset = event.nativeEvent.contentOffset.y
      const height = event.nativeEvent.layoutMeasurement.height || layoutRef.current.height
      scrollOffsetRef.current = offset
      syncVisibleRange(offset, height, layoutRef.current.lineHeight)
    },
    [syncVisibleRange]
  )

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
    <View style={[styles.scroll, { paddingBottom: insets.bottom }]}>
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
      <MobileDiffReviewCharWidthProbe
        onCharWidth={setCharWidth}
        onLineHeight={setMeasuredLineHeight}
      />
      <VirtualizedList
        ref={listRef}
        data={document}
        extraData={listExtraData}
        getItemCount={getPreviewLineCount}
        getItem={getPreviewLine}
        initialNumToRender={32}
        maxToRenderPerBatch={32}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        onScroll={handleScroll}
        accessibilityLabel={accessibilityLabel}
        style={styles.scroll}
        contentContainerStyle={[styles.codeListContent, { paddingBottom: bottomPadding }]}
        keyExtractor={keyExtractor}
        getItemLayout={wrap ? undefined : getItemLayout}
        onScrollToIndexFailed={({ index }) =>
          setTimeout(() => listRef.current?.scrollToIndex({ index, animated: false }), 60)
        }
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout
          setViewport((current) =>
            current.width === width && current.height === height ? current : { width, height }
          )
        }}
        renderItem={renderLine}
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
