// Fork (Conansgithub/orca): serve `native.file.url` — hand the page a loopback URL for one workspace file, so
// video streams with Range requests and large images load without the RPC preview caps.
import { useCallback, useLayoutEffect, useRef } from 'react'
import { fileUrlParamsSchema } from '../mobile-web-shell/bridge/native-capabilities/bridge-html-file-verbs'
import { useHostClient } from '../transport/connection/host-client-hooks'
import { fileServerUrl } from './file-server/file-server'

export function useNativeFileUrls(hostId: string): (params: unknown) => Promise<{ url: string }> {
  const { client } = useHostClient(hostId)
  const clientRef = useRef(client)
  useLayoutEffect(() => {
    clientRef.current = client
  }, [client])
  return useCallback(async (params: unknown) => {
    const { worktreeId, relativePath, executionHost } = fileUrlParamsSchema.parse(params)
    const url = await fileServerUrl(
      { readClient: () => clientRef.current, worktreeId, executionHost },
      relativePath
    )
    if (!url) {
      throw new Error('this app build has no file server')
    }
    return { url }
  }, [])
}
