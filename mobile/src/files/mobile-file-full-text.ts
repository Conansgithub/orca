// Fork (Conansgithub/orca): read a whole text file in chunks when the 512 KB preview cut it off.
import { Buffer } from 'buffer/index.js'
import type { MobileFilePreviewRpcSender } from './preview/mobile-file-preview-operations'
import { chunkRead, MOBILE_MEDIA_CHUNK_BYTES, statRead } from './media/mobile-file-media-download'

export const FULL_TEXT_MAX_BYTES = 16 * 1024 * 1024

export async function readFullTextFile(
  client: MobileFilePreviewRpcSender,
  worktreeId: string,
  relativePath: string
): Promise<string> {
  const params = { worktree: `id:${worktreeId}`, relativePath }
  const options = { failWhenDisconnected: true, timeoutMs: 30_000 }
  const stat = statRead.interpret(await statRead.request(client, params, options))
  if (stat.size > FULL_TEXT_MAX_BYTES) {
    throw new Error('This file is larger than 16 MB')
  }
  const parts: Buffer[] = []
  for (let offset = 0; offset < stat.size;) {
    const length = Math.min(MOBILE_MEDIA_CHUNK_BYTES, stat.size - offset)
    const chunk = chunkRead.interpret(
      await chunkRead.request(client, { ...params, offset, length }, options)
    )
    if (chunk.bytesRead === 0) {
      break
    }
    parts.push(Buffer.from(chunk.contentBase64, 'base64'))
    offset += chunk.bytesRead
  }
  return Buffer.concat(parts).toString('utf8')
}
