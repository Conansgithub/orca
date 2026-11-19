import { useMemo } from 'react'
import { parseExecutionHostId } from '../../../src/shared/execution-host/execution-host'
import { useNativeVerbs } from '../mobile-web-shell/bridge/native-capabilities/use-native-verbs'
import { useWorkspaceExecutionHost } from '../navigation/workspace-execution-host'
import type { FileUrlGetter } from './file-url-getter'

// Fork (Conansgithub/orca): shells without native.file.url get null and keep the RPC download paths.
export function useFileUrlGetter(): FileUrlGetter | null {
  const verbs = useNativeVerbs()
  const server = parseExecutionHostId(useWorkspaceExecutionHost())
  const executionHost = server?.kind === 'runtime' ? server.id : undefined
  return useMemo(
    () =>
      verbs.canGetFileUrl
        ? ({ worktreeId, relativePath }) =>
            verbs.fileUrl({ worktreeId, relativePath, ...(executionHost ? { executionHost } : {}) })
        : null,
    [verbs, executionHost]
  )
}
