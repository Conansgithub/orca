import { expect, it } from 'vitest'
import { makeTestBotItem } from './bot-item.test-fixture'
import type { BotItemEvent } from './bot-items'
import { collectBotItemOutputs, type BotItemOutputFacts } from './bot-item-outputs'
import { botItemOutputKind } from './bot-item-output-kind'

const bot = { kind: 'bot', botId: 'bot-a', chatId: 'chat-home' } as const
const att = (name: string) =>
  `/Users/o/Library/Application Support/orca/agent-session-attachments/21ea3a1c-bd1c-4427-8ab5-8f4133361bee/${name}`

it('puts each output under the step that made it, once, however often the item names it', () => {
  const design = '/w/app/docs/design/plan.md'
  const review = '/w/app/docs/tasks/review-1.md'
  const linkedOnly = '/w/app/docs/tasks/seg-REPORT.md'
  const v1 = { hash: 'a1'.repeat(20), at: 100, subject: 'design v1' }
  const v2 = { hash: 'b2'.repeat(20), at: 300, subject: 'design v2' }
  const seg = { hash: 'c3'.repeat(20), at: 500, subject: 'segment report' }
  const events: BotItemEvent[] = [
    // The design's attachment is the v1 copy; the comment also names v1's commit.
    {
      id: 'e1',
      kind: 'commented',
      actor: bot,
      data: { text: `Design is in (a1a1a1a).\n\n@"${att('plan.md')}"` },
      at: 110
    },
    {
      id: 'e2',
      kind: 'commented',
      actor: bot,
      data: { text: 'Segment done, commit c3c3c3c' },
      at: 510
    },
    {
      id: 'e3',
      kind: 'linked',
      actor: bot,
      data: { links: [`file:${design}`, `file:${linkedOnly}`] },
      at: 900
    }
  ]
  const facts: BotItemOutputFacts = {
    files: {
      [att('plan.md')]: { exists: true, copyOf: { path: design, commit: v1 } },
      [design]: { exists: true, realPath: design, commits: [v2, v1] },
      [linkedOnly]: { exists: true, realPath: linkedOnly, commits: [seg] },
      [review]: { exists: true, realPath: review, commits: [seg] }
    },
    mentions: {},
    commits: {
      a1a1a1a: { ...v1, added: [design] },
      c3c3c3c: { ...seg, added: [linkedOnly, review] }
    }
  }
  const groups = collectBotItemOutputs(makeTestBotItem(1), events, facts)
  const where = Object.fromEntries(
    groups.flatMap((group) =>
      group.outputs.map((output) => [
        output.title,
        {
          step: group.step.kind === 'comment' ? group.step.eventId : group.step.kind,
          extra: output.extra,
          at: output.at,
          copies: output.copies.length
        }
      ])
    )
  )
  expect(where).toEqual({
    'plan.md': { step: 'e1', extra: false, at: 100, copies: 1 },
    'seg-REPORT.md': { step: 'e2', extra: false, at: 500, copies: 0 },
    'review-1.md': { step: 'e2', extra: true, at: 500, copies: 0 }
  })
  // Newest step first.
  expect(groups.map((group) => (group.step.kind === 'comment' ? group.step.eventId : ''))).toEqual([
    'e2',
    'e1'
  ])
})

it('reads a kind from the extension and folders, not the name alone', () => {
  expect(
    [
      '/r/docs/design/step3-details.md',
      '/r/docs/tasks/step3-seg2-REPORT.md',
      '/r/docs/tasks/step3-handtest-2.md',
      '/r/evidence/step1/wiring-z_ssh_form.txt',
      '/r/evidence/headless/mcp-screenshot.png',
      '/r/research/159/report-18.html',
      '/r/src/reporter.ts'
    ].map(botItemOutputKind)
  ).toEqual(['design', 'report', 'handtest', 'log', 'screenshot', 'report', 'other'])
})
