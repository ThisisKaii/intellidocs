import { z } from 'zod'

/** Weekly allowances used by actions that happen in the editor rather than on the server. */
export const clientUsageKindSchema = z.enum(['suggestion_applied', 'ieee_convert', 'preset_share'])

/** POST /usage/:kind — count uses before the editor carries out the action. */
export const consumeUsageSchema = z.object({
  count: z.number().int().min(1).max(1000).default(1),
}).strict()

export type ClientUsageKind = z.infer<typeof clientUsageKindSchema>
