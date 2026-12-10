import * as z from 'zod'
import { isChatAttachmentStorePath } from '../../../../../src/shared/native-chat/attachments/native-chat-text-attachment-references'

// Fork (Conansgithub/orca): the in-page preview is sealed (no script), so HTML files also open in a full native WebView.
export const htmlViewParamsSchema = z.union([
  z.strictObject({
    worktreeId: z.string().min(1),
    relativePath: z.string().regex(/\.html?$/i),
    executionHost: z.templateLiteral(['runtime:', z.string().min(1)]).optional()
  }),
  z.strictObject({
    attachmentPath: z
      .string()
      .refine((path) => isChatAttachmentStorePath(path) && /\.html?$/i.test(path)),
    worktreeId: z.string().min(1).optional(),
    executionHost: z.templateLiteral(['runtime:', z.string().min(1)]).optional()
  })
])
export const htmlViewResultSchema = z.strictObject({})
export type BridgeHtmlOpenParams = z.infer<typeof htmlViewParamsSchema>

// Fork (Conansgithub/orca): a loopback URL for one workspace file, for streaming media and large images.
export const fileUrlParamsSchema = z.strictObject({
  worktreeId: z.string().min(1),
  relativePath: z.string().min(1),
  executionHost: z.templateLiteral(['runtime:', z.string().min(1)]).optional()
})
export const fileUrlResultSchema = z.strictObject({
  url: z.string().regex(/^http:\/\/[0-9a-f]{32}\.localhost:\d+\//)
})
export type BridgeFileUrlParams = z.infer<typeof fileUrlParamsSchema>

export const BRIDGE_HTML_FILE_VERB_NAMES = ['native.html.view', 'native.file.url'] as const

export const BRIDGE_HTML_FILE_VERBS = {
  'native.html.view': {
    params: htmlViewParamsSchema,
    result: htmlViewResultSchema,
    desktop: true
  },
  'native.file.url': {
    params: fileUrlParamsSchema,
    result: fileUrlResultSchema,
    desktop: true
  }
} as const
