import type { Request, Response } from 'express'
import { clientUsageKindSchema } from '../../schemas/usageSchemas'
import { consumeWeekly, getUsageSummary, sendPlanLimit } from '../skills/checkPlanAllowance'

/**
 * POST /usage/:kind — use part of a weekly allowance for an action the editor performs
 * (applying formatting suggestions, converting to IEEE, sharing a preset). Answers 402 when the
 * plan's limit would be passed, so the editor does not carry out the action.
 */
export async function consumeUsage(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' })
      return
    }
    const kind = clientUsageKindSchema.safeParse(req.params.kind)
    if (!kind.success) {
      res.status(404).json({ error: 'Unknown usage kind' })
      return
    }
    await consumeWeekly(userId, kind.data, (req.body as { count: number }).count)
    res.status(200).json(await getUsageSummary(userId))
  } catch (error) {
    if (sendPlanLimit(res, error)) return
    console.error('Failed to record usage:', error instanceof Error ? error.message : error)
    res.status(500).json({ error: 'Failed to record usage' })
  }
}
