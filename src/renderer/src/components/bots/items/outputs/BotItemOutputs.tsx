// The item's outputs, in its frozen header under the links: one line naming how many of each kind,
// which opens the outputs in place. Open, they scroll on their own under a cap, so the Activity, which
// the item opens at its end, keeps its place. Folded until the owner opens it once; then open on every item.
import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../../../shared/bot-types'
import type { BotItem } from '../../../../../../shared/bots/bot-items'
import type { BotItemOutputGroup } from '../../../../../../shared/bots/bot-item-outputs'
import { BOT_ITEM_OUTPUT_KINDS } from '../../../../../../shared/bots/bot-item-output-kind'
import { BotFoldChevron } from '../../BotFoldChevron'
import { BOT_ITEM_OUTPUT_LOOK, botItemOutputKindName } from './bot-item-output-look'
import { BotItemOutputsTimeline } from './BotItemOutputsTimeline'
import { useBotItemOutputOpen } from './use-bot-item-output-open'
import { useBotItemOutputs } from './use-bot-item-outputs'

const OPEN_KEY = 'orca.bots.itemOutputsOpen'

function readOpen(): boolean {
  try {
    return window.localStorage.getItem(OPEN_KEY) === '1'
  } catch {
    return false
  }
}

function saveOpen(open: boolean): void {
  try {
    window.localStorage.setItem(OPEN_KEY, open ? '1' : '0')
  } catch {
    // Storage refused: the choice lasts until the item closes.
  }
}

export function BotItemOutputs({
  bot,
  item
}: {
  bot: Bot
  item: BotItem
}): React.JSX.Element | null {
  const groups = useBotItemOutputs(bot, item)
  if (!groups || groups.length === 0) {
    return null
  }
  return <BotItemOutputsBar groups={groups} />
}

export function BotItemOutputsBar({
  groups
}: {
  groups: readonly BotItemOutputGroup[]
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(readOpen)
  const { onOpen, viewer } = useBotItemOutputOpen()
  const outputs = groups.flatMap((group) => group.outputs).filter((output) => !output.extra)
  const kinds = BOT_ITEM_OUTPUT_KINDS.filter((kind) =>
    outputs.some((output) => output.kind === kind)
  )
  return (
    <section className="flex min-w-0 flex-col">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          saveOpen(!open)
          setOpen(!open)
        }}
        className="group/outputs -mx-1.5 flex h-6 min-w-0 items-center gap-1.5 rounded-md px-1.5 text-xs text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <BotFoldChevron open={open} className="size-3.5 group-hover/outputs:text-foreground" />
        <span className="shrink-0 font-medium text-foreground">
          {t('bots.items.outputs.title', 'Outputs')}
        </span>
        <span className="shrink-0 tabular-nums">{outputs.length}</span>
        <span className="flex min-w-0 flex-1 items-center justify-end gap-2.5 overflow-hidden text-2xs">
          {kinds.map((kind) => (
            <span key={kind} className="flex shrink-0 items-center gap-1">
              <span
                aria-hidden
                className={cn('size-1.5 rounded-full', BOT_ITEM_OUTPUT_LOOK[kind].dot)}
              />
              {botItemOutputKindName(kind, t)}
              <span className="tabular-nums">
                {outputs.filter((output) => output.kind === kind).length}
              </span>
            </span>
          ))}
        </span>
      </button>
      {open ? (
        <div className="scrollbar-sleek -mx-5 max-h-[min(48cqh,560px)] overflow-y-auto overscroll-contain px-5 pb-1">
          <BotItemOutputsTimeline groups={groups} onOpen={onOpen} />
        </div>
      ) : null}
      {viewer}
    </section>
  )
}
