// The outputs as a timeline of the steps that made them, newest first, a day heading over
// each day's steps. Each step is its comment's first sentence on a rail like the Activity's, its outputs
// under it; documents only a step's commit added fold under it.
import { useState } from 'react'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import {
  botItemOutputStepKey,
  type BotItemOutputGroup
} from '../../../../../../shared/bots/bot-item-outputs'
import { BotItemOutputRow, botItemOutputStepText } from './BotItemOutputRow'
import type { BotItemOutputOpen } from './use-bot-item-output-open'
import {
  botItemOutputDayKey,
  formatBotItemOutputClock,
  formatBotItemOutputDay
} from './bot-item-output-time'

/** Steps shown before "Show earlier steps". */
const STEPS = 4

type Day = { key: string; at: number | null; groups: BotItemOutputGroup[] }

function stepAt(group: BotItemOutputGroup): number | null {
  return group.step.kind === 'unknown' ? null : group.step.at
}

function byDay(groups: readonly BotItemOutputGroup[]): Day[] {
  const days: Day[] = []
  for (const group of groups) {
    const at = stepAt(group)
    const key = at === null ? 'unknown' : botItemOutputDayKey(at)
    const day = days.at(-1)
    if (day?.key === key) {
      day.groups.push(group)
    } else {
      days.push({ key, at, groups: [group] })
    }
  }
  return days
}

export function BotItemOutputsTimeline({
  groups,
  onOpen
}: {
  groups: readonly BotItemOutputGroup[]
  onOpen?: BotItemOutputOpen
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const [all, setAll] = useState(false)
  const [extrasOpen, setExtrasOpen] = useState<ReadonlySet<string>>(new Set())
  // Steps whose only outputs a commit added wait behind the list's last button.
  const [commitOnly, setCommitOnly] = useState(false)
  const hasMain = (group: BotItemOutputGroup): boolean =>
    group.outputs.some((output) => !output.extra)
  const main = groups.filter((group) => commitOnly || hasMain(group))
  const commitOnlySteps = groups.length - groups.filter(hasMain).length
  const shown = all ? main : main.slice(0, STEPS)
  const hidden = main.length - shown.length
  return (
    <div className="flex flex-col">
      {byDay(shown).map((day) => (
        <section key={day.key} className="flex flex-col">
          <h4 className="flex items-center gap-2 pt-1.5 pb-1 text-2xs font-medium text-muted-foreground">
            <span className="shrink-0">
              {day.at === null
                ? t('bots.items.outputs.day.unknown', 'Time unknown')
                : formatBotItemOutputDay(day.at, locale)}
            </span>
            <span aria-hidden className="h-px flex-1 bg-border/70" />
          </h4>
          <ol className="flex flex-col">
            {day.groups.map((group, index) => {
              const at = stepAt(group)
              const key = botItemOutputStepKey(group.step)
              const rows = group.outputs.filter((output) => !output.extra)
              const extras = group.outputs.filter((output) => output.extra)
              const open = extrasOpen.has(key)
              const last = index === day.groups.length - 1
              return (
                <li key={key} className="relative pb-2 pl-5">
                  {last ? null : (
                    <span
                      aria-hidden
                      className="absolute top-3 bottom-0 left-[6.5px] w-px bg-border"
                    />
                  )}
                  <span
                    aria-hidden
                    className="absolute top-[5.5px] left-[3.5px] size-[7px] rounded-full bg-muted-foreground/55 ring-[3px] ring-[var(--bot-item-surface,var(--sidebar))]"
                  />
                  <div
                    className="flex min-w-0 items-baseline gap-2 text-xs leading-[18px]"
                    title={botItemOutputStepText(group.step, t)}
                  >
                    {at !== null ? (
                      <time className="shrink-0 text-muted-foreground tabular-nums">
                        {formatBotItemOutputClock(at, locale)}
                      </time>
                    ) : null}
                    <span className="min-w-0 truncate text-foreground/85">
                      {botItemOutputStepText(group.step, t)}
                    </span>
                  </div>
                  <div className="mt-0.5 -ml-1.5 flex flex-col">
                    {rows.map((output) => (
                      <BotItemOutputRow
                        key={output.key}
                        output={output}
                        stepAt={at}
                        onOpen={onOpen}
                      />
                    ))}
                    {extras.length > 0 && open
                      ? extras.map((output) => (
                          <BotItemOutputRow
                            key={output.key}
                            output={output}
                            stepAt={at}
                            onOpen={onOpen}
                          />
                        ))
                      : null}
                  </div>
                  {extras.length > 0 ? (
                    <button
                      type="button"
                      className="mt-0.5 rounded-sm text-2xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
                      onClick={() =>
                        setExtrasOpen((prev) => {
                          const next = new Set(prev)
                          if (open) {
                            next.delete(key)
                          } else {
                            next.add(key)
                          }
                          return next
                        })
                      }
                    >
                      {open
                        ? t('bots.items.outputs.extras.hide', 'Hide the commit’s other documents')
                        : t(
                            'bots.items.outputs.extras.show',
                            '{{count}} more documents its commit added',
                            { count: extras.length }
                          )}
                    </button>
                  ) : null}
                </li>
              )
            })}
          </ol>
        </section>
      ))}
      {hidden > 0 ? (
        <button
          type="button"
          className="mt-0.5 self-start rounded-sm pl-5 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          onClick={() => setAll(true)}
        >
          {t('bots.items.outputs.showEarlier', 'Show {{count}} earlier steps', { count: hidden })}
        </button>
      ) : null}
      {(hidden === 0 || all) && commitOnlySteps > 0 && !commitOnly ? (
        <button
          type="button"
          className="mt-0.5 self-start rounded-sm pl-5 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          onClick={() => setCommitOnly(true)}
        >
          {t(
            'bots.items.outputs.showCommitOnly',
            'Show {{count}} steps with only documents their commits added',
            { count: commitOnlySteps }
          )}
        </button>
      ) : null}
    </div>
  )
}
