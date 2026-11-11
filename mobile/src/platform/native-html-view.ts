// Fork (Conansgithub/orca): serve `native.html.view` — read an HTML file from the desktop and hand it to
// NativeHtmlViewerHost, a full-screen WebView with scripts and network, so pages render as on the desktop.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFocusEffect, useNavigation } from 'expo-router'
import { getRuntimePathBasename } from '../../../src/shared/cross-platform-path'
import {
  htmlViewParamsSchema,
  type BridgeHtmlOpenParams
} from '../mobile-web-shell/bridge/native-capabilities/bridge-html-file-verbs'
import { BridgeNativeVerbRefusedError } from '../mobile-web-shell/bridge-host-errors'
import { filePreviewTextRead } from '../files/mobile-file-preview-operations'
import { scopeRpcClientToExecutionHost } from '../worktree/execution-host-scoped-rpc-client'
import { useHostClient } from '../transport/connection/host-client-hooks'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { presentHtmlPage, shownHtmlPage } from './native-html-page'

export function createNativeHtmlViewer(
  readClient: () => RpcClient | null,
  isFocused: () => boolean
) {
  let generation = 0
  let loadingKey: string | null = null
  return {
    serve: async (params: unknown): Promise<Record<string, never>> => {
      const { worktreeId, relativePath, executionHost } = htmlViewParamsSchema.parse(params)
      const key = JSON.stringify([executionHost ?? '', worktreeId, relativePath])
      // The screen opens HTML on entry; the page's own open of the same file must not reload it.
      if (shownHtmlPage()?.key === key) {
        return {}
      }
      if (!isFocused()) {
        throw new Error('the HTML page is not focused')
      }
      const client = readClient()
      if (!client) {
        throw new Error('no desktop connection to read the HTML file from')
      }
      const title = getRuntimePathBasename(relativePath)
      const mine = ++generation
      loadingKey = key
      presentHtmlPage({ key, title, status: 'loading' })
      // Closed by the user, replaced by a newer open, or the screen went away: leave the viewer alone.
      const stillMine = () => mine === generation && shownHtmlPage()?.key === key
      try {
        const response = await filePreviewTextRead.request(
          executionHost ? scopeRpcClientToExecutionHost(client, executionHost) : client,
          { worktree: `id:${worktreeId}`, relativePath }
        )
        const outcome = filePreviewTextRead.interpret(response)
        if (!outcome.accepted) {
          throw new Error('Unable to read this HTML file')
        }
        if (outcome.value.truncated) {
          throw new BridgeNativeVerbRefusedError(
            'native_html_too_large',
            'This HTML file is larger than the desktop sends to phones'
          )
        }
        if (stillMine()) {
          presentHtmlPage({ key, title, status: 'ready', html: outcome.value.content })
        }
        return {}
      } catch (error) {
        if (stillMine()) {
          const message = error instanceof Error ? error.message : 'Unable to read this HTML file'
          presentHtmlPage({ key, title, status: 'error', message })
        }
        throw error
      } finally {
        if (mine === generation) {
          loadingKey = null
        }
      }
    },
    dispose: () => {
      generation++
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
  const { client } = useHostClient(hostId)
  const navigation = useNavigation()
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
    if (!openOnEntry || !client || entryOpened.current) {
      return
    }
    entryOpened.current = true
    void viewer.serve(openOnEntry).catch((error: unknown) => {
      console.warn('[html-viewer] could not open the HTML file on entry', error)
    })
  }, [client, openOnEntry, viewer])
  return viewer.serve
}
