import type { RuntimeTerminalPathResolution } from '../../../../src/shared/terminal/runtime-terminal-file-path'
import { filesystemPathToFileUri } from '../../../../src/shared/file-links/file-uri-path'
import { classifyMobileArtifact } from '../preview/mobile-artifact-kind'
import type { HtmlOpener } from '../../platform/html-opener'

export type FileTapHtmlOpen = {
  openBrowser: (url: string) => void
  openHtml?: HtmlOpener | null
}

/** Opens a tapped HTML file without the desktop's editor; false when it isn't HTML or nothing could take it. */
export async function openTappedHtml(
  options: FileTapHtmlOpen,
  resolved: RuntimeTerminalPathResolution,
  worktreeId: string,
  relativePath: string
): Promise<boolean> {
  if (classifyMobileArtifact(relativePath) !== 'html') {
    return false
  }
  // Fork (Conansgithub/orca): the phone's own viewer scrolls smoothly; a desktop browser tab reaches the phone as a frame stream.
  if (options.openHtml) {
    const shown = await options.openHtml({ worktreeId, relativePath }).then(
      () => true,
      () => false
    )
    if (shown) {
      return true
    }
  }
  if (resolved.openTarget?.kind === 'worktree-file' && resolved.openTarget.provider === 'local') {
    options.openBrowser(filesystemPathToFileUri(resolved.openTarget.absolutePath))
    return true
  }
  return false
}
