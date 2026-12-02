// Each output kind's icon, tint and name. Tints are 12-16% washes of one hue under an icon in that hue,
// so a row reads its kind at a glance and the list stays as quiet as the rest of the item.
import {
  File,
  FileText,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  GitPullRequestDraft,
  Image,
  Link2,
  ListChecks,
  PencilRuler,
  ScrollText,
  type LucideIcon
} from 'lucide-react'
import type { Translate } from '@/i18n/use-translate'
import type { BotItemOutputKind } from '../../../../../../shared/bots/bot-item-output-kind'

export const BOT_ITEM_OUTPUT_LOOK: Record<
  BotItemOutputKind,
  { icon: LucideIcon; tile: string; dot: string }
> = {
  design: {
    icon: PencilRuler,
    tile: 'bg-violet-500/12 text-violet-600 dark:bg-violet-400/16 dark:text-violet-300',
    dot: 'bg-violet-500 dark:bg-violet-400'
  },
  report: {
    icon: FileText,
    tile: 'bg-sky-500/12 text-sky-700 dark:bg-sky-400/16 dark:text-sky-300',
    dot: 'bg-sky-500 dark:bg-sky-400'
  },
  handtest: {
    icon: ListChecks,
    tile: 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/16 dark:text-emerald-300',
    dot: 'bg-emerald-500 dark:bg-emerald-400'
  },
  screenshot: {
    icon: Image,
    tile: 'bg-amber-500/14 text-amber-700 dark:bg-amber-400/16 dark:text-amber-300',
    dot: 'bg-amber-500 dark:bg-amber-400'
  },
  log: {
    icon: ScrollText,
    tile: 'bg-zinc-500/12 text-zinc-600 dark:bg-zinc-400/16 dark:text-zinc-300',
    dot: 'bg-zinc-500 dark:bg-zinc-400'
  },
  pr: {
    icon: GitPullRequest,
    tile: 'bg-foreground/[0.06] text-foreground',
    dot: 'bg-foreground/50'
  },
  link: {
    icon: Link2,
    tile: 'bg-foreground/[0.06] text-muted-foreground',
    dot: 'bg-foreground/30'
  },
  other: {
    icon: File,
    tile: 'bg-foreground/[0.06] text-muted-foreground',
    dot: 'bg-foreground/30'
  }
}

/** A PR's tile follows its state, in the hues GitHub and the task page use for it. */
export const BOT_ITEM_OUTPUT_PR_LOOK: Record<
  'open' | 'draft' | 'merged' | 'closed',
  { icon: LucideIcon; tile: string }
> = {
  open: {
    icon: GitPullRequest,
    tile: 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/16 dark:text-emerald-300'
  },
  draft: { icon: GitPullRequestDraft, tile: 'bg-foreground/[0.06] text-muted-foreground' },
  merged: {
    icon: GitMerge,
    tile: 'bg-violet-500/12 text-violet-600 dark:bg-violet-400/16 dark:text-violet-300'
  },
  closed: {
    icon: GitPullRequestClosed,
    tile: 'bg-rose-500/12 text-rose-600 dark:bg-rose-400/16 dark:text-rose-300'
  }
}

export function botItemOutputKindName(kind: BotItemOutputKind, t: Translate): string {
  switch (kind) {
    case 'design':
      return t('bots.items.outputs.kind.design', 'Design')
    case 'report':
      return t('bots.items.outputs.kind.report', 'Report')
    case 'handtest':
      return t('bots.items.outputs.kind.handtest', 'Hand test')
    case 'screenshot':
      return t('bots.items.outputs.kind.screenshot', 'Screenshot')
    case 'log':
      return t('bots.items.outputs.kind.log', 'Log')
    case 'pr':
      return t('bots.items.outputs.kind.pr', 'PR')
    case 'link':
      return t('bots.items.outputs.kind.link', 'Link')
    case 'other':
      return t('bots.items.outputs.kind.other', 'File')
  }
}
