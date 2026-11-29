import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'
import { Plan, SubscriptionStatus } from '../types/index'
import { daysLeft, effectivePlan, periodEnd, PlanRow } from '../utils/plan'
import { clearStorageCache, ensureUserProfile, getPlanRow } from './userModel'

const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_KEY!)

/**
 * Mock subscription store (migrations 040 and 056). No payment provider is involved and no card
 * data is ever received or stored: "checkout" only sets the plan columns on the user's profile.
 * A paid plan (Basic or Pro) lasts 30 days and then lapses to Free unless it is renewed.
 */

/** Present a plan row the way the billing page needs it. */
export function toSubscriptionStatus(row: PlanRow | null, now: Date = new Date()): SubscriptionStatus {
  const plan = effectivePlan(row, now)
  if (plan === 'free' || !row) {
    return { plan: 'free', startedAt: null, expiresAt: null, daysLeft: 0 }
  }
  return {
    plan,
    startedAt: row.plan_started_at ?? null,
    expiresAt: row.plan_renews_at ?? null,
    daysLeft: daysLeft(row.plan_renews_at, now),
  }
}

/** Write plan columns, then return the fresh status. */
async function writePlan(userId: string, fields: Record<string, string | null>): Promise<SubscriptionStatus> {
  await ensureUserProfile(userId)
  const { error } = await supabase
    .from('user_profiles')
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
  if (error) throw new Error(`Failed to update subscription: ${error.message}`)
  // The storage quota depends on the plan.
  clearStorageCache(userId)
  return toSubscriptionStatus(await getPlanRow(userId))
}

/** The user's current subscription. */
export async function getSubscription(userId: string): Promise<SubscriptionStatus> {
  return toSubscriptionStatus(await getPlanRow(userId))
}

/**
 * Buy a paid plan for 30 days. Buying the plan already held renews it: the 30 days are added to
 * the current end date. Switching plans starts a new 30-day period today.
 */
export async function startSubscription(userId: string, plan: Exclude<Plan, 'free'>, now: Date = new Date()): Promise<SubscriptionStatus> {
  const current = await getSubscription(userId)
  if (current.plan === plan && current.expiresAt) {
    return writePlan(userId, { plan_renews_at: periodEnd(new Date(current.expiresAt)), plan_canceled_at: null })
  }
  return writePlan(userId, {
    plan,
    plan_started_at: now.toISOString(),
    plan_renews_at: periodEnd(now),
    plan_canceled_at: null,
  })
}

/** Kept for callers of the old Pro-only checkout. */
export async function startProSubscription(userId: string): Promise<SubscriptionStatus> {
  return startSubscription(userId, 'pro')
}

/** Leave the paid plan now and return to Free. */
export async function cancelSubscription(userId: string): Promise<SubscriptionStatus> {
  const current = await getSubscription(userId)
  if (current.plan === 'free') return current
  return writePlan(userId, { plan: 'free', plan_renews_at: null, plan_canceled_at: new Date().toISOString() })
}
