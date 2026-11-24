import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('expo-router', () => ({}))
vi.mock('../transport/connection/host-client-hooks', () => ({}))
const read = vi.hoisted(() => ({ request: vi.fn(), interpret: vi.fn() }))
vi.mock('../files/media/mobile-file-media-download', () => ({ statRead: read }))
const serverUrl = vi.hoisted(() => vi.fn())
vi.mock('./file-server/file-server', () => ({ fileServerUrl: serverUrl }))

import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import {
  presentHtmlPage,
  setHtmlPagePresenter,
  shownHtmlPage,
  type HtmlPage
} from './native-html-page'
import { createNativeHtmlViewer } from './native-html-view'

const params = { worktreeId: 'wt', relativePath: 'research/plan.packed.html' }
// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the viewer only checks the client is present; every read is stubbed.
const client = {} as RpcClient

describe('native HTML viewer server (fork)', () => {
  let screens: (HtmlPage | null)[]
  beforeEach(() => {
    screens = []
    setHtmlPagePresenter((page) => screens.push(page))
    read.interpret.mockImplementation((value: unknown) => value)
    serverUrl.mockResolvedValue(
      `http://${'ab'.repeat(16)}.localhost:4000/research/plan.packed.html`
    )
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

  it('carries the close callback and a source reader to the viewer', async () => {
    read.request.mockResolvedValue({ size: 10, isDirectory: false, mtime: 1 })
    const onClose = vi.fn()
    const viewer = createNativeHtmlViewer(
      () => client,
      () => true
    )
    await viewer.serve(params, onClose)
    const page = shownHtmlPage()
    expect(page).toMatchObject({ status: 'ready', onClose })
    expect(page?.status === 'ready' && typeof page.readSource).toBe('function')
  })

  it('shows the reason in the viewer instead of failing silently', async () => {
    read.request.mockRejectedValue(new Error('ENOENT: no such file'))
    const viewer = createNativeHtmlViewer(
      () => client,
      () => true
    )
    await expect(viewer.serve(params)).rejects.toThrow(/no such file/)
    expect(shownHtmlPage()).toMatchObject({ status: 'error' })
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
})
