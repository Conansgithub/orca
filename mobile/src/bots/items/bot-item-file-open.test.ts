import { expect, it, vi } from 'vitest'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../src/shared/execution-host/execution-host'
import type { MobileFilePreviewHref } from '../../files/preview/mobile-file-preview-route'
import type { HtmlOpener } from '../../platform/html-opener'
import { openBotItemFile } from './bot-item-file-open'

const ATTACHMENT_HTML =
  '/Users/lonyon/.orca/agent-session-attachments/11111111-2222-3333-4444-555555555555/plan.packed.html'
const ATTACHMENT_MD =
  '/Users/lonyon/.orca/agent-session-attachments/11111111-2222-3333-4444-555555555555/notes.md'

function open(
  path: string,
  executionHost?: MobileFilePreviewHref['params']['executionHost'],
  openHtml?: HtmlOpener | null
): { pushed: MobileFilePreviewHref[]; toasts: string[] } {
  const pushed: MobileFilePreviewHref[] = []
  const toasts: string[] = []
  openBotItemFile({
    path,
    router: { push: (href) => pushed.push(href) },
    hostId: 'host-1',
    executionHost,
    worktreeId: 'bot-home',
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the opener only calls t(key, fallback, vars).
    t: ((_key: string, fallback: string) => fallback) as never,
    toast: (message) => toasts.push(message),
    onRequestClose: () => {},
    openHtml
  })
  return { pushed, toasts }
}

it('opens notes.md at its line and forwards executionHost only for relayed servers', () => {
  const relayed = open('notes.md:12', 'runtime:studio')
  expect(relayed.toasts).toEqual([])
  expect(relayed.pushed.map((href) => href.params)).toEqual([
    expect.objectContaining({
      hostId: 'host-1',
      executionHost: 'runtime:studio',
      relativePath: 'notes.md',
      name: 'notes.md',
      line: '12'
    })
  ])

  const local = open('notes.md:12', LOCAL_EXECUTION_HOST_ID)
  expect(local.pushed[0]?.params.executionHost).toBeUndefined()
})

it('opens Windows-separated links in the folder and refuses drive and UNC paths', () => {
  const dotted = open('.\\notes.md')
  expect(dotted.toasts).toEqual([])
  expect(dotted.pushed[0]?.params).toMatchObject({ relativePath: 'notes.md', name: 'notes.md' })

  const nested = open('docs\\plan.md')
  expect(nested.pushed[0]?.params).toMatchObject({ relativePath: 'docs\\plan.md', name: 'plan.md' })

  for (const outside of [
    'C:\\bots\\home\\notes.md',
    'c:/bots/notes.md',
    '\\\\srv\\share\\a.md',
    '\\notes.md'
  ]) {
    const refused = open(outside)
    expect(refused.pushed).toEqual([])
    expect(refused.toasts).toEqual(["{{path}} isn't in this bot's folder"])
  }

  // A POSIX name with a colon is not a drive path.
  expect(open('a:b.md').pushed[0]?.params).toMatchObject({ relativePath: 'a:b.md' })
})

it('opens HTML item links and chat attachments straight in the full viewer and keeps outside files refused', async () => {
  const opened: unknown[] = []
  const openHtml: HtmlOpener = vi.fn(async (file) => {
    opened.push(file)
  })

  // Comment attachment HTML opens with attachmentPath + bot worktreeId (and relayed host when present).
  const attachment = open(ATTACHMENT_HTML, 'runtime:studio', openHtml)
  expect(attachment.pushed).toEqual([])
  expect(attachment.toasts).toEqual([])
  expect(opened).toEqual([
    { attachmentPath: ATTACHMENT_HTML, worktreeId: 'bot-home', executionHost: 'runtime:studio' }
  ])

  // Non-HTML attachments keep the preview route untouched.
  const mdAttachment = open(ATTACHMENT_MD, undefined, openHtml)
  expect(mdAttachment.pushed[0]?.params).toMatchObject({
    source: 'chatAttachment',
    absolutePath: ATTACHMENT_MD
  })

  // Bot-folder HTML links open directly; Windows separators normalize for the loopback file server.
  const folderHtml = open('docs\\plan.packed.html', LOCAL_EXECUTION_HOST_ID, openHtml)
  expect(folderHtml.pushed).toEqual([])
  expect(opened.at(-1)).toEqual({ worktreeId: 'bot-home', relativePath: 'docs/plan.packed.html' })

  // Line-targeted HTML links still open source preview.
  const htmlWithLine = open('docs/plan.html:42', undefined, openHtml)
  expect(htmlWithLine.pushed[0]?.params).toMatchObject({
    relativePath: 'docs/plan.html',
    line: '42'
  })

  // HTML outside the bot folder stays refused with a toast.
  for (const outside of ['../escape.html', '/etc/page.html', 'C:\\page.html']) {
    const refused = open(outside, undefined, openHtml)
    expect(refused.pushed).toEqual([])
    expect(refused.toasts).toEqual(["{{path}} isn't in this bot's folder"])
  }

  // When an older shell refuses attachmentPath, fall back to the preview route cleanly.
  const rejecting: HtmlOpener = vi.fn(async () => {
    throw new Error('native_verb_params')
  })
  const fallback = open(ATTACHMENT_HTML, undefined, rejecting)
  await Promise.resolve()
  await Promise.resolve()
  expect(fallback.pushed[0]?.params).toMatchObject({
    source: 'chatAttachment',
    absolutePath: ATTACHMENT_HTML
  })
})
