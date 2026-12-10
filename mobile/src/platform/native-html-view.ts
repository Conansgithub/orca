// Fork (Conansgithub/orca): serve `native.html.view` — open an HTML file in NativeHtmlViewerHost, a full-screen
// WebView that loads it from the loopback file server, so its styles, scripts and images load as on the desktop.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFocusEffect, useNavigation, useRouter } from 'expo-router'
import { getRuntimePathBasename } from '../../../src/shared/file-access/cross-platform-path'
import {
  htmlViewParamsSchema,
  type BridgeHtmlOpenParams
} from '../mobile-web-shell/bridge/native-capabilities/bridge-html-file-verbs'
import { createMobileChatAttachmentReader } from '../files/attachments/mobile-chat-attachment-read'
import { statRead } from '../files/media/mobile-file-media-download'
import { readFullTextFile } from '../files/mobile-file-full-text'
import { scopeRpcClientToExecutionHost } from '../worktree/execution-hosts/execution-host-scoped-rpc-client'
import { useHostClient } from '../transport/connection/host-client-hooks'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { readFullAttachmentText } from './file-server/file-server-attachment'
import { splitAttachmentPath } from './file-server/file-server-paths'
import { fileServerUrl } from './file-server/file-server'
import { presentHtmlPage, shownHtmlPage } from './native-html-page'
import { createNativeHtmlSharer } from './native-html-share'
import type { HostFileRequest } from './host-file-handoff/native-host-file-handoff'

function pageKeyOf(parsed: BridgeHtmlOpenParams): string {
  return 'attachmentPath' in parsed
    ? JSON.stringify([parsed.executionHost ?? '', 'attachment', parsed.attachmentPath])
    : JSON.stringify([parsed.executionHost ?? '', parsed.worktreeId, parsed.relativePath])
}

function shareRequestOf(parsed: BridgeHtmlOpenParams): HostFileRequest {
  const host = parsed.executionHost ? { executionHost: parsed.executionHost } : {}
  return 'attachmentPath' in parsed
    ? { attachmentPath: parsed.attachmentPath, ...host }
    : { worktreeId: parsed.worktreeId, relativePath: parsed.relativePath, ...host }
}

export function createNativeHtmlViewer(
  readClient: () => RpcClient | null,
  isFocused: () => boolean
) {
  let generation = 0
  let loadingKey: string | null = null
  const sharer = createNativeHtmlSharer(readClient, () => shownHtmlPage() !== null)

  const open = async (
    params: unknown,
    onClose?: () => void,
    force = false
  ): Promise<Record<string, never>> => {
    const parsed = htmlViewParamsSchema.parse(params)
    const key = pageKeyOf(parsed)
    // The screen opens HTML on entry; the page's own open of the same file must not reload it.
    if (!force && shownHtmlPage()?.key === key) {
      return {}
    }
    if (!force && !isFocused()) {
      throw new Error('the HTML page is not focused')
    }
    const client = readClient()
    if (!client) {
      throw new Error('no desktop connection to read the HTML file from')
    }
    const path = 'attachmentPath' in parsed ? parsed.attachmentPath : parsed.relativePath
    const title = getRuntimePathBasename(path)
    const reload = () => {
      void open(parsed, onClose, true).catch(() => {})
    }
    const handleClose = () => {
      sharer.cancel()
      onClose?.()
    }
    const mine = ++generation
    loadingKey = key
    presentHtmlPage({ key, title, onClose: handleClose, reload, status: 'loading' })
    // Closed by the user, replaced by a newer open, or the screen went away: leave the viewer alone.
    const stillMine = () => mine === generation && shownHtmlPage()?.key === key
    try {
      const { executionHost } = parsed
      const rpc = executionHost ? scopeRpcClientToExecutionHost(client, executionHost) : client
      let uri: string | null
      let readSource: () => Promise<string>
      if ('attachmentPath' in parsed) {
        const parts = splitAttachmentPath(parsed.attachmentPath)
        if (!parts) {
          throw new Error('Invalid attachment path')
        }
        const readAttachment = createMobileChatAttachmentReader(rpc)
        await readAttachment({ path: parsed.attachmentPath, offset: 0, length: 1 })
        uri = await fileServerUrl(
          {
            readClient,
            attachmentDir: parts.dir,
            ...(parsed.worktreeId ? { worktreeId: parsed.worktreeId } : {}),
            ...(executionHost ? { executionHost } : {})
          },
          parts.name
        )
        readSource = () => readFullAttachmentText(rpc, parsed.attachmentPath)
      } else {
        const { worktreeId, relativePath } = parsed
        // Stat first: a missing file gets a message instead of an empty page.
        const stat = statRead.interpret(
          await statRead.request(
            rpc,
            { worktree: `id:${worktreeId}`, relativePath },
            { failWhenDisconnected: true, timeoutMs: 30_000 }
          )
        )
        if (stat.isDirectory) {
          throw new Error('This is a folder, not an HTML file')
        }
        uri = await fileServerUrl(
          { readClient, worktreeId, ...(executionHost ? { executionHost } : {}) },
          relativePath
        )
        readSource = () => readFullTextFile(rpc, worktreeId, relativePath)
      }
      if (!uri) {
        throw new Error('This app build cannot serve files to the viewer')
      }
      if (stillMine()) {
        const shareRequest = shareRequestOf(parsed)
        presentHtmlPage({
          key,
          title,
          onClose: handleClose,
          reload,
          status: 'ready',
          uri,
          readSource,
          share: () => sharer.share(shareRequest)
        })
      }
      return {}
    } catch (error) {
      if (stillMine()) {
        const message = error instanceof Error ? error.message : 'Unable to read this HTML file'
        presentHtmlPage({ key, title, onClose: handleClose, reload, status: 'error', message })
      }
      throw error
    } finally {
      if (mine === generation) {
        loadingKey = null
      }
    }
  }

  return {
    serve: (params: unknown, onClose?: () => void) => open(params, onClose, false),
    dispose: () => {
      generation++
      sharer.cancel()
      // A viewer still loading for a screen that left would spin forever; a loaded one stays open.
      const shown = shownHtmlPage()
      if (shown?.status === 'loading' && shown.key === loadingKey) {
        presentHtmlPage(null)
      }
      loadingKey = null
    }
  }
}

/** `openOnEntry` opens that file once the desktop connection is up, without waiting for the page. */
export function useNativeHtmlViewer(
  hostId: string,
  openOnEntry?: BridgeHtmlOpenParams
): (params: unknown) => Promise<unknown> {
  const { client, state } = useHostClient(hostId)
  const navigation = useNavigation()
  const router = useRouter()
  const clientRef = useRef(client)
  useLayoutEffect(() => {
    clientRef.current = client
  }, [client])
  // Not keyed by page session: the entry open is in flight while the page boots and gets its session.
  const viewer = useMemo(
    () => createNativeHtmlViewer(() => clientRef.current, navigation.isFocused),
    [navigation]
  )
  useFocusEffect(useCallback(() => () => viewer.dispose(), [viewer]))
  const entryOpened = useRef(false)
  useEffect(() => {
    // A cold start from a link has a client before it is connected; reading then fails with "Not connected".
    if (!openOnEntry || !client || state !== 'connected' || entryOpened.current) {
      return
    }
    entryOpened.current = true
    // The viewer has its own static and source views, so closing it leaves this screen too: back where
    // there is a back, else to the file's folder (a link opened on a cold start has nothing behind it).
    const { worktreeId } = openOnEntry
    const leave = () =>
      navigation.canGoBack()
        ? navigation.goBack()
        : worktreeId
          ? router.replace({
              pathname: '/h/[hostId]/files/[worktreeId]',
              params: { hostId, worktreeId }
            })
          : router.replace({ pathname: '/h/[hostId]', params: { hostId } })
    void viewer.serve(openOnEntry, leave).catch((error: unknown) => {
      console.warn('[html-viewer] could not open the HTML file on entry', error)
    })
  }, [client, hostId, navigation, openOnEntry, router, state, viewer])
  return viewer.serve
}
