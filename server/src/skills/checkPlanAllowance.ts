import type { Response } from 'express'
import type { Plan } from '../types/index'
import { getPlanRow } from '../models/userModel'
import {
  addWeeklyUsage,
  countDocumentCollaborators,
  countNamedSnapshots,
  countOwnedDocuments,
  countSavedPresets,
  getAccountFacts,
  getWeeklyUsage,
  refundWeeklyUsage,
} from '../models/usageModel'
import {
  daysLeft,
  effectivePlan,
  PLAN_FEATURES,
  PLAN_LIMITS,
  usageWeek,
  type PlanFeatures,
  type PlanLimits,
  type WeeklyKind,
} from '../utils/plan'

/** Thrown when an action is over the user's plan limit, or needs a feature the plan lacks. */
export class PlanLimitError extends Error {
  status = 402
  constructor(
    message: string,
    public readonly detail: { code: 'plan_limit_reached' | 'plan_feature_locked'; kind: string; limit: number | null; plan: Plan; resetsAt?: string },
  ) {
    super(message)
  }
}

/** Answer a PlanLimitError as 402 and return true; return false for any other error. */
export function sendPlanLimit(res: Response, error: unknown): boolean {
  if (!(error instanceof PlanLimitError)) return false
  res.status(402).json({ error: error.message, ...error.detail })
  return true
}

/** The plan rules that apply to a user right now. Admins get Pro's. */
export interface PlanContext {
  plan: Plan
  limits: PlanLimits
  features: PlanFeatures
  week: { start: Date; end: Date; index: number }
  expiresAt: string | null
}

/** Work out the user's plan, limits and current usage week. */
export async function getPlanContext(userId: string, now: Date = new Date()): Promise<PlanContext> {
  const [row, facts] = await Promise.all([getPlanRow(userId), getAccountFacts(userId)])
  const held = effectivePlan(row, now)
  const plan: Plan = facts.role === 'admin' ? 'pro' : held
  const anchor = held === 'free' ? facts.createdAt : row?.plan_started_at
  return {
    plan,
    limits: PLAN_LIMITS[plan],
    features: PLAN_FEATURES[plan],
    week: usageWeek(anchor, now),
    expiresAt: held === 'free' ? null : row?.plan_renews_at ?? null,
  }
}

/** Plain-language names for the limit messages. */
const WEEKLY_LABEL: Record<WeeklyKind, string> = {
  ai_generation: 'AI generations',
  suggestion_applied: 'applied formatting suggestions',
  web_check: 'online originality checks',
  ieee_convert: 'IEEE conversions',
  preset_share: 'shared presets',
  preset_import: 'imported presets',
}

/**
 * Count `amount` uses of a weekly allowance, or throw PlanLimitError when that would go over the
 * plan's limit. Returns a refund function for when the action then fails.
 */
export async function consumeWeekly(userId: string, kind: WeeklyKind, amount = 1): Promise<() => Promise<void>> {
  const context = await getPlanContext(userId)
  const limit = context.limits.weekly[kind]
  if (limit !== null) {
    const used = await getWeeklyUsage(userId, kind, context.week.index)
    if (used + amount > limit) {
      throw new PlanLimitError(
        `You have used all ${limit} ${WEEKLY_LABEL[kind]} for this week on the ${context.plan} plan.`,
        { code: 'plan_limit_reached', kind, limit, plan: context.plan, resetsAt: context.week.end.toISOString() },
      )
    }
  }
  await addWeeklyUsage(userId, kind, context.week.index, amount)
  return () => refundWeeklyUsage(userId, kind, context.week.index, amount)
}

/** Throw PlanLimitError when `count` existing items already fill the plan's `limit`. */
function assertUnderCap(count: number, limit: number | null, plan: Plan, kind: string, message: string): void {
  if (limit !== null && count >= limit) {
    throw new PlanLimitError(message.replace('{limit}', String(limit)).replace('{plan}', plan), { code: 'plan_limit_reached', kind, limit, plan })
  }
}

/** Refuse a new document once the plan's document limit is reached. */
export async function assertCanCreateDocument(userId: string): Promise<void> {
  const context = await getPlanContext(userId)
  if (context.limits.documents === null) return
  assertUnderCap(await countOwnedDocuments(userId), context.limits.documents, context.plan, 'documents',
    'The {plan} plan holds up to {limit} documents. Delete one from the trash or upgrade to add more.')
}

/** Refuse another collaborator once the document has as many as the owner's plan allows. */
export async function assertCanAddCollaborator(ownerId: string, documentId: string): Promise<void> {
  const context = await getPlanContext(ownerId)
  if (context.limits.collaboratorsPerDocument === null) return
  assertUnderCap(await countDocumentCollaborators(documentId), context.limits.collaboratorsPerDocument, context.plan, 'collaborators',
    'On the {plan} plan a document can be shared with up to {limit} people. Upgrade to add more.')
}

/** Refuse another saved preset once the plan's limit is reached. */
export async function assertCanSavePreset(userId: string): Promise<void> {
  const context = await getPlanContext(userId)
  if (context.limits.savedPresets === null) return
  assertUnderCap(await countSavedPresets(userId), context.limits.savedPresets, context.plan, 'presets',
    'The {plan} plan saves up to {limit} custom presets and styles. Delete one or upgrade to save more.')
}

/** Refuse another named snapshot once the document has as many as the plan allows. */
export async function assertCanNameSnapshot(userId: string, documentId: string): Promise<void> {
  const context = await getPlanContext(userId)
  if (context.limits.namedSnapshotsPerDocument === null) return
  assertUnderCap(await countNamedSnapshots(documentId), context.limits.namedSnapshotsPerDocument, context.plan, 'named_snapshots',
    'On the {plan} plan a document keeps up to {limit} named snapshots. Upgrade to save more.')
}

/** Refuse a feature the user's plan does not include. */
export async function assertFeature(userId: string, feature: keyof PlanFeatures, label: string): Promise<void> {
  const context = await getPlanContext(userId)
  if (!context.features[feature]) {
    throw new PlanLimitError(`${label} is not part of the ${context.plan} plan.`, { code: 'plan_feature_locked', kind: feature, limit: null, plan: context.plan })
  }
}

/** One weekly allowance as the billing page shows it. */
export interface WeeklyUsage {
  kind: WeeklyKind
  used: number
  limit: number | null
}

/** Everything the billing page shows: plan, expiry, limits, features and this week's usage. */
export interface UsageSummary {
  plan: Plan
  expiresAt: string | null
  daysLeft: number
  weekStartsAt: string
  resetsAt: string
  weekly: WeeklyUsage[]
  documents: { used: number; limit: number | null }
  presets: { used: number; limit: number | null }
  limits: PlanLimits
  features: PlanFeatures
}

/** The billing page's view of the user's plan and usage. */
export async function getUsageSummary(userId: string): Promise<UsageSummary> {
  const context = await getPlanContext(userId)
  const kinds = Object.keys(context.limits.weekly) as WeeklyKind[]
  const [counts, documents, presets] = await Promise.all([
    Promise.all(kinds.map((kind) => getWeeklyUsage(userId, kind, context.week.index))),
    countOwnedDocuments(userId),
    countSavedPresets(userId),
  ])
  return {
    plan: context.plan,
    expiresAt: context.expiresAt,
    daysLeft: daysLeft(context.expiresAt),
    weekStartsAt: context.week.start.toISOString(),
    resetsAt: context.week.end.toISOString(),
    weekly: kinds.map((kind, index) => ({ kind, used: counts[index], limit: context.limits.weekly[kind] })),
    documents: { used: documents, limit: context.limits.documents },
    presets: { used: presets, limit: context.limits.savedPresets },
    limits: context.limits,
    features: context.features,
  }
}
