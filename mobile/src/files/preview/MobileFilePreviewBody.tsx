import { MobileFileMediaPreview } from '../media/MobileFileMediaPreview'
import type { MobileFilePreviewRpcSender } from './mobile-file-preview-operations'
import { Text, View } from 'react-native'
import { FileText } from 'lucide-react-native'
import type { MobileFilePreviewResult } from './mobile-file-preview-response'
import { MobileFileMarkdownPreview } from '../markdown/MobileFileMarkdownPreview'
import type { MobilePreviewMode } from './documents/MobilePreviewSourceTabs'
import { MobileFilePreviewEditableSource } from './MobileFilePreviewEditableSource'
import { MobileFilePreviewSourceText } from './MobileFilePreviewSourceText'
import type { MobileFilePreviewLineColumn } from './mobile-file-preview-line-column'
import { filePreviewStylesSheet } from './mobile-file-preview-styles'
import { MobilePanZoomImage } from '../media/presentation/MobilePanZoomImage'
import { MobileHtmlPreview, type MobileHtmlPreviewProps } from './documents/MobileHtmlPreview'
import { useHtmlOpener } from '../../platform/html-opener'
import { useCallback, useEffect, useState, type ReactElement } from 'react'
import { useFileUrlGetter } from '../../platform/file-url-getter'
import { classifyMobileArtifact } from './mobile-artifact-kind'
import { MobileDelimitedTablePreview } from '../MobileDelimitedTablePreview'
import { delimiterForPath } from '../mobile-delimited-table'
import { readFullTextFile } from '../mobile-file-full-text'
import { MobileSvgPreview } from './documents/MobileSvgPreview'
import {
  MobileLoadErrorState,
  MobileOfflineState,
  MobileStateView
} from '../../components/feedback/MobileStateView'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useThemedStyles } from '../../theme/themed-styles'
import { useWorkspaceRouteHandoff } from '../../navigation/workspace-route-handoff'
import { useMobileMarkdownFileLinkOpener } from '../markdown/use-mobile-markdown-file-link-opener'
import type { MobileFilePreviewRouteParams } from './mobile-file-preview-route'
import {
  refreshTerminalArtifactSourceAfterGrantFailure,
  type MobileTerminalArtifactPreviewSource
} from '../terminal-artifacts/mobile-terminal-artifact-grant-refresh'

type Props = {
  preview: MobileFilePreviewResult
  client?: MobileFilePreviewRpcSender | null
  worktreeId?: string
  relativePath: string
  title: string
  editable: boolean
  /** Picked in the nav bar's Preview / Source switch (Markdown, HTML, SVG). */
  previewMode: MobilePreviewMode
  draftContent: string
  saveError: string
  lineColumn: MobileFilePreviewLineColumn | null
  onDraftChange: (content: string) => void
  onImageError: () => void
  /** The route a Markdown file link resolves against; null where links can't open files. */
  linkParams: MobileFilePreviewRouteParams | null
  /** Reports failed Markdown file-link opens. */
  onOpenFileFailed: (message: string) => void
  /** Null where the only retry is a re-dial this document cannot make. */
  onRetry: (() => void) | null
  onTerminalArtifactSourceRefreshed?: (source: MobileTerminalArtifactPreviewSource) => void
}

export function MobileFilePreviewBody({
  preview,
  linkParams,
  onOpenFileFailed,
  ...options
}: Props) {
  const styles = useThemedStyles(filePreviewStylesSheet)
  const t = useMobileTranslation()
  const router = useWorkspaceRouteHandoff()
  const openFile = useMobileMarkdownFileLinkOpener({
    client: options.client,
    linkParams,
    pushPreviewRoute: router.push,
    onOpenFailed: onOpenFileFailed
  })
  if (preview.status === 'loading') {
    return <MobileStateView loading title={preview.message} />
  }
  if (preview.status === 'waiting') {
    return <MobileOfflineState onReconnect={options.onRetry} />
  }
  if (preview.status === 'error') {
    const failed = <MobileLoadErrorState error={preview.message} onRetry={options.onRetry} />
    // Fork (Conansgithub/orca): images past the RPC preview cap load from the shell's loopback server.
    return options.worktreeId && classifyMobileArtifact(options.relativePath) === 'image' ? (
      <ServedImagePreview
        worktreeId={options.worktreeId}
        relativePath={options.relativePath}
        title={options.title}
        fallback={failed}
      />
    ) : (
      failed
    )
  }
  if (preview.status === 'empty') {
    return options.editable ? (
      <EditablePreviewSource {...options} />
    ) : (
      <MobileStateView icon={FileText} title={t('files.filePreviewBody.emptyFile', 'Empty file')} />
    )
  }
  if (preview.kind === 'media') {
    const activeClient = options.client ?? null
    return (
      <MobileFileMediaPreview
        media={preview.media}
        client={activeClient}
        title={options.title}
        refreshTerminalArtifactSource={
          activeClient
            ? async (source, refusal) => {
                const refreshed = await refreshTerminalArtifactSourceAfterGrantFailure(
                  activeClient,
                  source,
                  refusal,
                  { refreshGrant: true }
                )
                if (refreshed) {
                  options.onTerminalArtifactSourceRefreshed?.(refreshed)
                }
                return refreshed
              }
            : undefined
        }
      />
    )
  }
  if (preview.kind === 'image') {
    return (
      <View style={styles.imageContainer}>
        <MobilePanZoomImage
          uri={preview.dataUri}
          onError={options.onImageError}
          label={t('files.filePreviewBody.imageLabel', '{{title}} image', {
            title: options.title
          })}
        />
      </View>
    )
  }
  if (preview.kind === 'markdown') {
    return options.editable ? (
      <EditablePreviewSource {...options} />
    ) : (
      <MobileFileMarkdownPreview
        mode={options.previewMode}
        relativePath={options.relativePath}
        client={options.client}
        worktreeId={options.worktreeId}
        content={preview.content}
        truncated={preview.truncated}
        byteLength={preview.byteLength}
        initialLine={options.lineColumn?.line}
        onOpenFile={openFile}
      />
    )
  }
  if ((preview.kind === 'svg' || preview.kind === 'html') && !preview.truncated) {
    const content = options.editable ? options.draftContent : preview.content
    const notice =
      options.editable && options.saveError ? (
        <Text style={styles.previewSaveErrorText}>{options.saveError}</Text>
      ) : null
    const renderSource = () =>
      options.editable ? (
        <EditablePreviewSource {...options} />
      ) : (
        <MobileFilePreviewSourceText
          relativePath={options.relativePath}
          content={preview.content}
          truncated={false}
          byteLength={preview.byteLength}
          initialLine={options.lineColumn?.line}
        />
      )

    return preview.kind === 'svg' ? (
      <MobileSvgPreview
        markup={content}
        title={options.title}
        mode={options.previewMode}
        notice={notice}
        renderSource={renderSource}
      />
    ) : (
      <HtmlFilePreview
        worktreeId={options.worktreeId}
        relativePath={options.relativePath}
        lineTargeted={Boolean(options.lineColumn?.line)}
        html={content}
        mode={options.previewMode}
        notice={notice}
        renderSource={renderSource}
      />
    )
  }
  if (options.editable) {
    return <EditablePreviewSource {...options} />
  }
  const delimiter = delimiterForPath(options.relativePath)
  if (delimiter && !options.lineColumn?.line) {
    return (
      <MobileDelimitedTablePreview
        content={preview.content}
        delimiter={delimiter}
        renderSource={() => (
          <MobileFilePreviewSourceText
            relativePath={options.relativePath}
            content={preview.content}
            truncated={preview.truncated}
            byteLength={preview.byteLength}
          />
        )}
      />
    )
  }
  const { client, worktreeId } = options
  return (
    <MobileFilePreviewSourceText
      relativePath={options.relativePath}
      content={preview.content}
      truncated={preview.truncated}
      byteLength={preview.byteLength}
      initialLine={options.lineColumn?.line}
      loadFull={
        client && worktreeId
          ? () => readFullTextFile(client, worktreeId, options.relativePath)
          : undefined
      }
    />
  )
}

function EditablePreviewSource(options: {
  title: string
  draftContent: string
  saveError: string
  lineColumn: MobileFilePreviewLineColumn | null
  onDraftChange: (content: string) => void
}) {
  return (
    <MobileFilePreviewEditableSource
      title={options.title}
      draftContent={options.draftContent}
      saveError={options.saveError}
      lineColumn={options.lineColumn}
      onDraftChange={options.onDraftChange}
    />
  )
}

function ServedImagePreview(props: {
  worktreeId: string
  relativePath: string
  title: string
  fallback: ReactElement
}) {
  const styles = useThemedStyles(filePreviewStylesSheet)
  const t = useMobileTranslation()
  const getFileUrl = useFileUrlGetter()
  const [uri, setUri] = useState<string | null | false>(null)
  useEffect(() => {
    let current = true
    if (!getFileUrl) {
      setUri(false)
      return
    }
    getFileUrl({ worktreeId: props.worktreeId, relativePath: props.relativePath })
      .then((url) => current && setUri(url))
      .catch(() => current && setUri(false))
    return () => {
      current = false
    }
  }, [props.worktreeId, props.relativePath])
  if (uri === false) {
    return props.fallback
  }
  if (uri === null) {
    return (
      <MobileStateView
        loading
        title={t('files.filePreviewBody.loadingImage', 'Loading image...')}
      />
    )
  }
  return (
    <View style={styles.imageContainer}>
      <MobilePanZoomImage
        uri={uri}
        onError={() => setUri(false)}
        label={t('files.filePreviewBody.imageLabel', '{{title}} image', { title: props.title })}
      />
    </View>
  )
}

// Fork (Conansgithub/orca): open HTML in the full native viewer once per file; the button reopens it.
// The explorer opens previews inside its own document, so this, not the native preview route, is what fires there.
function HtmlFilePreview({
  worktreeId,
  relativePath,
  lineTargeted,
  ...preview
}: MobileHtmlPreviewProps & { worktreeId?: string; relativePath: string; lineTargeted: boolean }) {
  const openHtml = useHtmlOpener()
  const openFull =
    openHtml && worktreeId
      ? () => void openHtml({ worktreeId, relativePath }).catch(() => {})
      : undefined
  // A line-targeted open lands on Source, so it stays on the page.
  const autoOpen = !lineTargeted && openFull !== undefined
  useEffect(() => {
    if (autoOpen) {
      openFull?.()
    }
    // Once per file: re-renders recreate openFull but must not reopen a viewer the user closed.
  }, [autoOpen, worktreeId, relativePath])
  return <MobileHtmlPreview {...preview} onOpenFull={openFull} />
}
