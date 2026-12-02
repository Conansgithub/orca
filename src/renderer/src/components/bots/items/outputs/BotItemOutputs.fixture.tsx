import { defineFixture } from '../../../../component-fixtures/component-fixture'
import type {
  BotItemOutput,
  BotItemOutputGroup,
  BotItemOutputStep
} from '../../../../../../shared/bots/bot-item-outputs'
import { BotItemOutputsBar } from './BotItemOutputs'

const DAY = Date.parse('2026-11-30T15:00:00')
const step = (at: number, text: string): BotItemOutputStep => ({
  kind: 'comment',
  eventId: `e${at}`,
  at,
  text
})

function output(
  key: string,
  fields: Partial<BotItemOutput> & Pick<BotItemOutput, 'kind' | 'title' | 'step'>
): BotItemOutput {
  return {
    key,
    path: `/work/app/docs/${fields.title}`,
    url: null,
    at: 'at' in fields.step ? fields.step.at : null,
    updatedAt: null,
    commits: [],
    dirty: false,
    copies: [],
    sources: ['comment'],
    missing: false,
    pr: null,
    extra: false,
    ...fields
  }
}

const shipped = step(DAY + 8 * 3_600_000, 'Part two is done, committed in ca922ca')
const tried = step(DAY, 'The headless trial took an hour (report attached)')
const designed = step(DAY - 5 * 86_400_000, 'Design is in, branch app-step3')
const groups: BotItemOutputGroup[] = [
  {
    step: shipped,
    outputs: [
      output('a', { kind: 'report', title: 'seg2-REPORT.md', step: shipped, commits: [] }),
      output('b', { kind: 'handtest', title: 'handtest-2.md', step: shipped }),
      output('c', {
        kind: 'pr',
        title: 'Terminal: SSH hosts',
        step: shipped,
        path: null,
        url: 'https://github.com/acme/app/pull/42',
        pr: { state: 'merged', checks: 'success' },
        sources: ['report']
      }),
      output('d', { kind: 'report', title: 'review-1.md', step: shipped, extra: true })
    ]
  },
  {
    step: tried,
    outputs: [
      output('e', { kind: 'report', title: 'headless-trial.md', step: tried }),
      output('f', { kind: 'screenshot', title: 'mcp-screenshot.png', step: tried }),
      output('g', { kind: 'log', title: 'round1-plain.txt', step: tried, missing: true })
    ]
  },
  {
    step: designed,
    outputs: [
      output('h', {
        kind: 'design',
        title: 'design.md',
        step: designed,
        updatedAt: DAY + 3 * 3_600_000,
        commits: [3, 2, 1, 0].map((n) => ({
          hash: `${n}`.repeat(40),
          at: designed.kind === 'comment' ? designed.at + n * 86_400_000 : 0,
          subject: `Design, version ${n + 1}`
        }))
      }),
      output('i', {
        kind: 'link',
        title: 'linear.app/acme/issue/APP-7',
        step: designed,
        path: null,
        url: 'https://linear.app/acme/issue/APP-7',
        sources: ['link']
      })
    ]
  }
]

function Header({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="bg-[var(--bot-item-surface,var(--sidebar))] px-5 py-2 [container-type:size] h-[640px]">
      {children}
    </div>
  )
}

const openOutputs = (open: boolean) => () => {
  window.localStorage.setItem('orca.bots.itemOutputsOpen', open ? '1' : '0')
}

export const folded = defineFixture({
  width: 380,
  setup: openOutputs(false),
  render: () => (
    <Header>
      <BotItemOutputsBar groups={groups} />
    </Header>
  )
})

export const open = defineFixture({
  width: 380,
  setup: openOutputs(true),
  render: () => (
    <Header>
      <BotItemOutputsBar groups={groups} />
    </Header>
  )
})
