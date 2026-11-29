import type { Plan } from '@/services/api'

/**
 * Plan limits and features for display. The server's copy (server/src/utils/plan.ts) is the one
 * that is enforced; keep the two in step.
 */

export type WeeklyKind = 'ai_generation' | 'suggestion_applied' | 'web_check' | 'ieee_convert' | 'preset_share' | 'preset_import'

export interface PlanInfo {
  key: Plan
  name: string
  pricePhp: number
  tagline: string
  documents: number | null
  collaboratorsPerDocument: number | null
  historyDays: number | null
  savedPresets: number | null
  storageMb: number
  namedSnapshotsPerDocument: number | null
  weekly: Record<WeeklyKind, number | null>
  features: {
    snapshotInsert: boolean
    driveSave: boolean
    originalityFullReport: boolean
    pdfWithoutFooter: boolean
    originalityReportPdf: boolean
  }
}

export const PLAN_ORDER: Plan[] = ['free', 'basic', 'pro']

export const PLANS: Record<Plan, PlanInfo> = {
  free: {
    key: 'free',
    name: 'Free',
    pricePhp: 0,
    tagline: 'Everything you need to write and share, plus the smart formatting tools.',
    documents: 30,
    collaboratorsPerDocument: 4,
    historyDays: 30,
    savedPresets: 3,
    storageMb: 50,
    namedSnapshotsPerDocument: 3,
    weekly: { ai_generation: 25, suggestion_applied: 100, web_check: 3, ieee_convert: 2, preset_share: 1, preset_import: 3 },
    features: { snapshotInsert: false, driveSave: false, originalityFullReport: false, pdfWithoutFooter: false, originalityReportPdf: false },
  },
  basic: {
    key: 'basic',
    name: 'Basic',
    pricePhp: 99,
    tagline: 'More room, more suggestions, and saving to Google Drive.',
    documents: 150,
    collaboratorsPerDocument: 10,
    historyDays: 90,
    savedPresets: 10,
    storageMb: 100,
    namedSnapshotsPerDocument: 15,
    weekly: { ai_generation: 100, suggestion_applied: 500, web_check: 10, ieee_convert: 10, preset_share: 5, preset_import: 15 },
    features: { snapshotInsert: true, driveSave: true, originalityFullReport: false, pdfWithoutFooter: false, originalityReportPdf: false },
  },
  pro: {
    key: 'pro',
    name: 'Pro',
    pricePhp: 249,
    tagline: 'No caps on writing: full originality reports and clean PDF exports.',
    documents: null,
    collaboratorsPerDocument: null,
    historyDays: null,
    savedPresets: null,
    storageMb: 350,
    namedSnapshotsPerDocument: null,
    weekly: { ai_generation: 300, suggestion_applied: null, web_check: 20, ieee_convert: null, preset_share: null, preset_import: null },
    features: { snapshotInsert: true, driveSave: true, originalityFullReport: true, pdfWithoutFooter: true, originalityReportPdf: true },
  },
}

/** Plain-language names of the weekly allowances. */
export const WEEKLY_LABELS: Record<WeeklyKind, string> = {
  ai_generation: 'AI generations',
  suggestion_applied: 'Formatting suggestions applied',
  web_check: 'Online originality checks',
  ieee_convert: 'IEEE conversions',
  preset_share: 'Presets shared',
  preset_import: 'Presets imported',
}

/** "Unlimited" or the number. */
export function limitText(limit: number | null, unit = ''): string {
  if (limit === null) return 'Unlimited'
  return unit ? `${limit.toLocaleString()} ${unit}` : limit.toLocaleString()
}

/** "₱99" style price; Free shows "₱0". */
export function priceText(plan: Plan): string {
  return `₱${PLANS[plan].pricePhp}`
}

/** One row of the comparison table. */
export interface ComparisonRow {
  label: string
  value: (plan: PlanInfo) => string
}

const yesNo = (value: boolean): string => (value ? 'Yes' : '—')

/** Every limit and unlock, in the order the Plans page lists them. */
export const COMPARISON_ROWS: ComparisonRow[] = [
  { label: 'Documents', value: (p) => limitText(p.documents) },
  { label: 'Formatting suggestions applied', value: (p) => (p.weekly.suggestion_applied === null ? 'Unlimited' : `${p.weekly.suggestion_applied} per week`) },
  { label: 'Grammar, spelling, citations, self originality check', value: () => 'Unlimited' },
  { label: 'Collaborators per document', value: (p) => limitText(p.collaboratorsPerDocument) },
  { label: 'Version history kept', value: (p) => (p.historyDays === null ? 'All of it' : `${p.historyDays} days`) },
  { label: 'AI generations', value: (p) => `${limitText(p.weekly.ai_generation)} per week` },
  { label: 'Online originality checks', value: (p) => `${limitText(p.weekly.web_check)} per week` },
  { label: 'Saved custom presets and styles', value: (p) => limitText(p.savedPresets) },
  { label: 'Storage (pictures and imports)', value: (p) => `${p.storageMb} MB` },
  { label: 'IEEE convert and restructure', value: (p) => (p.weekly.ieee_convert === null ? 'Unlimited' : `${p.weekly.ieee_convert} per week`) },
  { label: 'Named snapshots per document', value: (p) => limitText(p.namedSnapshotsPerDocument) },
  { label: 'Presets shared / imported', value: (p) => (p.weekly.preset_share === null ? 'Unlimited' : `${p.weekly.preset_share} / ${p.weekly.preset_import} per week`) },
  { label: 'Copy or insert from old versions', value: (p) => (p.features.snapshotInsert ? 'Yes' : 'View only') },
  { label: 'Save to Google Drive', value: (p) => (p.features.driveSave ? 'Yes' : 'Import only') },
  { label: 'Full online originality report', value: (p) => (p.features.originalityFullReport ? 'Yes' : 'Score only') },
  { label: 'PDF export without IntelliDocs footer', value: (p) => yesNo(p.features.pdfWithoutFooter) },
  { label: 'Download originality report as PDF', value: (p) => yesNo(p.features.originalityReportPdf) },
  { label: 'Export to Word and PDF, print', value: () => 'Yes' },
]

/** The short perks list on each plan card. */
export function cardPerks(plan: PlanInfo): string[] {
  return [
    `${limitText(plan.documents)} documents · ${plan.storageMb} MB storage`,
    plan.weekly.suggestion_applied === null ? 'Unlimited formatting suggestions' : `${plan.weekly.suggestion_applied} formatting suggestions a week`,
    `${plan.weekly.ai_generation} AI generations a week`,
    `${plan.weekly.web_check} online originality checks a week`,
    plan.collaboratorsPerDocument === null ? 'Unlimited collaborators' : `Up to ${plan.collaboratorsPerDocument} collaborators per document`,
    plan.historyDays === null ? 'Full version history' : `${plan.historyDays} days of version history`,
    ...(plan.features.driveSave ? ['Save to Google Drive'] : []),
    ...(plan.features.originalityFullReport ? ['Full originality report with sources'] : []),
    ...(plan.features.pdfWithoutFooter ? ['Clean PDF exports, no footer'] : []),
  ]
}
