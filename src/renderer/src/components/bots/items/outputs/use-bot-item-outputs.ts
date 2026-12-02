// An item's outputs, read on its bot's host. The last read of each item paints at once when it opens
// again, then a fresh read replaces it: on open, and on each new event (files and commits come with
// them). A host without the read (an older Orca) shows none.
import { useEffect, useState } from 'react'
import { callBotRpc, type BotRef } from '@/lib/bot-hosts'
import type { BotItem } from '../../../../../../shared/bots/bot-items'
import type { BotItemOutputGroup } from '../../../../../../shared/bots/bot-item-outputs'

export type BotItemOutputsRead = { lastEventId: string; groups: BotItemOutputGroup[] }

const READS_KEPT = 50
const reads = new Map<string, BotItemOutputsRead>()

function keyOf({ hostId, id }: BotRef, uid: string): string {
  return `${hostId}\0${id}\0${uid}`
}

/** Keeps an item's read, newest last, so the oldest goes first. */
export function keepBotItemOutputs(bot: BotRef, uid: string, read: BotItemOutputsRead): void {
  const key = keyOf(bot, uid)
  reads.delete(key)
  reads.set(key, read)
  const oldest = reads.keys().next().value
  if (reads.size > READS_KEPT && oldest !== undefined) {
    reads.delete(oldest)
  }
}

export function useBotItemOutputs(bot: BotRef, item: BotItem): BotItemOutputGroup[] | null {
  const { hostId, id } = bot
  const key = keyOf(bot, item.uid)
  const [read, setRead] = useState<{ key: string; read: BotItemOutputsRead } | null>(null)
  const { uid, lastEventId } = item
  useEffect(() => {
    let live = true
    callBotRpc<BotItemOutputsRead>({ hostId }, 'bots.items.owner.outputs', { item: uid })
      .then((next) => {
        keepBotItemOutputs({ hostId, id }, uid, next)
        if (live) {
          setRead({ key: keyOf({ hostId, id }, uid), read: next })
        }
      })
      .catch((error: unknown) => console.warn('[bots] items: reading outputs failed', error))
    return () => {
      live = false
    }
  }, [hostId, id, uid, lastEventId])
  return (read?.key === key ? read.read : reads.get(key))?.groups ?? null
}
