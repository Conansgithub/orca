import { useCallback } from 'react'
import { isHtmlPath } from '../../platform/file-server/file-server-paths'
import { useHtmlOpener } from '../../platform/html-opener'
import {
  navigateToMobileFilePreview,
  type MobileFilePreviewRouter
} from '../preview/mobile-file-preview-navigation'

/** Opens a tapped explorer file; `at` comes from a content-search hit. */
export function useMobileFileExplorerPreviewFile(args: {
  router: MobileFilePreviewRouter
  hostId: string
  worktreeId: string
  worktreeName: string | undefined
  embedded: boolean | undefined
  onRequestClose: (() => void) | undefined
}) {
  const { router, hostId, worktreeId, worktreeName, embedded, onRequestClose } = args
  const openHtml = useHtmlOpener()
  return useCallback(
    (relativePath: string, displayName: string, at?: { line: number; column: number }) => {
      const navigate = () =>
        navigateToMobileFilePreview(
          router,
          {
            hostId,
            worktreeId,
            relativePath,
            name: displayName,
            worktreeName,
            ...(at ? { line: String(at.line), column: String(at.column) } : {})
          },
          { embedded, onRequestClose }
        )
      // Fork (Conansgithub/orca): HTML opens straight in the full viewer, which has its own static and
      // source tabs, instead of a static preview page with the viewer on top of it. A content hit shows source.
      if (openHtml && !at && isHtmlPath(relativePath)) {
        void openHtml({ worktreeId, relativePath }).catch(() => navigate())
        return
      }
      navigate()
    },
    [embedded, hostId, onRequestClose, openHtml, router, worktreeId, worktreeName]
  )
}
