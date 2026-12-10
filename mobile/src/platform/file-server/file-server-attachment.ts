// Fork (Conansgithub/orca): serve committed chat-attachment HTML and sibling assets through the loopback
// file server, reading bytes from the desktop's agentSessionAttachment.readTextChunk RPC.
import { Buffer } from 'buffer/index.js'
import { attachmentTextChunkSchema } from '../../../../src/shared/attachment-text/attachment-text-source'
import { isChatAttachmentStorePath } from '../../../../src/shared/native-chat/attachments/native-chat-text-attachment-references'
import { attachmentBase64Ranges } from '../../../../src/shared/agent-session/agent-session-attachment-paged-read'
import { MAX_FILE_RANGE_READ_BYTES } from '../../../../src/shared/file-content/file-range-read'
import { createMobileChatAttachmentReader } from '../../files/attachments/mobile-chat-attachment-read'
import { FULL_TEXT_MAX_BYTES } from '../../files/mobile-file-full-text'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { withMobileViewport } from '../native-html-page'
import { isHtmlPath, joinAttachmentSibling, parseByteRange } from './file-server-paths'

export type ServeAttachmentResponseArgs = {
  rpc: RpcClient
  attachmentDir: string
  relativePath: string
  method: string
  rangeHeader: string | undefined
  contentType: string
  htmlMaxBytes: number
  head: (status: number, fields: Record<string, string>) => Promise<boolean>
  write: (base64: string) => Promise<boolean>
}

/** Serves a file from `attachmentDir` when present; returns false so callers can fall back to the worktree. */
export async function serveAttachmentResponse({
  rpc,
  attachmentDir,
  relativePath,
  method,
  rangeHeader,
  contentType,
  htmlMaxBytes,
  head,
  write
}: ServeAttachmentResponseArgs): Promise<boolean> {
  const candidate = joinAttachmentSibling(attachmentDir, relativePath)
  if (!candidate || !isChatAttachmentStorePath(candidate)) {
    return false
  }
  const read = createMobileChatAttachmentReader(rpc)
  let probe: { size: number; snapshot: string }
  try {
    probe = attachmentTextChunkSchema.parse(await read({ path: candidate, offset: 0, length: 1 }))
  } catch {
    return false
  }
  const { size, snapshot } = probe
  const fields = { 'Content-Type': contentType, 'X-Content-Type-Options': 'nosniff' }
  if (isHtmlPath(relativePath) && size <= htmlMaxBytes) {
    const parts: Buffer[] = []
    for (let offset = 0; offset < size;) {
      const length = Math.min(MAX_FILE_RANGE_READ_BYTES, size - offset)
      const chunk = attachmentTextChunkSchema.parse(
        await read({ path: candidate, offset, length, expectedSnapshot: snapshot })
      )
      if (chunk.bytesRead === 0) {
        break
      }
      parts.push(Buffer.from(chunk.contentBase64, 'base64'))
      offset += chunk.bytesRead
    }
    const body = Buffer.from(withMobileViewport(Buffer.concat(parts).toString('utf8')), 'utf8')
    const sent = await head(200, { ...fields, 'Content-Length': String(body.byteLength) })
    if (sent && method === 'GET') {
      await write(body.toString('base64'))
    }
    return true
  }
  const range = parseByteRange(rangeHeader, size)
  if (range === 'unsatisfiable') {
    await head(416, { 'Content-Range': `bytes */${size}`, 'Content-Length': '0' })
    return true
  }
  const start = range?.start ?? 0
  const end = range?.end ?? size - 1
  const sent = await head(range ? 206 : 200, {
    ...fields,
    'Accept-Ranges': 'bytes',
    'Content-Length': String(Math.max(0, end - start + 1)),
    ...(range ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {})
  })
  if (sent && method === 'GET') {
    for (let offset = start; offset <= end;) {
      const length = Math.min(MAX_FILE_RANGE_READ_BYTES, end - offset + 1)
      const chunk = attachmentTextChunkSchema.parse(
        await read({ path: candidate, offset, length, expectedSnapshot: snapshot })
      )
      if (chunk.bytesRead === 0 || !(await write(chunk.contentBase64))) {
        break
      }
      offset += chunk.bytesRead
    }
  }
  return true
}

/** Reads a full UTF-8 attachment file for the HTML viewer's Source tab. */
export async function readFullAttachmentText(
  rpc: RpcClient,
  attachmentPath: string,
  maxBytes: number = FULL_TEXT_MAX_BYTES
): Promise<string> {
  const read = createMobileChatAttachmentReader(rpc)
  const parts: Buffer[] = []
  for await (const range of attachmentBase64Ranges(
    (request) => read(request),
    attachmentPath,
    maxBytes
  )) {
    parts.push(Buffer.from(range.base64, 'base64'))
  }
  return Buffer.concat(parts).toString('utf8')
}
