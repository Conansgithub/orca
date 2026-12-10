import { beforeEach, describe, expect, it, vi } from 'vitest'

const reader = vi.hoisted(() => vi.fn())
vi.mock('../../files/attachments/mobile-chat-attachment-read', () => ({
  createMobileChatAttachmentReader: () => reader
}))

import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { serveAttachmentResponse } from './file-server-attachment'

const DIR = '/Users/lonyon/.orca/agent-session-attachments/11111111-2222-3333-4444-555555555555'
// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the reader is stubbed per test.
const rpc = {} as RpcClient

describe('loopback file server attachment responder (fork)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('serves HTML attachments with viewport injection and streams sibling CSS with Range support', async () => {
    const html = '<html><head></head><body>Hi</body></html>'
    const htmlBuf = Buffer.from(html, 'utf8')
    reader.mockImplementation(
      async ({ path, offset, length }: { path: string; offset: number; length: number }) => {
        if (path === `${DIR}/plan.packed.html`) {
          const slice = htmlBuf.subarray(offset, offset + length)
          return {
            size: htmlBuf.byteLength,
            snapshot: 'a'.repeat(64),
            contentBase64: slice.toString('base64'),
            bytesRead: slice.byteLength,
            eof: offset + slice.byteLength >= htmlBuf.byteLength
          }
        }
        if (path === `${DIR}/style.css`) {
          const cssBuf = Buffer.from('body{color:red}', 'utf8')
          const slice = cssBuf.subarray(offset, offset + length)
          return {
            size: cssBuf.byteLength,
            snapshot: 'b'.repeat(64),
            contentBase64: slice.toString('base64'),
            bytesRead: slice.byteLength,
            eof: offset + slice.byteLength >= cssBuf.byteLength
          }
        }
        throw new Error('not found')
      }
    )

    const heads: Array<{ status: number; fields: Record<string, string> }> = []
    const written: Buffer[] = []
    const servedHtml = await serveAttachmentResponse({
      rpc,
      attachmentDir: DIR,
      relativePath: 'plan.packed.html',
      method: 'GET',
      rangeHeader: undefined,
      contentType: 'text/html; charset=utf-8',
      htmlMaxBytes: 1024 * 1024,
      head: async (status, fields) => {
        heads.push({ status, fields })
        return true
      },
      write: async (base64) => {
        written.push(Buffer.from(base64, 'base64'))
        return true
      }
    })
    expect(servedHtml).toBe(true)
    expect(heads[0]?.status).toBe(200)
    expect(Buffer.concat(written).toString('utf8')).toContain('name="viewport"')

    heads.length = 0
    written.length = 0
    const servedCss = await serveAttachmentResponse({
      rpc,
      attachmentDir: DIR,
      relativePath: 'style.css',
      method: 'GET',
      rangeHeader: 'bytes=0-3',
      contentType: 'text/css; charset=utf-8',
      htmlMaxBytes: 1024 * 1024,
      head: async (status, fields) => {
        heads.push({ status, fields })
        return true
      },
      write: async (base64) => {
        written.push(Buffer.from(base64, 'base64'))
        return true
      }
    })
    expect(servedCss).toBe(true)
    expect(heads[0]).toMatchObject({
      status: 206,
      fields: expect.objectContaining({ 'Content-Range': 'bytes 0-3/15' })
    })
    expect(Buffer.concat(written).toString('utf8')).toBe('body')
  })

  it('returns false for missing or traversal paths so the server can fall back safely', async () => {
    reader.mockRejectedValue(new Error('not found'))
    const head = vi.fn(async () => true)
    const write = vi.fn(async () => true)

    await expect(
      serveAttachmentResponse({
        rpc,
        attachmentDir: DIR,
        relativePath: '../escape.css',
        method: 'GET',
        rangeHeader: undefined,
        contentType: 'text/css; charset=utf-8',
        htmlMaxBytes: 1024,
        head,
        write
      })
    ).resolves.toBe(false)
    await expect(
      serveAttachmentResponse({
        rpc,
        attachmentDir: DIR,
        relativePath: 'assets/logo.png',
        method: 'GET',
        rangeHeader: undefined,
        contentType: 'image/png',
        htmlMaxBytes: 1024,
        head,
        write
      })
    ).resolves.toBe(false)
    await expect(
      serveAttachmentResponse({
        rpc,
        attachmentDir: DIR,
        relativePath: 'missing.css',
        method: 'GET',
        rangeHeader: undefined,
        contentType: 'text/css; charset=utf-8',
        htmlMaxBytes: 1024,
        head,
        write
      })
    ).resolves.toBe(false)
    expect(head).not.toHaveBeenCalled()
  })
})
