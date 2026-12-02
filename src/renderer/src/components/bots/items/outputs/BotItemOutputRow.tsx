// One output: its kind's tinted tile (or the picture itself), name, and one line of kind, versions and
// last change. Hover or focus shows where it is and which step made it; a click opens it in Orca.
import { Paperclip } from 'lucide-react'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { getTaskPageGitHubWorkItemStateLabel } from '@/components/task-page/github/listing/task-page-github-work-item-status'
import type {
  BotItemOutput,
  BotItemOutputSource,
  BotItemOutputStep
} from '../../../../../../shared/bots/bot-item-outputs'
import {
  BOT_ITEM_OUTPUT_LOOK,
  BOT_ITEM_OUTPUT_PR_LOOK,
  botItemOutputKindName
} from './bot-item-output-look'
import { formatBotItemOutputTime } from './bot-item-output-time'
import type { BotItemOutputOpen } from './use-bot-item-output-open'
import { useBotItemOutputThumbnail } from './use-bot-item-output-thumbnail'

export function botItemOutputSourceName(source: BotItemOutputSource, t: Translate): string {
  switch (source) {
    case 'comment':
      return t('bots.items.outputs.source.comment', 'Comment attachment')
    case 'link':
      return t('bots.items.outputs.source.link', 'Links')
    case 'commit':
      return t('bots.items.outputs.source.commit', 'Commit')
    case 'mention':
      return t('bots.items.outputs.source.mention', 'Named in a comment')
    case 'report':
      return t('bots.items.outputs.source.report', 'Worker report')
  }
}

export function BotItemOutputTile({
  output,
  thumbnail,
  className
}: {
  output: BotItemOutput
  thumbnail: string | undefined
  className?: string
}): React.JSX.Element {
  const look = BOT_ITEM_OUTPUT_LOOK[output.kind]
  if (thumbnail) {
    return (
      <img
        src={thumbnail}
        alt=""
        className={cn(
          'h-7 w-10 shrink-0 rounded-[5px] object-cover object-left-top ring-1 ring-border',
          className
        )}
      />
    )
  }
  const pr = output.pr?.state ? BOT_ITEM_OUTPUT_PR_LOOK[output.pr.state] : null
  const Icon = pr?.icon ?? look.icon
  return (
    <span
      className={cn(
        'flex size-7 shrink-0 items-center justify-center rounded-md',
        pr?.tile ?? look.tile,
        className
      )}
    >
      <Icon className="size-3.5" />
    </span>
  )
}

/** Kind, versions and the last change when it came later than the step. */
function useMetaLine(output: BotItemOutput, stepAt: number | null): string[] {
  const t = useTranslate()
  const locale = useIntlLocale()
  const parts = [botItemOutputKindName(output.kind, t)]
  if (output.pr?.state) {
    parts.push(getTaskPageGitHubWorkItemStateLabel({ type: 'pr', state: output.pr.state }, t))
  }
  if (output.commits.length > 1) {
    parts.push(
      t('bots.items.outputs.versions', '{{count}} versions', { count: output.commits.length })
    )
  }
  const updated = output.updatedAt
  if (updated !== null && (stepAt === null || Math.abs(updated - stepAt) > 10 * 60_000)) {
    parts.push(
      t('bots.items.outputs.changedAt', 'changed {{when}}', {
        when: formatBotItemOutputTime(updated, locale)
      })
    )
  }
  if (output.missing) {
    parts.push(t('bots.items.outputs.missing', 'file is gone'))
  }
  return parts
}

export function BotItemOutputRow({
  output,
  stepAt,
  onOpen
}: {
  output: BotItemOutput
  /** The step's time: a change no later than it is not repeated. */
  stepAt: number | null
  onOpen?: BotItemOutputOpen
}): React.JSX.Element {
  const meta = useMetaLine(output, stepAt)
  const thumbnail = useBotItemOutputThumbnail(output)
  return (
    <HoverCard openDelay={400} closeDelay={100}>
      <HoverCardTrigger asChild>
        <button
          type="button"
          disabled={output.missing}
          onClick={(event) => onOpen?.(output, event)}
          className="group/output flex w-full min-w-0 items-center gap-2.5 rounded-md px-1.5 py-1 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60 disabled:hover:bg-transparent"
        >
          <BotItemOutputTile output={output} thumbnail={thumbnail} />
          <span className="min-w-0 flex-1">
            <span
              className={cn(
                'block truncate text-[13px] leading-[18px] font-medium text-foreground',
                output.missing && 'line-through decoration-muted-foreground/60'
              )}
            >
              {output.title}
            </span>
            <span className="block truncate text-2xs leading-4 text-muted-foreground tabular-nums">
              {meta.join(' · ')}
            </span>
          </span>
        </button>
      </HoverCardTrigger>
      <HoverCardContent side="left" align="start" variant="workspace-details">
        <BotItemOutputDetails output={output} thumbnail={thumbnail} />
      </HoverCardContent>
    </HoverCard>
  )
}

export function botItemOutputStepText(step: BotItemOutputStep, t: Translate): string {
  switch (step.kind) {
    case 'comment':
    case 'worker':
      return step.text
    case 'commit':
      return t('bots.items.outputs.step.commit', 'Committed: {{subject}}', { subject: step.text })
    case 'modified':
      return t('bots.items.outputs.step.modified', 'Last changed')
    case 'linked':
      return t('bots.items.outputs.step.linked', 'Added to the links')
    case 'unknown':
      return t('bots.items.outputs.step.unknown', 'In the links')
  }
}

/** Where it is, the step that made it, each version (and which one an attachment copied), its sources. */
export function BotItemOutputDetails({
  output,
  thumbnail
}: {
  output: BotItemOutput
  thumbnail: string | undefined
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const step = output.step
  const stepAt = step.kind === 'unknown' ? null : step.at
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex min-w-0 items-start gap-2.5">
        <BotItemOutputTile output={output} thumbnail={undefined} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] leading-[18px] font-medium text-foreground">
            {output.title}
          </div>
          <div className="font-mono text-2xs leading-4 break-all text-muted-foreground">
            {output.path ?? output.url}
          </div>
        </div>
      </div>
      {thumbnail ? (
        <img
          src={thumbnail}
          alt=""
          className="max-h-40 w-full rounded-md object-cover object-left-top ring-1 ring-border"
        />
      ) : null}
      <dl className="grid grid-cols-[52px_minmax(0,1fr)] gap-x-2 gap-y-1.5 leading-4">
        <dt className="text-muted-foreground">{t('bots.items.outputs.details.step', 'Step')}</dt>
        <dd className="text-foreground">
          {stepAt !== null ? (
            <span className="mr-1.5 text-muted-foreground tabular-nums">
              {formatBotItemOutputTime(stepAt, locale)}
            </span>
          ) : null}
          {botItemOutputStepText(step, t)}
        </dd>
        {output.commits.length > 0 ? (
          <>
            <dt className="text-muted-foreground">
              {t('bots.items.outputs.details.versions', 'Versions')}
            </dt>
            <dd className="flex min-w-0 flex-col gap-1">
              {output.commits.slice(0, 5).map((commit) => {
                const copied = output.copies.filter((copy) => copy.commit?.hash === commit.hash)
                return (
                  <div key={commit.hash} className="flex min-w-0 flex-col">
                    <div className="flex min-w-0 items-baseline gap-1.5">
                      <span className="shrink-0 font-mono text-2xs text-muted-foreground">
                        {commit.hash.slice(0, 7)}
                      </span>
                      <span className="shrink-0 text-muted-foreground tabular-nums">
                        {formatBotItemOutputTime(commit.at, locale)}
                      </span>
                      <span className="min-w-0 truncate text-foreground" title={commit.subject}>
                        {commit.subject}
                      </span>
                    </div>
                    {copied.length > 0 ? (
                      <span className="flex items-center gap-1 pl-[52px] text-muted-foreground">
                        <Paperclip aria-hidden className="size-3" />
                        {t(
                          'bots.items.outputs.details.attachedThis',
                          'The comment attached this version'
                        )}
                      </span>
                    ) : null}
                  </div>
                )
              })}
              {output.commits.length > 5 ? (
                <span className="text-muted-foreground">
                  {t('bots.items.outputs.details.moreVersions', '{{count}} earlier versions', {
                    count: output.commits.length - 5
                  })}
                </span>
              ) : null}
            </dd>
          </>
        ) : null}
        <dt className="text-muted-foreground">
          {t('bots.items.outputs.details.sources', 'Found in')}
        </dt>
        <dd className="text-foreground">
          {output.sources.map((source) => botItemOutputSourceName(source, t)).join(' · ')}
        </dd>
      </dl>
    </div>
  )
}
