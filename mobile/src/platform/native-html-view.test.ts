import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('expo-router', () => ({}))
vi.mock('../transport/connection/host-client-hooks', () => ({}))
const read = vi.hoisted(() => ({ request: vi.fn(), interpret: vi.fn() }))
vi.mock('../files/media/mobile-file-media-download', () => ({ statRead: read }))
const serverUrl = vi.hoisted(() => vi.fn())
vi.mock('./file-server/file-server', () => ({ fileServerUrl: serverUrl }))
const attachmentReader = vi.hoisted(() => vi.fn())
vi.mock('../files/attachments/mobile-chat-attachment-read', () => ({
  createMobileChatAttachmentReader: () => attachmentReader
}))
const attachmentText = vi.hoisted(() => vi.fn())
vi.mock('./file-server/file-server-attachment', () => ({
  readFullAttachmentText: attachmentText
}))
const htmlSharer = vi.hoisted(() => ({ share: vi.fn(), cancel: vi.fn() }))
vi.mock('./native-html-share', () => ({
  createNativeHtmlSharer: () => htmlSharer
}))

import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { htmlViewParamsSchema } from '../mobile-web-shell/bridge/native-capabilities/bridge-html-file-verbs'
import {
  presentHtmlPage,
  resolveHtmlBackAction,
  setHtmlPagePresenter,
  shownHtmlPage,
  type HtmlPage
} from './native-html-page'
import { createNativeHtmlViewer } from './native-html-view'

const params = { worktreeId: 'wt', relativePath: 'research/plan.packed.html' }
const attachmentPath =
  '/Users/lonyon/.orca/agent-session-attachments/11111111-2222-3333-4444-555555555555/plan.packed.html'
// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the viewer only checks the client is present; every read is stubbed.
const client = {} as RpcClient

describe('native HTML viewer server (fork)', () => {
  let screens: (HtmlPage | null)[]
  beforeEach(() => {
    screens = []
    vi.clearAllMocks()
    setHtmlPagePresenter((page) => screens.push(page))
    read.interpret.mockImplementation((value: unknown) => value)
    serverUrl.mockResolvedValue(
      `http://${'ab'.repeat(16)}.localhost:4000/research/plan.packed.html`
    )
    attachmentReader.mockResolvedValue({
      size: 64,
      snapshot: 'snap-1',
      contentBase64: 'PA==',
      bytesRead: 1,
      eof: false
    })
    attachmentText.mockResolvedValue('<h1>Plan</h1>')
    htmlSharer.share.mockResolvedValue(undefined)
  })
  afterEach(() => setHtmlPagePresenter(null))

  it('shows loading at once, then the page; a second open of the same file is a no-op', async () => {
    let answer: (value: unknown) => void = () => {}
    read.request.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const viewer = createNativeHtmlViewer(
      () => client,
      () => true
    )

    const first = viewer.serve(params)
    expect(shownHtmlPage()?.status).toBe('loading')
    await viewer.serve(params)
    answer({ size: 690 * 1024, isDirectory: false, mtime: 1 })
    await first

    expect(read.request).toHaveBeenCalledTimes(1)
    expect(screens.map((page) => page?.status)).toEqual(['loading', 'ready'])
    // No size cap any more: the viewer streams the file from the loopback server.
    expect(shownHtmlPage()).toMatchObject({
      status: 'ready',
      uri: expect.stringMatching(/\.localhost:4000\/research\/plan\.packed\.html$/),
      title: 'plan.packed.html'
    })
  })

  it('carries close, reload, share and source reader callbacks to the viewer', async () => {
    read.request.mockResolvedValue({ size: 10, isDirectory: false, mtime: 1 })
    const onClose = vi.fn()
    const viewer = createNativeHtmlViewer(
      () => client,
      () => true
    )
    await viewer.serve(params, onClose)
    const page = shownHtmlPage()
    expect(page?.status).toBe('ready')
    expect(page?.status === 'ready' && typeof page.readSource).toBe('function')
    expect(page?.status === 'ready' && typeof page.share).toBe('function')
    expect(typeof page?.reload).toBe('function')
    if (page?.status === 'ready') {
      await page.share?.()
      expect(htmlSharer.share).toHaveBeenCalledWith(params)
    }
    page?.onClose?.()
    expect(htmlSharer.cancel).toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('opens committed chat-attachment HTML with its upload dir and optional bot worktree fallback', async () => {
    serverUrl.mockResolvedValue(`http://${'cd'.repeat(16)}.localhost:4000/plan.packed.html`)
    const viewer = createNativeHtmlViewer(
      () => client,
      () => true
    )
    await viewer.serve({ attachmentPath, worktreeId: 'bot-home' })

    expect(attachmentReader).toHaveBeenCalledWith({ path: attachmentPath, offset: 0, length: 1 })
    expect(serverUrl).toHaveBeenCalledWith(
      expect.objectContaining({
        attachmentDir:
          '/Users/lonyon/.orca/agent-session-attachments/11111111-2222-3333-4444-555555555555',
        worktreeId: 'bot-home'
      }),
      'plan.packed.html'
    )
    const page = shownHtmlPage()
    expect(page).toMatchObject({ status: 'ready', title: 'plan.packed.html' })
    if (page?.status === 'ready') {
      await expect(page.readSource()).resolves.toBe('<h1>Plan</h1>')
      await page.share?.()
      expect(htmlSharer.share).toHaveBeenCalledWith({ attachmentPath })
    }
  })

  it('rejects non-attachment absolute paths and non-HTML files in native.html.view params', () => {
    expect(htmlViewParamsSchema.safeParse({ attachmentPath: '/etc/passwd.html' }).success).toBe(
      false
    )
    expect(
      htmlViewParamsSchema.safeParse({
        attachmentPath:
          '/Users/lonyon/.orca/agent-session-attachments/11111111-2222-3333-4444-555555555555/notes.txt'
      }).success
    ).toBe(false)
    expect(htmlViewParamsSchema.safeParse({ attachmentPath }).success).toBe(true)
  })

  it('shows the reason in the viewer and lets reload recover after an error', async () => {
    read.request
      .mockRejectedValueOnce(new Error('ENOENT: no such file'))
      .mockResolvedValueOnce({ size: 10, isDirectory: false, mtime: 2 })
    const viewer = createNativeHtmlViewer(
      () => client,
      () => true
    )
    await expect(viewer.serve(params)).rejects.toThrow(/no such file/)
    const errored = shownHtmlPage()
    expect(errored).toMatchObject({ status: 'error' })

    errored?.reload?.()
    await vi.waitFor(() => expect(shownHtmlPage()?.status).toBe('ready'))
    expect(read.request).toHaveBeenCalledTimes(2)
  })

  it('does not reopen a viewer the user closed while it loaded; leaving the screen closes a spinner', async () => {
    let answer: (value: unknown) => void = () => {}
    read.request.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const viewer = createNativeHtmlViewer(
      () => client,
      () => true
    )
    const closedEarly = viewer.serve(params)
    presentHtmlPage(null)
    answer({ size: 10, isDirectory: false, mtime: 1 })
    await closedEarly
    expect(shownHtmlPage()).toBeNull()

    read.request.mockReturnValue(new Promise(() => {}))
    void viewer.serve(params)
    viewer.dispose()
    expect(shownHtmlPage()).toBeNull()
  })

  it('prioritizes menu close, then web history back, then closing the viewer on hardware Back', () => {
    expect(resolveHtmlBackAction({ menuOpen: true, mode: 'page', canWebGoBack: true })).toBe(
      'close-menu'
    )
    expect(resolveHtmlBackAction({ menuOpen: false, mode: 'page', canWebGoBack: true })).toBe(
      'web-back'
    )
    expect(resolveHtmlBackAction({ menuOpen: false, mode: 'static', canWebGoBack: true })).toBe(
      'web-back'
    )
    expect(resolveHtmlBackAction({ menuOpen: false, mode: 'source', canWebGoBack: true })).toBe(
      'close-viewer'
    )
    expect(resolveHtmlBackAction({ menuOpen: false, mode: 'page', canWebGoBack: false })).toBe(
      'close-viewer'
    )
  })
})
