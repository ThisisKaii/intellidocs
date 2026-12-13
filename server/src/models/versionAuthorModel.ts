import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_KEY!)

/**
 * Who edited a shared document since its last version snapshot. Live edits (the collaboration
 * socket) and saves both note their author here; the next snapshot takes the list. Kept in memory:
 * a restart only loses the names of the edits not yet snapshotted.
 */
const pending = new Map<string, Set<string>>()

/** Note that `userId` changed the document (or one of its tabs). The latest editor is kept last. */
export function noteContributor(documentId: string, userId: string): void {
  const set = pending.get(documentId) ?? new Set<string>()
  set.delete(userId)
  set.add(userId)
  pending.set(documentId, set)
}

/** Live collaboration rooms open on each document (one per document, or one per tab). */
const liveRooms = new Map<string, number>()

/** The collaboration server opened (or closed) a room on the document. */
export function markLiveRoom(documentId: string, open: boolean): void {
  const count = (liveRooms.get(documentId) ?? 0) + (open ? 1 : -1)
  if (count > 0) liveRooms.set(documentId, count)
  else liveRooms.delete(documentId)
}

/**
 * Who a save should credit. In a live room every edit reaches the server through the room, from the
 * person who typed it, while the save comes from whichever open editor sends it: when someone has
 * edited live since the last version, the saver is not credited for it. Otherwise (no live room, or
 * a change that does not go through the room, such as the title) the saver is.
 */
export function saveCredit(documentId: string, saverId: string): string | undefined {
  return liveRooms.has(documentId) && (pending.get(documentId)?.size ?? 0) > 0 ? undefined : saverId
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
  // Without a saver to name (a live room's save), the person who edited last.
  return { edited_by: editorId ?? contributors[contributors.length - 1] ?? null, contributors }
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
