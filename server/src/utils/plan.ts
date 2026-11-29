import { Plan } from '../types/index'

/** Days a paid plan lasts; it then lapses to Free unless renewed. */
export const BILLING_PERIOD_DAYS = 30
/** Days in one usage week: weekly limits start again after this. */
export const USAGE_WEEK_DAYS = 7

const DAY_MS = 24 * 60 * 60 * 1000
const PERIOD_MS = BILLING_PERIOD_DAYS * DAY_MS
const WEEK_MS = USAGE_WEEK_DAYS * DAY_MS
/** Weeks of accounts without a sign-up date start on this Monday. */
const DEFAULT_WEEK_ANCHOR = Date.parse('2024-01-01T00:00:00Z')

/** The plan columns stored on user_profiles (migrations 040 and 056). */
export interface PlanRow {
  plan?: string | null
  plan_started_at?: string | null
  /** When the paid plan ends (kept under its original column name). */
  plan_renews_at?: string | null
  plan_canceled_at?: string | null
}

/** Prices shown at checkout (mock; nothing is charged). */
export const PLAN_PRICES_PHP: Record<Plan, number> = { free: 0, basic: 99, pro: 249 }

/** Things counted per usage week. */
export type WeeklyKind = 'ai_generation' | 'suggestion_applied' | 'web_check' | 'ieee_convert' | 'preset_share' | 'preset_import'

/** Limits of one plan; null means unlimited. */
export interface PlanLimits {
  documents: number | null
  collaboratorsPerDocument: number | null
  historyDays: number | null
  savedPresets: number | null
  storageMb: number
  namedSnapshotsPerDocument: number | null
  weekly: Record<WeeklyKind, number | null>
}

/** Features a plan switches on. */
export interface PlanFeatures {
  /** Copy or insert content from an old version (Free can only view it). */
  snapshotInsert: boolean
  /** Save a document to Google Drive and keep it in sync (Free can only import). */
  driveSave: boolean
  /** The online originality report lists matched sources and passages (others see the score). */
  originalityFullReport: boolean
  /** PDF exports carry no "Made with IntelliDocs" footer. */
  pdfWithoutFooter: boolean
  /** Download the originality report as a PDF. */
  originalityReportPdf: boolean
}

/** Every plan's limits. Mirrored for display in frontend/src/lib/planFeatures.ts. */
export const PLAN_LIMITS: Record<Plan, PlanLimits> = {
  free: {
    documents: 30,
    collaboratorsPerDocument: 4,
    historyDays: 30,
    savedPresets: 3,
    storageMb: 50,
    namedSnapshotsPerDocument: 3,
    weekly: { ai_generation: 25, suggestion_applied: 100, web_check: 3, ieee_convert: 2, preset_share: 1, preset_import: 3 },
  },
  basic: {
    documents: 150,
    collaboratorsPerDocument: 10,
    historyDays: 90,
    savedPresets: 10,
    storageMb: 100,
    namedSnapshotsPerDocument: 15,
    weekly: { ai_generation: 100, suggestion_applied: 500, web_check: 10, ieee_convert: 10, preset_share: 5, preset_import: 15 },
  },
  pro: {
    documents: null,
    collaboratorsPerDocument: null,
    historyDays: null,
    savedPresets: null,
    storageMb: 350,
    namedSnapshotsPerDocument: null,
    weekly: { ai_generation: 300, suggestion_applied: null, web_check: 20, ieee_convert: null, preset_share: null, preset_import: null },
  },
}

/** Every plan's features. */
export const PLAN_FEATURES: Record<Plan, PlanFeatures> = {
  free: { snapshotInsert: false, driveSave: false, originalityFullReport: false, pdfWithoutFooter: false, originalityReportPdf: false },
  basic: { snapshotInsert: true, driveSave: true, originalityFullReport: false, pdfWithoutFooter: false, originalityReportPdf: false },
  pro: { snapshotInsert: true, driveSave: true, originalityFullReport: true, pdfWithoutFooter: true, originalityReportPdf: true },
}

/** True for a plan that is paid for. */
export function isPaidPlan(plan: string | null | undefined): plan is 'basic' | 'pro' {
  return plan === 'basic' || plan === 'pro'
}

/** The plan a user has right now: a paid plan until its 30 days run out, then Free. */
export function effectivePlan(row: PlanRow | null | undefined, now: Date = new Date()): Plan {
  if (!row || !isPaidPlan(row.plan)) return 'free'
  const endsAt = row.plan_renews_at ? Date.parse(row.plan_renews_at) : NaN
  return Number.isFinite(endsAt) && endsAt > now.getTime() ? row.plan : 'free'
}

/** The end of a period that starts at `from`. */
export function periodEnd(from: Date): string {
  return new Date(from.getTime() + PERIOD_MS).toISOString()
}

/** Whole days left before `endsAt` (rounded up), never negative. */
export function daysLeft(endsAt: string | null | undefined, now: Date = new Date()): number {
  if (!endsAt) return 0
  const ms = Date.parse(endsAt) - now.getTime()
  return ms > 0 ? Math.ceil(ms / DAY_MS) : 0
}

/**
 * The usage week `now` falls in. Weeks start on the paid plan's start date, or on the account's
 * sign-up date for Free; the counters start again at the next week.
 */
export function usageWeek(anchor: string | null | undefined, now: Date = new Date()): { start: Date; end: Date; index: number } {
  const parsed = anchor ? Date.parse(anchor) : NaN
  const base = Number.isFinite(parsed) && parsed <= now.getTime() ? parsed : DEFAULT_WEEK_ANCHOR
  const index = Math.floor((now.getTime() - base) / WEEK_MS)
  const start = base + index * WEEK_MS
  return { start: new Date(start), end: new Date(start + WEEK_MS), index }
}
