import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('expo-router', () => ({}))
vi.mock('../transport/connection/host-client-hooks', () => ({}))
const read = vi.hoisted(() => ({ request: vi.fn(), interpret: vi.fn() }))
vi.mock('../files/mobile-file-preview-operations', () => ({ filePreviewTextRead: read }))

import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import {
  presentHtmlPage,
  setHtmlPagePresenter,
  shownHtmlPage,
  type HtmlPage
} from './native-html-page'
import { createNativeHtmlViewer } from './native-html-view'

const params = { worktreeId: 'wt', relativePath: 'research/plan.packed.html' }
const client = {} as RpcClient

describe('native HTML viewer server (fork)', () => {
  let screens: (HtmlPage | null)[]
  beforeEach(() => {
    screens = []
    setHtmlPagePresenter((page) => screens.push(page))
    read.interpret.mockImplementation((value: unknown) => ({ accepted: true, value }))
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
    answer({ content: '<p>ok</p>', truncated: false })
    await first

    expect(read.request).toHaveBeenCalledTimes(1)
    expect(screens.map((page) => page?.status)).toEqual(['loading', 'ready'])
    expect(shownHtmlPage()).toMatchObject({
      status: 'ready',
      html: '<p>ok</p>',
      title: 'plan.packed.html'
    })
  })

  it('shows the reason in the viewer instead of failing silently', async () => {
    read.request.mockResolvedValue({ content: '', truncated: true })
    const viewer = createNativeHtmlViewer(
      () => client,
      () => true
    )
    await expect(viewer.serve(params)).rejects.toThrow(/larger than the desktop sends/)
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
    answer({ content: '<p>late</p>', truncated: false })
    await closedEarly
    expect(shownHtmlPage()).toBeNull()

    read.request.mockReturnValue(new Promise(() => {}))
    void viewer.serve(params)
    viewer.dispose()
    expect(shownHtmlPage()).toBeNull()
  })
})
