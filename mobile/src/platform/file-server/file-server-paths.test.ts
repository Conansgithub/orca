import { describe, expect, it } from 'vitest'
import {
  encodeWorkspacePath,
  fileServerContentType,
  joinAttachmentSibling,
  parseByteRange,
  resolveFileTarget,
  splitAttachmentPath,
  tokenFromHeader,
  tokenFromHost
} from './file-server-paths'

const root = '/Users/me/work/tsu-project'

describe('loopback file server paths (fork)', () => {
  it('serves web assets and media, never source, keys or configs', () => {
    expect(fileServerContentType('research/ui/plan.html')).toMatch(/^text\/html/)
    expect(fileServerContentType('a/B.WOFF2')).toBe('font/woff2')
    expect(fileServerContentType('out/demo.mp4')).toBe('video/mp4')
    for (const blocked of ['.env', 'src/app.ts', 'config.json', 'id_ed25519', 'dir.v2/README']) {
      expect(fileServerContentType(blocked)).toBeNull()
    }
  })

  it('reads the per-file token from the host only', () => {
    const token = 'ab'.repeat(16)
    expect(tokenFromHost(`${token}.localhost:41234`)).toBe(token)
    expect(tokenFromHost('localhost:41234')).toBeNull()
    expect(tokenFromHost(`${token}.localhost.evil.com`)).toBeNull()
    // The shell WebView's native proxy cannot set Host and sends the token in a header instead.
    expect(tokenFromHeader(token.toUpperCase())).toBe(token)
    expect(tokenFromHeader(`${token}0`)).toBeNull()
  })

  it('maps relative and absolute references to workspace paths, refusing escapes', () => {
    expect(resolveFileTarget('/research/ui%20188/style.css?v=2', root)).toEqual({
      kind: 'workspace',
      relativePath: 'research/ui 188/style.css'
    })
    expect(resolveFileTarget(`${root}/assets/a.png`, root)).toEqual({
      kind: 'workspace',
      relativePath: 'assets/a.png'
    })
    expect(resolveFileTarget('/Users/me/.claude/plugins/x/htmlplan.css', root)).toEqual({
      kind: 'absolute',
      path: '/Users/me/.claude/plugins/x/htmlplan.css'
    })
    for (const escape of [
      '/a/../../etc/passwd',
      '/%2e%2e/secret.css',
      '/a\\b.css',
      '/a%00.css',
      '/'
    ]) {
      expect(resolveFileTarget(escape, root)).toBeNull()
    }
  })

  it('keeps reserved characters of names inside one path segment', () => {
    expect(encodeWorkspacePath('a b/c#d?.html')).toBe('a%20b/c%23d%3F.html')
  })

  it('parses one byte range the way players send them', () => {
    expect(parseByteRange(undefined, 100)).toBeNull()
    expect(parseByteRange('bytes=0-', 100)).toEqual({ start: 0, end: 99 })
    expect(parseByteRange('bytes=10-19', 100)).toEqual({ start: 10, end: 19 })
    expect(parseByteRange('bytes=90-500', 100)).toEqual({ start: 90, end: 99 })
    expect(parseByteRange('bytes=-30', 100)).toEqual({ start: 70, end: 99 })
    expect(parseByteRange('bytes=100-', 100)).toBe('unsatisfiable')
    expect(parseByteRange('bytes=0-1,5-6', 100)).toBeNull()
  })

  it('splits attachment store paths and confines sibling lookups to one folder', () => {
    const dir = '/Users/me/.orca/agent-session-attachments/11111111-2222-3333-4444-555555555555'
    expect(splitAttachmentPath(`${dir}/plan.packed.html`)).toEqual({
      dir,
      name: 'plan.packed.html'
    })
    expect(
      splitAttachmentPath(
        'C:\\orca\\agent-session-attachments\\11111111-2222-3333-4444-555555555555\\plan.htm'
      )
    ).toEqual({
      dir: 'C:\\orca\\agent-session-attachments\\11111111-2222-3333-4444-555555555555',
      name: 'plan.htm'
    })
    expect(splitAttachmentPath('relative.html')).toBeNull()
    expect(splitAttachmentPath('/plan.html')).toBeNull()

    expect(joinAttachmentSibling(dir, 'style.css')).toBe(`${dir}/style.css`)
    expect(joinAttachmentSibling('C:\\orca\\u', 'style.css')).toBe('C:\\orca\\u\\style.css')
    for (const bad of ['', '.', '..', '../other.css', 'sub/a.css', 'a\\b.css', 'a\0.css']) {
      expect(joinAttachmentSibling(dir, bad)).toBeNull()
    }
  })
})
