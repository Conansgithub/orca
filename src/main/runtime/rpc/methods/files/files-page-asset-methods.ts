import { defineMethod } from '../../core'
import { PageAssetChunkRead } from '../../../../../shared/rpc-contract/filesystem/files-params'
import { readPageAssetChunk } from '../../../files/page-assets'

// Fork (Conansgithub/orca): page assets from allowlisted host folders, for the phone's HTML viewer.
export const FILE_PAGE_ASSET_METHODS = [
  defineMethod({
    name: 'files.readPageAsset',
    permission: 'workspace',
    share: 'not-shared',
    params: PageAssetChunkRead,
    handler: async (params) => readPageAssetChunk(params.path, params.offset, params.length)
  })
]
