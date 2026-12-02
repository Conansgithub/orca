// Opening an output as its sibling on the item opens: a picture in chat's image viewer, a file as a
// comment's file link does (Orca's editor, the link-click settings, Shift for the default app), a PR or
// link as the links row does.
import { useContext, useState, type MouseEvent } from 'react'
import { createNativeChatFileHref } from '../../../../../../shared/native-chat/file-access/native-chat-href-routing'
import type { BotItemOutput } from '../../../../../../shared/bots/bot-item-outputs'
import { NativeChatImageViewer } from '../../../native-chat/media/images/NativeChatImageAttachments'
import { NativeChatMarkdownImageOwnerContext } from '../../../native-chat/media/images/native-chat-markdown-image-owner'
import { useNativeChatLinkClick } from '../../../native-chat/links/actions/native-chat-link-click-context'
import { NativeChatTextAttachmentOpener } from '../../../native-chat/media/text/NativeChatTextAttachments'
import { isCommittedChatAttachmentCandidate } from '../../../../../../shared/native-chat/attachments/native-chat-text-attachment-references'
import { useOpenWeb } from '../BotItemLinks'

export type BotItemOutputOpen = (output: BotItemOutput, event: MouseEvent<HTMLElement>) => void

export function useBotItemOutputOpen(): { onOpen: BotItemOutputOpen; viewer: React.ReactNode } {
  const onLinkClick = useNativeChatLinkClick()
  const openText = useContext(NativeChatTextAttachmentOpener)
  const runtimeContext = useContext(NativeChatMarkdownImageOwnerContext)?.runtimeContext ?? null
  const openWeb = useOpenWeb()
  const [image, setImage] = useState<string | null>(null)
  const onOpen: BotItemOutputOpen = (output, event) => {
    if (output.url) {
      openWeb(output.url, event)
      return
    }
    const path = output.path
    if (!path) {
      return
    }
    if (output.kind === 'screenshot') {
      setImage(path)
      return
    }
    if (onLinkClick) {
      onLinkClick(event, createNativeChatFileHref(path, 'literal'))
    } else if (openText && isCommittedChatAttachmentCandidate(path)) {
      // Where links don't open, an attachment's text still opens chat's preview.
      openText(path)
    }
  }
  const viewer = (
    <NativeChatImageViewer
      blocks={image ? [{ type: 'image-ref', path: image }] : []}
      index={image ? 0 : null}
      onIndexChange={(index) => {
        if (index === null) {
          setImage(null)
        }
      }}
      runtimeContext={runtimeContext}
    />
  )
  return { onOpen, viewer }
}
