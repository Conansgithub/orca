// Fork (Conansgithub/orca): native file routes mount the shell page, whose web sibling asks the shell to open HTML.
export type HtmlOpener = (file: { worktreeId: string; relativePath: string }) => Promise<void>

export function useHtmlOpener(): HtmlOpener | null {
  return null
}
