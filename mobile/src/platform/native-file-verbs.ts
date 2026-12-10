// Fork (Conansgithub/orca): the phone-side file verbs (full HTML viewer, loopback file URL), served ahead of the shell's device verbs.
// The preview route provides the HTML file to open on entry.
import { createContext, useContext, useMemo } from 'react'
import { parseExecutionHostId } from '../../../src/shared/execution-host/execution-host'
import { isChatAttachmentStorePath } from '../../../src/shared/native-chat/attachments/native-chat-text-attachment-references'
import type { MobileFilePreviewRouteParams } from '../files/preview/mobile-file-preview-route'
import type { BridgeHtmlOpenParams } from '../mobile-web-shell/bridge/native-capabilities/bridge-html-file-verbs'
import { isHtmlPath } from './file-server/file-server-paths'
import { useNativeDeviceVerbs, type NativeDeviceVerb } from './use-native-device-verbs'
import { useNativeHtmlViewer } from './native-html-view'
import { useNativeFileUrls } from './native-file-url'

type NativeFileVerb = 'native.html.view' | 'native.file.url'

export const HtmlOpenOnEntryContext = createContext<BridgeHtmlOpenParams | undefined>(undefined)

/** Rendered HTML opens straight into the full viewer; a line link still shows source. */
export function useHtmlOpenOnEntry(
  params: MobileFilePreviewRouteParams | null,
  executionHost: string | null | undefined
): BridgeHtmlOpenParams | undefined {
  const worktreeId = params?.worktreeId
  const relativePath =
    params?.source === 'worktree' && !params.line && isHtmlPath(params.relativePath ?? '')
      ? params.relativePath
      : undefined
  const attachmentPath =
    params?.source === 'chatAttachment' &&
    !params.line &&
    params.absolutePath &&
    isChatAttachmentStorePath(params.absolutePath) &&
    isHtmlPath(params.absolutePath)
      ? params.absolutePath
      : undefined
  const server = parseExecutionHostId(executionHost)
  const runtimeId = server?.kind === 'runtime' ? server.id : undefined
  return useMemo(() => {
    const host = runtimeId ? { executionHost: runtimeId } : {}
    if (attachmentPath) {
      return { attachmentPath, ...(worktreeId ? { worktreeId } : {}), ...host }
    }
    return worktreeId && relativePath ? { worktreeId, relativePath, ...host } : undefined
  }, [attachmentPath, relativePath, runtimeId, worktreeId])
}

export function useNativeFileVerbs(
  sessionId: string | null,
  hostId: string,
  reportsSkippedMedia: boolean
): (verb: NativeDeviceVerb | NativeFileVerb, params: unknown) => Promise<unknown> {
  const serveDeviceVerb = useNativeDeviceVerbs(sessionId, hostId, reportsSkippedMedia)
  const openHtmlOnEntry = useContext(HtmlOpenOnEntryContext)
  const serveHtmlView = useNativeHtmlViewer(hostId, openHtmlOnEntry)
  const serveFileUrl = useNativeFileUrls(hostId)
  return (verb, params) =>
    verb === 'native.html.view'
      ? serveHtmlView(params)
      : verb === 'native.file.url'
        ? serveFileUrl(params)
        : serveDeviceVerb(verb, params)
}
