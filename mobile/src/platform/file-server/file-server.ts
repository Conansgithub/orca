// Fork (Conansgithub/orca): answer the loopback file server's requests from the desktop over RPC, so the HTML
// viewer, video players and image views get real URLs: subresources load, media streams, nothing is capped.
import { Buffer } from 'buffer/index.js'
import * as ExpoCrypto from 'expo-crypto'
import * as z from 'zod'
import { OrcaFileServer, type FileServerRequest } from '../../../modules/orca-file-server/src/index'
import {
  chunkRead,
  MOBILE_MEDIA_CHUNK_BYTES,
  statRead
} from '../../files/media/mobile-file-media-download'
import { bindDeferredRpcOperation, defineRpcOperation } from '../../transport/rpc/rpc-operation'
import { rpcResultVariant } from '../../transport/rpc/rpc-operation-result-reader'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { scopeRpcClientToExecutionHost } from '../../worktree/execution-hosts/execution-host-scoped-rpc-client'
import { withMobileViewport } from '../native-html-page'
import {
  encodeWorkspacePath,
  fileServerContentType,
  isHtmlPath,
  parseByteRange,
  resolveFileTarget,
  tokenFromHeader,
  tokenFromHost
} from './file-server-paths'
import { serveAttachmentResponse } from './file-server-attachment'

export type FileScope = {
  /** Read per request: the host connection may be replaced while a page stays open. */
  readClient: () => RpcClient | null
  worktreeId?: string
  attachmentDir?: string
  executionHost?: `runtime:${string}`
}

// files.searchPaths answers with the workspace root, which absolute references inside pages need.
const workspaceRootRead = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'files.file-server-root-or-skip',
    method: 'files.searchPaths',
    acceptance: 'success-result-or-skip',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('file-server-root', z.looseObject({ rootPath: z.string() }))
  })
)

// Assets a page links by absolute path from an allowlisted host folder (html-plan's plugin runtime).
const pageAssetRead = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'files.file-server-page-asset',
    method: 'files.readPageAsset',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant(
      'page-asset-chunk',
      z.looseObject({
        contentBase64: z.string(),
        bytesRead: z.number().int().min(0),
        eof: z.boolean(),
        size: z.number().int().nonnegative()
      })
    )
  })
)

const RPC_OPTIONS = { failWhenDisconnected: true, timeoutMs: 30_000 }
// Pages get a viewport tag added, so they are read whole; anything larger streams untouched.
const HTML_REWRITE_MAX_BYTES = 8 * 1024 * 1024
const MAX_SCOPES = 32

const scopes = new Map<string, FileScope>()
const roots = new Map<string, Promise<string | null>>()
let started: Promise<number> | null = null
let listening = false

export function hasFileServer(): boolean {
  return OrcaFileServer !== null
}

/** A URL for one workspace file on an origin of its own; null in a binary without the server. */
export async function fileServerUrl(
  scope: FileScope,
  relativePath: string
): Promise<string | null> {
  const server = OrcaFileServer
  if (!server) {
    return null
  }
  if (!listening) {
    listening = true
    server.addListener('onRequest', (request) => void serve(request))
  }
  started ??= server.start().catch((error: unknown) => {
    started = null
    throw error
  })
  const port = await started
  const token = Buffer.from(ExpoCrypto.getRandomBytes(16)).toString('hex')
  scopes.set(token, scope)
  if (scopes.size > MAX_SCOPES) {
    const oldest = scopes.keys().next()
    if (!oldest.done) {
      scopes.delete(oldest.value)
    }
  }
  return `http://${token}.localhost:${port}/${encodeWorkspacePath(relativePath)}`
}

async function serve({ id, method, target, headers }: FileServerRequest): Promise<void> {
  const server = OrcaFileServer
  if (!server) {
    return
  }
  let answered = false
  const head = (status: number, fields: Record<string, string>) => {
    answered = true
    return server.head(id, status, { 'Cache-Control': 'no-store', ...fields })
  }
  const refuse = (status: number) => head(status, { 'Content-Length': '0' })
  try {
    if (method !== 'GET' && method !== 'HEAD') {
      return void (await refuse(400))
    }
    // The shell WebView proxies its requests and cannot set Host, so it sends the token in a header.
    const token = tokenFromHost(headers.host) ?? tokenFromHeader(headers['x-orca-file-token'])
    const scope = token === null ? undefined : scopes.get(token)
    if (!scope) {
      return void (await refuse(403))
    }
    const client = scope.readClient()
    if (!client) {
      return void (await refuse(502))
    }
    const rpc = scope.executionHost
      ? scopeRpcClientToExecutionHost(client, scope.executionHost)
      : client
    const root = scope.worktreeId ? await rootOf(scope.worktreeId, scope.executionHost, rpc) : null
    const resolved = resolveFileTarget(target, root)
    if (!resolved) {
      return void (await refuse(404))
    }
    const assetType = resolved.kind === 'absolute' ? fileServerContentType(resolved.path) : null
    if (resolved.kind === 'absolute' && assetType && scope.worktreeId) {
      const asset = { worktree: `id:${scope.worktreeId}`, path: resolved.path }
      const first = await readPageAsset(rpc, asset, 0)
      if (first) {
        const sent = await head(200, {
          'Content-Type': assetType,
          'X-Content-Type-Options': 'nosniff',
          'Content-Length': String(first.size)
        })
        if (sent && method === 'GET' && (await server.write(id, first.contentBase64))) {
          for (let offset = first.bytesRead; offset < first.size;) {
            const chunk = await readPageAsset(rpc, asset, offset)
            if (!chunk || chunk.bytesRead === 0 || !(await server.write(id, chunk.contentBase64))) {
              break
            }
            offset += chunk.bytesRead
          }
        }
        return
      }
    }
    // Not in an allowlisted host folder: the path may still name a workspace folder like /Users/...
    const relativePath =
      resolved.kind === 'workspace' ? resolved.relativePath : resolved.path.slice(1)
    const contentType = fileServerContentType(relativePath)
    if (!contentType) {
      return void (await refuse(403))
    }
    if (
      scope.attachmentDir &&
      (await serveAttachmentResponse({
        rpc,
        attachmentDir: scope.attachmentDir,
        relativePath,
        method,
        rangeHeader: headers.range,
        contentType,
        htmlMaxBytes: HTML_REWRITE_MAX_BYTES,
        head,
        write: (base64) => server.write(id, base64)
      }))
    ) {
      return
    }
    if (!scope.worktreeId) {
      return void (await refuse(404))
    }
    const params = { worktree: `id:${scope.worktreeId}`, relativePath }
    const statReply = await statRead.request(rpc, params, RPC_OPTIONS)
    const stat = statReply.ok ? statRead.interpret(statReply) : null
    if (!stat || stat.isDirectory) {
      return void (await refuse(404))
    }
    const fields = { 'Content-Type': contentType, 'X-Content-Type-Options': 'nosniff' }
    if (isHtmlPath(relativePath) && stat.size <= HTML_REWRITE_MAX_BYTES) {
      const page = Buffer.concat(await readChunks(rpc, params, 0, stat.size))
      const body = Buffer.from(withMobileViewport(page.toString('utf8')), 'utf8')
      const sent = await head(200, { ...fields, 'Content-Length': String(body.byteLength) })
      if (sent && method === 'GET') {
        await server.write(id, body.toString('base64'))
      }
      return
    }
    const range = parseByteRange(headers.range, stat.size)
    if (range === 'unsatisfiable') {
      return void (await head(416, {
        'Content-Range': `bytes */${stat.size}`,
        'Content-Length': '0'
      }))
    }
    const start = range?.start ?? 0
    const end = range?.end ?? stat.size - 1
    const sent = await head(range ? 206 : 200, {
      ...fields,
      'Accept-Ranges': 'bytes',
      'Content-Length': String(Math.max(0, end - start + 1)),
      ...(range ? { 'Content-Range': `bytes ${start}-${end}/${stat.size}` } : {})
    })
    if (sent && method === 'GET') {
      await streamChunks(rpc, params, start, end + 1, (base64) => server.write(id, base64))
    }
  } catch (error) {
    console.warn('[file-server] request failed', error)
    if (!answered) {
      await refuse(502).catch(() => false)
    }
  } finally {
    server.end(id)
  }
}

function readPageAsset(rpc: RpcClient, asset: { worktree: string; path: string }, offset: number) {
  return pageAssetRead
    .request(rpc, { ...asset, offset, length: MOBILE_MEDIA_CHUNK_BYTES }, RPC_OPTIONS)
    .then((reply) => (reply.ok ? pageAssetRead.interpret(reply) : null))
    .catch(() => null)
}

function rootOf(
  worktreeId: string,
  executionHost: `runtime:${string}` | undefined,
  rpc: RpcClient
): Promise<string | null> {
  const key = `${executionHost ?? ''}\n${worktreeId}`
  let root = roots.get(key)
  if (!root) {
    root = workspaceRootRead
      .request(rpc, { worktree: `id:${worktreeId}`, query: '', limit: 1 }, RPC_OPTIONS)
      .then((reply) => {
        const outcome = workspaceRootRead.interpret(reply)
        return outcome.accepted ? outcome.value.rootPath : null
      })
      .catch(() => null)
    roots.set(key, root)
    // A failed lookup is retried by the next request instead of sticking.
    void root.then((value) => value === null && roots.delete(key))
  }
  return root
}

type ChunkParams = { worktree: string; relativePath: string }

function readChunk(rpc: RpcClient, params: ChunkParams, offset: number, to: number) {
  const length = Math.min(MOBILE_MEDIA_CHUNK_BYTES, to - offset)
  return chunkRead
    .request(rpc, { ...params, offset, length }, RPC_OPTIONS)
    .then((reply) => chunkRead.interpret(reply))
}

async function readChunks(rpc: RpcClient, params: ChunkParams, from: number, to: number) {
  const parts: Buffer[] = []
  await streamChunks(rpc, params, from, to, async (base64) => {
    parts.push(Buffer.from(base64, 'base64'))
    return true
  })
  return parts
}

/** Read [from, to) in RPC-sized chunks, fetching the next one while the current one is written. */
async function streamChunks(
  rpc: RpcClient,
  params: ChunkParams,
  from: number,
  to: number,
  write: (base64: string) => Promise<boolean>
): Promise<void> {
  let offset = from
  let next = offset < to ? readChunk(rpc, params, offset, to) : null
  while (next) {
    const chunk = await next
    if (chunk.bytesRead === 0) {
      throw new Error('the file got shorter while it was being sent')
    }
    offset += chunk.bytesRead
    next = offset < to ? readChunk(rpc, params, offset, to) : null
    if (!(await write(chunk.contentBase64))) {
      // The reader left (a seek or a closed viewer); drop the read already in flight.
      next?.catch(() => {})
      return
    }
  }
}
