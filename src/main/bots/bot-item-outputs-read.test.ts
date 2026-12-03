import { execFile, execFileSync } from 'node:child_process'
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  utimesSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { makeTestBotItem } from '../../shared/bots/bot-item.test-fixture'
import type { BotItemEvent } from '../../shared/bots/bot-items'
import { readBotItemOutputs, type BotItemOutputsGit } from './bot-item-outputs-read'

const git: BotItemOutputsGit = (args, cwd, stdin) =>
  new Promise((resolve, reject) => {
    const child = execFile('git', args, { cwd }, (error, stdout) =>
      error ? reject(error) : resolve(stdout)
    )
    if (stdin !== undefined) {
      child.stdin?.end(stdin)
    }
  })

let root = ''
afterEach(() => rmSync(root, { recursive: true, force: true }))

function commit(repo: string, message: string, at: string): string {
  const env = { ...process.env, GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at }
  const run = (...args: string[]): string =>
    execFileSync(
      'git',
      ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@t.invalid', ...args],
      {
        env,
        encoding: 'utf8'
      }
    ).trim()
  run('add', '-A')
  run('commit', '-q', '-m', message)
  return run('rev-parse', 'HEAD')
}

it('merges an attachment into the file it copies, keeps same-named files apart, and dates by commits', async () => {
  // Real paths: outputs are keyed by them, and macOS's temp folder is a symlink.
  root = realpathSync(mkdtempSync(join(tmpdir(), 'orca-item-outputs-')))
  const repo = join(root, 'repo')
  mkdirSync(join(repo, 'docs'), { recursive: true })
  mkdirSync(join(repo, 'other'), { recursive: true })
  execFileSync('git', ['init', '-q', repo])
  const report = join(repo, 'docs', 'seg-REPORT.md')
  writeFileSync(report, 'first version\n')
  const first = commit(repo, 'step one: the report', '2026-11-25T10:00:00Z')
  // The comment attaches a copy of the first version, from Orca's attachment store.
  const attachment = join(
    root,
    'agent-session-attachments',
    '21ea3a1c-bd1c-4427-8ab5-8f4133361bee',
    'seg-REPORT.md'
  )
  mkdirSync(join(attachment, '..'), { recursive: true })
  copyFileSync(report, attachment)
  writeFileSync(report, 'second version\n')
  writeFileSync(join(repo, 'other', 'seg-REPORT.md'), 'another report\n')
  commit(repo, 'step two', '2026-11-30T10:00:00Z')
  // A folder with no repo: dated by its modification time.
  const loose = join(root, 'loose', 'notes.md')
  mkdirSync(join(loose, '..'))
  writeFileSync(loose, 'notes\n')
  const looseModified = new Date('2026-12-01T09:00:00Z')
  utimesSync(loose, looseModified, looseModified)

  // Linked after every commit and edit above.
  const at = Date.parse('2026-12-02T00:00:00Z')
  const item = makeTestBotItem(31, {
    links: [
      { kind: 'file', ref: report },
      { kind: 'file', ref: join(repo, 'other', 'seg-REPORT.md') },
      { kind: 'file', ref: loose }
    ]
  })
  const events: BotItemEvent[] = [
    {
      id: 'e1',
      kind: 'commented',
      actor: { kind: 'bot', botId: 'bot-a', chatId: 'chat-home' },
      data: { text: `Step one is in (commit ${first.slice(0, 7)}).\n\n@"${attachment}"` },
      at: Date.parse('2026-11-25T10:05:00Z')
    },
    {
      id: 'e2',
      kind: 'linked',
      actor: { kind: 'bot', botId: 'bot-a', chatId: 'chat-home' },
      data: { links: item.links.map((link) => `file:${link.ref}`) },
      at
    }
  ]

  const outputs = (await readBotItemOutputs(git, item, events)).flatMap((group) =>
    group.outputs.map((output) => ({ ...output, step: group.step }))
  )

  const files = outputs.map((output) => output.path).sort()
  expect(files).toEqual([report, join(repo, 'other', 'seg-REPORT.md'), loose].sort())
  const merged = outputs.find((output) => output.path === report)!
  expect(merged.commits.map((each) => each.hash)).toHaveLength(2)
  expect(merged.copies.map((copy) => copy.commit?.hash)).toEqual([first])
  expect(merged.at).toBe(Date.parse('2026-11-25T10:00:00Z'))
  expect(merged.step).toMatchObject({ kind: 'comment', eventId: 'e1' })
  expect(merged.dirty).toBe(false)
  const other = outputs.find((output) => output.path === join(repo, 'other', 'seg-REPORT.md'))!
  expect(other.copies).toEqual([])
  expect(other.at).toBe(Date.parse('2026-11-30T10:00:00Z'))
  expect(other.step).toMatchObject({ kind: 'commit', text: 'step two' })
  const noRepo = outputs.find((output) => output.path === loose)!
  expect(noRepo.commits).toEqual([])
  expect(noRepo.updatedAt).toBe(looseModified.getTime())
  expect(noRepo.at).toBe(noRepo.updatedAt)
  expect(noRepo.step).toMatchObject({ kind: 'modified' })
})
