// Fork (Conansgithub/orca): file row actions beyond the upstream menu: open on the desktop, copy contents.
import { ClipboardCopy, Monitor } from 'lucide-react-native'
import type { ActionSheetAction } from '../../components/sheets/ActionSheetModal'
import type { useMobileTranslation } from '../../i18n/use-mobile-translation'
import type { useClipboardWriter } from '../../platform/clipboard/clipboard'
import { triggerError, triggerSuccess } from '../../platform/haptics/haptics'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { filePreviewTextRead } from '../preview/mobile-file-preview-operations'
import { fileTapOpenRun } from '../session-documents/mobile-file-tap-operations'
import type { TreeNode } from './file-tree'

export function desktopFileActions(
  node: TreeNode,
  { client, worktreeId }: { client: RpcClient; worktreeId: string },
  t: ReturnType<typeof useMobileTranslation>,
  clipboard: ReturnType<typeof useClipboardWriter>,
  onClose: () => void
): ActionSheetAction[] {
  const file = { worktree: `id:${worktreeId}`, relativePath: node.relativePath }
  return [
    {
      id: 'openOnDesktop',
      group: 'share',
      label: t('files.fileExplorerRowActions.openOnDesktop', 'Open on Desktop'),
      icon: Monitor,
      onPress: () => {
        onClose()
        void fileTapOpenRun
          .request(client, file, { timeoutMs: 15_000 })
          .then((reply) =>
            fileTapOpenRun.interpret(reply).accepted ? triggerSuccess() : triggerError()
          )
          .catch(triggerError)
      }
    },
    {
      id: 'copyContents',
      group: 'copy',
      label: t('files.fileExplorerRowActions.copyContents', 'Copy Contents'),
      icon: ClipboardCopy,
      onPress: () => {
        onClose()
        void filePreviewTextRead
          .request(client, file)
          .then(async (reply) => {
            const outcome = filePreviewTextRead.interpret(reply)
            // A cut-off copy would silently lose the end of the file; refuse instead.
            if (!outcome.accepted || outcome.value.truncated) {
              return triggerError()
            }
            await clipboard.writeText(outcome.value.content)
            triggerSuccess()
          })
          .catch(triggerError)
      }
    }
  ]
}
