import * as z from 'zod'

// Fork (Conansgithub/orca): the in-page preview is sealed (no script), so HTML files also open in a full native WebView.
export const htmlViewParamsSchema = z.strictObject({
  worktreeId: z.string().min(1),
  relativePath: z.string().regex(/\.html?$/i),
  executionHost: z.templateLiteral(['runtime:', z.string().min(1)]).optional()
})
export const htmlViewResultSchema = z.strictObject({})
export type BridgeHtmlOpenParams = z.infer<typeof htmlViewParamsSchema>

export const BRIDGE_HTML_FILE_VERB_NAMES = ['native.html.view'] as const

export const BRIDGE_HTML_FILE_VERBS = {
  'native.html.view': {
    params: htmlViewParamsSchema,
    result: htmlViewResultSchema,
    desktop: true
  }
} as const
