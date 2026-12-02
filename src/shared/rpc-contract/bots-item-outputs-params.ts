import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { requiredString } from './rpc-param-primitives'

/** `bots.items.owner.outputs`: the item by its number or uid. */
export const BotItemsOwnerOutputs = lazyZodSchema(() =>
  z.object({ item: requiredString('Name the item by its number.') })
)
