import {
  LOCAL_EXECUTION_HOST_ID,
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../src/shared/execution-host/execution-host'
import { workspaceRouteParams } from '../../navigation/workspace-execution-host'
import { isChatAttachmentStorePath } from '../../../../src/shared/native-chat/attachments/native-chat-text-attachment-references'
import {
  navigateToMobileFilePreview,
  type MobileFilePreviewRouter
} from '../../files/preview/mobile-file-preview-navigation'
import type { useMobileTranslation } from '../../i18n/use-mobile-translation'
import {
  normalizeFilePath,
  splitFilePathLineSuffix
} from '../../components/markdown/links/markdown-file-path-detection'
import { displayNameFromPreviewPath } from '../../files/preview/mobile-file-preview-route'
import { isWindowsAbsolutePathLike } from '../../../../src/shared/file-access/cross-platform-path'
import { isHtmlPath } from '../../platform/file-server/file-server-paths'
import type { HtmlOpener } from '../../platform/html-opener'

/** Opens a file an item links or a comment attaches, from the bot's home (`worktreeId`); a path
 *  outside the bot's folder, or an attachment with no phone preview, is refused with a toast. */
export function openBotItemFile(input: {
  path: string
  router: MobileFilePreviewRouter
  hostId: string
  executionHost?: ExecutionHostId
  worktreeId: string
  t: ReturnType<typeof useMobileTranslation>
  toast: (message: string) => void
  /** Closes a sheet once the preview is up; a page stays under it, for Back. */
  onRequestClose?: () => void
  /** Fork (Conansgithub/orca): opens HTML directly in the phone's full viewer, like the file explorer. */
  openHtml?: HtmlOpener | null
}): void {
  const { path, router, hostId, executionHost, worktreeId, t, toast, onRequestClose, openHtml } =
    input
  const relayed =
    executionHost && executionHost !== LOCAL_EXECUTION_HOST_ID ? executionHost : undefined
  const parsed = parseExecutionHostId(relayed)
  const runtimeHost = parsed?.kind === 'runtime' ? parsed.id : undefined
  // A comment's file opens from the bot host's attachment store, as in chat.
  if (isChatAttachmentStorePath(path)) {
    const navigate = () =>
      navigateToMobileFilePreview(
        router,
        {
          hostId,
          ...workspaceRouteParams(relayed),
          worktreeId,
          source: 'chatAttachment',
          absolutePath: path
        },
        { embedded: true, onRequestClose }
      )
    if (openHtml && isHtmlPath(path)) {
      void openHtml({
        attachmentPath: path,
        worktreeId,
        ...(runtimeHost ? { executionHost: runtimeHost } : {})
      }).catch(navigate)
      return
    }
    navigate()
    return
  }
  // `notes.md:12` opens notes.md at line 12.
  const { path: filePath, line, column } = splitFilePathLineSuffix(path)
  // Only a file in the bot's folder opens, as on the desktop.
  if (!isBotFolderPath(filePath)) {
    toast(t('bots.items.link.fileOutside', "{{path}} isn't in this bot's folder", { path }))
    return
  }
  const relativePath = normalizeFilePath(filePath)
  const navigate = () =>
    navigateToMobileFilePreview(
      router,
      {
        hostId,
        ...workspaceRouteParams(relayed),
        worktreeId,
        relativePath,
        name: displayNameFromPreviewPath(filePath),
        ...(line !== null ? { line: String(line) } : {}),
        ...(column !== null ? { column: String(column) } : {})
      },
      { embedded: true, onRequestClose }
    )
  if (openHtml && line === null && column === null && isHtmlPath(relativePath)) {
    void openHtml({
      worktreeId,
      relativePath: relativePath.replace(/\\/g, '/'),
      ...(runtimeHost ? { executionHost: runtimeHost } : {})
    }).catch(navigate)
    return
  }
  navigate()
}

/** A link to a file in the bot's folder: relative (no root, drive or UNC), never climbing out of it. */
function isBotFolderPath(path: string): boolean {
  return (
    !/^[\\/~]/.test(path) && !isWindowsAbsolutePathLike(path) && !path.split(/[\\/]/).includes('..')
  )
}
