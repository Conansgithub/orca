// Fork (Conansgithub/orca): preview an HTML chat attachment — opens the full native viewer when the
// shell supports attachmentPath, and falls back to the sealed in-page HTML preview with a Source tab.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Text } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ChevronLeft, FileText } from 'lucide-react-native'
import { NavBar } from '../../components/nav-bar/NavBar'
import { NavBarButton } from '../../components/nav-bar/NavBarButton'
import {
  MobileLoadErrorState,
  MobileOfflineState,
  MobileStateView
} from '../../components/feedback/MobileStateView'
import { HostUpdateNotice } from '../../host-update-notice/HostUpdateNotice'
import { useWorkspaceRouteHandoff } from '../../navigation/workspace-route-handoff'
import { useWorkspaceClient } from '../../worktree/execution-hosts/use-workspace-client'
import { useForceReconnect } from '../../transport/connection/host-client-hooks'
import { connectionRetryAction } from '../../transport/connection/connection-retry-action'
import { useMobileTranslation, useMobileUiLocale } from '../../i18n/use-mobile-translation'
import { useThemedStyles } from '../../theme/themed-styles'
import { recomputeOn } from '../../hooks/recompute-on'
import { chatTextAttachmentName } from '../../../../src/shared/native-chat/attachments/native-chat-text-attachment-references'
import { useHtmlOpener } from '../../platform/html-opener'
import { formatPreviewByteLength } from '../preview/mobile-file-preview-response'
import { MobileFilePreviewSourceText } from '../preview/MobileFilePreviewSourceText'
import {
  MobilePreviewSourceTabs,
  type MobilePreviewMode
} from '../preview/documents/MobilePreviewSourceTabs'
import { MobileHtmlPreview } from '../preview/documents/MobileHtmlPreview'
import { filePreviewStylesSheet } from '../preview/mobile-file-preview-styles'
import type { MobileFilePreviewRouteParams } from '../preview/mobile-file-preview-route'
import { formatAttachmentPreviewError } from './MobileChatAttachmentPreview'
import {
  createMobileChatAttachmentReader,
  TEXT_ATTACHMENT_HOST_UPDATE_ERROR
} from './mobile-chat-attachment-read'
import {
  readMobileChatAttachmentMarkdown,
  type MobileChatAttachmentMarkdownContent
} from './mobile-chat-attachment-markdown-read'

type State =
  | { status: 'loading' }
  | { status: 'waiting' }
  | ({ status: 'ready' } & MobileChatAttachmentMarkdownContent)
  | { status: 'error'; message: string }

export function MobileChatAttachmentHtmlPreview({
  params
}: {
  params: MobileFilePreviewRouteParams
}) {
  const styles = useThemedStyles(filePreviewStylesSheet)
  const t = useMobileTranslation()
  const locale = useMobileUiLocale()
  const router = useWorkspaceRouteHandoff()
  const openHtml = useHtmlOpener()
  const { client, state: clientState } = useWorkspaceClient(params.hostId)
  const path = params.absolutePath ?? ''
  const name = chatTextAttachmentName(
    path,
    t('chat.textAttachmentPreview.pastedText', 'Pasted text')
  )
  const openFull = useMemo(
    () =>
      openHtml && path
        ? () =>
            void openHtml({
              attachmentPath: path,
              worktreeId: params.worktreeId
            }).catch(() => {})
        : undefined,
    [openHtml, params.worktreeId, path]
  )
  // Auto-open once per file when the shell supports attachmentPath; older shells reject quietly and stay here.
  useEffect(() => {
    openFull?.()
  }, [path, params.worktreeId])

  const connectedAt = client?.getLastConnectedAt()
  const generation = client?.getGeneration?.()
  const read = useMemo(
    () =>
      recomputeOn([connectedAt, generation, clientState], () =>
        createMobileChatAttachmentReader(client)
      ),
    [client, connectedAt, generation, clientState]
  )
  const [mode, setMode] = useState<MobilePreviewMode>('preview')
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<State>({ status: 'loading' })

  useEffect(() => {
    if (!client || clientState !== 'connected') {
      setState({ status: 'waiting' })
      return
    }
    const controller = new AbortController()
    setState({ status: 'loading' })
    void readMobileChatAttachmentMarkdown(read, path, controller.signal).then(
      (result) => !controller.signal.aborted && setState({ status: 'ready', ...result }),
      (error: unknown) =>
        !controller.signal.aborted &&
        setState({
          status: 'error',
          message: error instanceof Error ? error.message : 'Unable to open attachment. Try again.'
        })
    )
    return () => {
      controller.abort()
    }
  }, [attempt, client, clientState, path, read])

  const retry = useCallback(() => setAttempt((count) => count + 1), [])
  const forceReconnect = useForceReconnect()
  const reconnect = useMemo(
    () =>
      connectionRetryAction({
        hostId: params.hostId,
        needsReconnect: state.status === 'waiting' || clientState !== 'connected',
        forceReconnect,
        reload: retry
      }),
    [clientState, forceReconnect, params.hostId, retry, state.status]
  )
  const hasContent = state.status === 'ready' && state.content.length > 0

  let body: React.ReactNode
  if (state.status === 'loading') {
    body = (
      <MobileStateView loading title={t('chat.attachmentPreview.loading', 'Loading attachment…')} />
    )
  } else if (state.status === 'waiting') {
    body = <MobileOfflineState onReconnect={reconnect} />
  } else if (state.status === 'error') {
    body =
      state.message === TEXT_ATTACHMENT_HOST_UPDATE_ERROR ? (
        <HostUpdateNotice
          variant="screen"
          hostId={params.hostId}
          feature={t(
            'chat.textAttachmentPreview.hostUpdateFeature',
            'Text attachments need a newer version.'
          )}
        />
      ) : (
        <MobileLoadErrorState
          error={formatAttachmentPreviewError(state.message, t)}
          onRetry={retry}
        />
      )
  } else if (!hasContent) {
    body = (
      <MobileStateView icon={FileText} title={t('files.filePreviewBody.emptyFile', 'Empty file')} />
    )
  } else {
    body = (
      <MobileHtmlPreview
        html={state.content}
        mode={mode}
        onOpenFull={openFull}
        notice={
          state.truncated ? (
            <Text style={styles.truncatedBar}>
              {t(
                'chat.attachmentPreview.markdownTruncated',
                'Showing first {{loaded}} of {{total}}. Tap Source for the rest.',
                {
                  loaded: formatPreviewByteLength(state.loadedBytes, t, locale),
                  total: formatPreviewByteLength(state.byteLength, t, locale)
                }
              )}
            </Text>
          ) : null
        }
        renderSource={() => (
          <MobileFilePreviewSourceText
            relativePath={name}
            content={state.content}
            truncated={state.truncated}
            byteLength={state.byteLength}
          />
        )}
      />
    )
  }

  return (
    <SafeAreaView edges={['bottom']} style={styles.container}>
      <SafeAreaView edges={['top']} style={styles.header}>
        <NavBar
          leading={
            <NavBarButton
              icon={ChevronLeft}
              accessibilityLabel={t('common.back', 'Back')}
              onPress={() => router.back()}
            />
          }
          title={name}
          fileTitle
          subtitle={
            state.status === 'ready'
              ? formatPreviewByteLength(state.byteLength, t, locale)
              : undefined
          }
          accessory={
            hasContent ? (
              <MobilePreviewSourceTabs
                mode={mode}
                onModeChange={setMode}
                previewLabel={t(
                  'components.htmlPreview.previewRenderedHtml',
                  'Preview rendered HTML'
                )}
                sourceLabel={t('components.htmlPreview.viewHtmlSource', 'View HTML source')}
              />
            ) : null
          }
        />
      </SafeAreaView>
      {body}
    </SafeAreaView>
  )
}
