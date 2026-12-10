import { useMemo } from 'react'
import { parseExecutionHostId } from '../../../src/shared/execution-host/execution-host'
import { useNativeVerbs } from '../mobile-web-shell/bridge/native-capabilities/use-native-verbs'
import { useWorkspaceExecutionHost } from '../navigation/workspace-execution-host'
import type { HtmlOpener } from './html-opener'

// Fork (Conansgithub/orca): shells without native.html.view get null and keep the sealed in-page preview.
export function useHtmlOpener(): HtmlOpener | null {
  const verbs = useNativeVerbs()
  const server = parseExecutionHostId(useWorkspaceExecutionHost())
  const executionHost = server?.kind === 'runtime' ? server.id : undefined
  return useMemo(
    () =>
      verbs.canOpenHtml
        ? (file) =>
            verbs.openHtml({
              ...file,
              ...(file.executionHost
                ? { executionHost: file.executionHost }
                : executionHost
                  ? { executionHost }
                  : {})
            })
        : null,
    [verbs, executionHost]
  )
}
