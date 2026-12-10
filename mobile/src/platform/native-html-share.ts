// Fork (Conansgithub/orca): stage an HTML file (workspace or attachment store) and open the system share sheet.
import { shareFile } from '../../modules/orca-mobile-web-shell/src/index'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import {
  createNativeHostFileHandoff,
  type HostFileRequest
} from './host-file-handoff/native-host-file-handoff'

export function createNativeHtmlSharer(
  readClient: () => RpcClient | null,
  isActive: () => boolean
) {
  const handoff = createNativeHostFileHandoff({
    folder: 'orca-html-share',
    noun: 'HTML file',
    outdatedHostCode: 'native_file_host_outdated',
    allowEmpty: true,
    readClient,
    isFocused: isActive,
    present: (uri) => shareFile(uri, 'text/html')
  })
  return {
    share: (request: HostFileRequest) => handoff.open(request),
    cancel: handoff.cancel
  }
}
