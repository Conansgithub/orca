import { describe, expect, it } from 'vitest'
import { FilePathSearch } from './files-params'

// Fork (Conansgithub/orca): the phone's Files search asks the desktop for 200 paths.
describe('files.searchPaths limit', () => {
  it('takes up to 200 paths and refuses more', () => {
    expect(FilePathSearch.safeParse({ worktree: 'id:w', limit: 200 }).success).toBe(true)
    expect(FilePathSearch.safeParse({ worktree: 'id:w', limit: 201 }).success).toBe(false)
  })
})
