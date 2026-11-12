import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readPageAssetChunk } from './page-assets'

let scratch: string
let root: string

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), 'orca-page-assets-'))
  root = join(scratch, 'plugins')
  mkdirSync(join(root, 'html-plan', 'runtime'), { recursive: true })
  writeFileSync(join(root, 'html-plan', 'runtime', 'htmlplan.css'), 'body{color:red}')
  writeFileSync(join(scratch, 'id_ed25519.css'), 'secret')
  writeFileSync(join(root, 'html-plan', 'notes.md'), 'not a page asset')
})

afterEach(() => rmSync(scratch, { recursive: true, force: true }))

describe('page assets from allowlisted folders (fork)', () => {
  it('reads a stylesheet under an allowlisted root in chunks', async () => {
    const path = join(root, 'html-plan', 'runtime', 'htmlplan.css')
    const first = await readPageAssetChunk(path, 0, 5, [root])
    expect(Buffer.from(first.contentBase64, 'base64').toString()).toBe('body{')
    expect(first).toMatchObject({ bytesRead: 5, eof: false, size: 15 })
    const rest = await readPageAssetChunk(path, 5, 100, [root])
    expect(rest).toMatchObject({ bytesRead: 10, eof: true })
  })

  it('refuses paths outside the roots, escapes through links, and non-asset types', async () => {
    await expect(
      readPageAssetChunk(join(scratch, 'id_ed25519.css'), 0, 10, [root])
    ).rejects.toThrow('page_asset_outside_allowlist')
    await expect(
      readPageAssetChunk(join(root, 'html-plan', '..', '..', 'id_ed25519.css'), 0, 10, [root])
    ).rejects.toThrow('page_asset_outside_allowlist')
    symlinkSync(join(scratch, 'id_ed25519.css'), join(root, 'link.css'))
    await expect(readPageAssetChunk(join(root, 'link.css'), 0, 10, [root])).rejects.toThrow(
      'page_asset_outside_allowlist'
    )
    await expect(
      readPageAssetChunk(join(root, 'html-plan', 'notes.md'), 0, 10, [root])
    ).rejects.toThrow('page_asset_type_refused')
    await expect(readPageAssetChunk(join(root, 'missing.css'), 0, 10, [root])).rejects.toThrow(
      'page_asset_not_found'
    )
  })
})
