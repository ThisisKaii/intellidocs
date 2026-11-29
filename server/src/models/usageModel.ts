import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'
import { getRedisClient } from '../utils/redisClient'
import type { WeeklyKind } from '../utils/plan'
import type { RoleName } from '../types/index'

const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_KEY!)

/** Weekly counters outlive their week by a day, then Redis drops them. */
const COUNTER_TTL_SECONDS = 8 * 24 * 60 * 60

function weeklyKey(userId: string, kind: WeeklyKind, weekIndex: number): string {
  return `usage:${kind}:${userId}:${weekIndex}`
}

/** How many of `kind` the user used in the given usage week. */
export async function getWeeklyUsage(userId: string, kind: WeeklyKind, weekIndex: number): Promise<number> {
  const client = await getRedisClient()
  const raw = await client.get(weeklyKey(userId, kind, weekIndex))
  const count = raw ? Number(raw) : 0
  return Number.isFinite(count) ? count : 0
}

/** Add `amount` to the user's count of `kind` for the usage week; returns the new count. */
export async function addWeeklyUsage(userId: string, kind: WeeklyKind, weekIndex: number, amount = 1): Promise<number> {
  const client = await getRedisClient()
  const key = weeklyKey(userId, kind, weekIndex)
  let count: number
  if (amount === 1) {
    count = await client.incr(key)
  } else {
    count = (await getWeeklyUsage(userId, kind, weekIndex)) + amount
    await client.set(key, String(count), { EX: COUNTER_TTL_SECONDS })
  }
  await client.expire(key, COUNTER_TTL_SECONDS)
  return count
}

/** Take back usage that did not happen (e.g. the request failed after counting). */
export async function refundWeeklyUsage(userId: string, kind: WeeklyKind, weekIndex: number, amount = 1): Promise<void> {
  const count = await getWeeklyUsage(userId, kind, weekIndex)
  const client = await getRedisClient()
  await client.set(weeklyKey(userId, kind, weekIndex), String(Math.max(0, count - amount)), { EX: COUNTER_TTL_SECONDS })
}

/** The account facts the plan rules need: role and sign-up date (each null when unreadable). */
export async function getAccountFacts(userId: string): Promise<{ role: RoleName; createdAt: string | null }> {
  const { data, error } = await supabase
    .from('user_profiles')
    .select('created_at, roles(role_name)')
    .eq('user_id', userId)
    .maybeSingle()
  if (error || !data) return { role: 'user', createdAt: null }
  const roles = (data as { roles?: { role_name?: RoleName } | Array<{ role_name?: RoleName }> | null }).roles
  const role = (Array.isArray(roles) ? roles[0]?.role_name : roles?.role_name) ?? 'user'
  return { role, createdAt: (data as { created_at?: string | null }).created_at ?? null }
}

/** Exact row count of a filtered query, or 0 when the table cannot be read. */
async function countRows(table: string, filters: Record<string, string | boolean>): Promise<number> {
  let query = supabase.from(table).select('*', { count: 'exact', head: true })
  for (const [column, value] of Object.entries(filters)) query = query.eq(column, value)
  const { count, error } = await query
  return error ? 0 : count ?? 0
}

/** Documents the user owns, trash excluded. */
export function countOwnedDocuments(userId: string): Promise<number> {
  return countRows('documents', { user_id: userId, is_deleted: false })
}

/** People a document is shared with (share links do not count). */
export function countDocumentCollaborators(documentId: string): Promise<number> {
  return countRows('document_shares', { document_id: documentId })
}

/** Custom presets and styles the user saved. */
export function countSavedPresets(userId: string): Promise<number> {
  return countRows('user_presets', { user_id: userId })
}

/** Prefix of the reason of a snapshot the user named ("Named: Before chapter 3 rewrite"). */
export const NAMED_SNAPSHOT_PREFIX = 'Named: '

/** Named snapshots saved on a document. */
export async function countNamedSnapshots(documentId: string): Promise<number> {
  const { count, error } = await supabase
    .from('document_versions')
    .select('*', { count: 'exact', head: true })
    .eq('document_id', documentId)
    .like('reason', `${NAMED_SNAPSHOT_PREFIX}%`)
  return error ? 0 : count ?? 0
}
