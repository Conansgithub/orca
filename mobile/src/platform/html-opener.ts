// Fork (Conansgithub/orca): native file routes mount the shell page, whose web sibling asks the shell to open HTML.
import type { BridgeHtmlOpenParams } from '../mobile-web-shell/bridge/native-capabilities/bridge-html-file-verbs'

export type HtmlOpener = (file: BridgeHtmlOpenParams) => Promise<void>

export function useHtmlOpener(): HtmlOpener | null {
  return null
}
