// Fork (Conansgithub/orca): native file routes mount the shell page; its web sibling asks the shell for a
// loopback URL that streams one workspace file.
export type FileUrlGetter = (file: { worktreeId: string; relativePath: string }) => Promise<string>

export function useFileUrlGetter(): FileUrlGetter | null {
  return null
}
