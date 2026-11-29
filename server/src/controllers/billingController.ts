import { Request, Response } from 'express'
import * as subscriptionModel from '../models/subscriptionModel'
import type { SubscriptionStatus } from '../types/index'
import type { CheckoutBody } from '../../schemas/billingSchemas'
import { getUsageSummary } from '../skills/checkPlanAllowance'

type SubscriptionAction = (userId: string) => Promise<SubscriptionStatus>

/** Run one subscription action for the signed-in user and send the resulting status. */
async function respond(req: Request, res: Response, action: SubscriptionAction, failure: string): Promise<void> {
  try {
    const userId = req.user?.id
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' })
      return
    }
    res.status(200).json(await action(userId))
  } catch (error) {
    console.error(`${failure}:`, error instanceof Error ? error.message : error)
    res.status(500).json({ error: failure })
  }
}

/** GET /billing: the signed-in user's mock subscription. */
export async function getBilling(req: Request, res: Response): Promise<void> {
  await respond(req, res, subscriptionModel.getSubscription, 'Failed to load subscription')
}

/** POST /billing/checkout: buy (or renew) Basic or Pro for 30 days (no payment is processed). */
export async function checkout(req: Request, res: Response): Promise<void> {
  const plan = (req.body as CheckoutBody).plan
  await respond(req, res, (userId) => subscriptionModel.startSubscription(userId, plan), 'Checkout failed')
}

/** POST /billing/cancel: return to Free now. */
export async function cancel(req: Request, res: Response): Promise<void> {
  await respond(req, res, subscriptionModel.cancelSubscription, 'Cancellation failed')
}

/** GET /billing/usage: the plan, its limits, and this week's usage. */
export async function getUsage(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' })
      return
    }
    res.status(200).json(await getUsageSummary(userId))
  } catch (error) {
    console.error('Failed to load usage:', error instanceof Error ? error.message : error)
    res.status(500).json({ error: 'Failed to load usage' })
  }
}
