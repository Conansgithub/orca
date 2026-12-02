// A picture output's thumbnail, read from the bot's host as chat reads a transcript's images.
import { createContext, useContext } from 'react'
import { chatImageAccess } from '@/lib/files/access/local-file-access'
import { useLocalImageSrc } from '../../../editor/document-images/useLocalImageSrc'
import { NativeChatMarkdownImageOwnerContext } from '../../../native-chat/media/images/native-chat-markdown-image-owner'
import type { BotItemOutput } from '../../../../../../shared/bots/bot-item-outputs'

/** Pictures a parent already holds, by path (a component fixture's): they show without a read. */
export const BotItemOutputPictures = createContext<Readonly<Record<string, string>> | null>(null)

const ACCESS = chatImageAccess()

export function useBotItemOutputThumbnail(output: BotItemOutput): string | undefined {
  const given = useContext(BotItemOutputPictures)
  const runtimeContext = useContext(NativeChatMarkdownImageOwnerContext)?.runtimeContext ?? null
  const path = output.kind === 'screenshot' && !output.missing ? output.path : null
  const read = useLocalImageSrc(
    path && !given?.[path] ? path : undefined,
    path ?? '',
    runtimeContext?.connectionId,
    runtimeContext,
    ACCESS
  )
  return path ? (given?.[path] ?? read) : undefined
}
