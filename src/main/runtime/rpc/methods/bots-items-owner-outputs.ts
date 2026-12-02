// `bots.items.owner.outputs`: the files, PRs and links an item's work produced, read on the bot's host
// (its events, files and repos are all there), for the owner's item header. Read-only.
import { BotItemsOwnerOutputs } from '../../../../shared/rpc-contract/bots-item-outputs-params'
import { readAllBotItemEvents } from '../../../../shared/bots/bot-item-output-refs'
import { gitExecFileAsync } from '../../../git/command-runner/git-exec-file'
import { readBotItemOutputs, type BotItemOutputsGit } from '../../../bots/bot-item-outputs-read'
import { defineMethod } from '../core'
import { ownerActor } from './bots-items-owner-person'
import { resolveItem } from './bots-items-write-support'

const EVENTS_PAGE = 500

const git: BotItemOutputsGit = async (args, cwd, stdin) =>
  (await gitExecFileAsync(args, { cwd, stdin, admissionTier: 'background' })).stdout

const OUTPUTS = defineMethod({
  name: 'bots.items.owner.outputs',
  permission: 'workspace',
  share: 'not-shared',
  params: BotItemsOwnerOutputs,
  handler: async (params, context) => {
    ownerActor(context)
    const { botItems } = context.runtime
    const record = await resolveItem(botItems.store(), params.item)
    const [item] = await botItems.views([record])
    const events = await readAllBotItemEvents((after) =>
      botItems.events(record.uid, after, EVENTS_PAGE)
    )
    return {
      lastEventId: item!.lastEventId,
      groups: await readBotItemOutputs(git, item!, events)
    }
  }
})

export const BOT_ITEM_OUTPUTS_METHODS = [OUTPUTS]
