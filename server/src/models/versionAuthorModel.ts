import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_KEY!)

/**
 * Who edited a shared document since its last version snapshot. Live edits (the collaboration
 * socket) and saves both note their author here; the next snapshot takes the list. Kept in memory:
 * a restart only loses the names of the edits not yet snapshotted.
 */
const pending = new Map<string, Set<string>>()

/** Note that `userId` changed the document (or one of its tabs). */
export function noteContributor(documentId: string, userId: string): void {
  const set = pending.get(documentId) ?? new Set<string>()
  set.add(userId)
  pending.set(documentId, set)
}

/** Take (and clear) everyone noted on the document, with `editorId` included. */
export function takeContributors(documentId: string, editorId?: string): string[] {
  const set = pending.get(documentId) ?? new Set<string>()
  pending.delete(documentId)
  if (editorId) set.add(editorId)
  return Array.from(set)
}

/** True when the document is shared: it has collaborators or a live share link. */
export async function isDocumentShared(doc: { id: string; share_token?: string | null }): Promise<boolean> {
  if (doc.share_token) return true
  const { count, error } = await supabase
    .from('document_shares')
    .select('*', { count: 'exact', head: true })
    .eq('document_id', doc.id)
  return !error && (count ?? 0) > 0
}

/**
 * The author columns of a new version: who saved it and everyone who edited since the last one.
 * Every document records them, a private one too, so History always says who made each change.
 */
export async function versionAuthorFields(
  doc: { id: string; share_token?: string | null },
  editorId?: string,
): Promise<{ edited_by?: string | null; contributors?: string[] }> {
  const contributors = takeContributors(doc.id, editorId)
  if (contributors.length === 0 && !editorId) return {}
  return { edited_by: editorId ?? null, contributors }
}

/** Display names for a set of user ids (name, else email), for the history list. */
export async function namesFor(userIds: string[]): Promise<Map<string, string>> {
  const names = new Map<string, string>()
  await Promise.all(
    Array.from(new Set(userIds)).map(async (userId) => {
      const { data } = await supabase.auth.admin.getUserById(userId)
      const user = data?.user
      const meta = (user?.user_metadata ?? {}) as { display_name?: string; full_name?: string; name?: string }
      names.set(userId, meta.full_name ?? meta.name ?? meta.display_name ?? user?.email ?? 'Someone')
    }),
  )
  return names
}
