// Fork (Conansgithub/orca): serve `native.html.view` — read an HTML file from the desktop and hand it to
// NativeHtmlViewerHost, a full-screen WebView with scripts and network, so pages render as on the desktop.
import { useCallback, useLayoutEffect, useMemo, useRef } from 'react'
import { useFocusEffect, useNavigation } from 'expo-router'
import { getRuntimePathBasename } from '../../../src/shared/cross-platform-path'
import { htmlViewParamsSchema } from '../mobile-web-shell/bridge/native-capabilities/bridge-html-file-verbs'
import { BridgeNativeVerbRefusedError } from '../mobile-web-shell/bridge-host-errors'
import { filePreviewTextRead } from '../files/mobile-file-preview-operations'
import { scopeRpcClientToExecutionHost } from '../worktree/execution-host-scoped-rpc-client'
import { useHostClient } from '../transport/connection/host-client-hooks'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { presentHtmlPage } from './native-html-page'

export function createNativeHtmlViewer(
  readClient: () => RpcClient | null,
  isFocused: () => boolean
) {
  let generation = 0
  return {
    serve: async (params: unknown): Promise<Record<string, never>> => {
      const { worktreeId, relativePath, executionHost } = htmlViewParamsSchema.parse(params)
      if (!isFocused()) {
        throw new Error('the HTML page is not focused')
      }
      const client = readClient()
      if (!client) {
        throw new Error('no desktop connection to read the HTML file from')
      }
      const mine = ++generation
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
      // A newer open or a screen change wins; never pop a viewer over what came next.
      if (mine !== generation || !isFocused()) {
        return {}
      }
      presentHtmlPage({ html: outcome.value.content, title: getRuntimePathBasename(relativePath) })
      return {}
    },
    dispose: () => {
      generation++
    }
  }
}

export function useNativeHtmlViewer(
  hostId: string,
  sessionId: string | null
): (params: unknown) => Promise<unknown> {
  const { client } = useHostClient(hostId)
  const navigation = useNavigation()
  const clientRef = useRef(client)
  useLayoutEffect(() => {
    clientRef.current = client
  }, [client])
  const viewer = useMemo(
    () => createNativeHtmlViewer(() => clientRef.current, navigation.isFocused),
    // sessionId: a replaced page session gets a fresh viewer, like the PDF one.
    [navigation, sessionId]
  )
  useFocusEffect(useCallback(() => () => viewer.dispose(), [viewer]))
  return viewer.serve
}
