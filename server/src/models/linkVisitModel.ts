import { supabase, listDocuments } from './documentModel'
import { isShareLinkExpired } from './shareModel'
import { Document } from '../types/index'

/** Postgres / PostgREST codes for a missing table (migration 058 not applied yet). */
const MISSING_TABLE_CODES = ['42P01', 'PGRST205']

function isMissingTable(error: { code?: string } | null): boolean {
  return Boolean(error?.code && MISSING_TABLE_CODES.includes(error.code))
}

/** A document listed because the user opened its share link: it opens through that link again. */
export type LinkVisitedDocument = Document & { link_token: string }

/**
 * Remember that `userId` opened someone else's document through its current share link, so it shows under
 * "Shared with me". The caller has already checked the link gives access. Before migration 058 it does nothing.
 */
export async function recordLinkVisit(
  userId: string,
  document: { id: string; user_id: string; share_token?: string | null },
  shareToken: string,
): Promise<void> {
  if (document.user_id === userId || !document.share_token || document.share_token !== shareToken) return
  const { error } = await supabase
    .from('document_link_visits')
    .upsert(
      { document_id: document.id, user_id: userId, share_token: shareToken, visited_at: new Date().toISOString() },
      { onConflict: 'document_id,user_id' },
    )
  if (isMissingTable(error)) return
  if (error) throw new Error(`Failed to record the link visit: ${error.message}`)
}

interface VisitRow {
  share_token: string
  visited_at: string
  documents: Omit<Document, 'content'> | null
}

/**
 * Someone else's documents the user opened by link, newest visit first, while that same link still works:
 * a link turned off, replaced or expired, or a trashed document, drops out. [] before migration 058.
 */
export async function listLinkVisitedDocuments(userId: string, now: number = Date.now()): Promise<LinkVisitedDocument[]> {
  const { data, error } = await listDocuments<VisitRow>((columns) =>
    supabase
      .from('document_link_visits')
      .select(`share_token, visited_at, documents!inner(${columns})`)
      .eq('user_id', userId)
      .eq('documents.is_deleted', false)
      .order('visited_at', { ascending: false }),
  )
  if (isMissingTable(error)) return []
  if (error) throw new Error(`Failed to get documents opened by link: ${error.message}`)
  return (data ?? [])
    .filter((row): row is VisitRow & { documents: Omit<Document, 'content'> } =>
      row.documents !== null
      && row.documents.user_id !== userId
      && row.documents.share_token === row.share_token
      && !isShareLinkExpired(row.documents.share_expires_at, now))
    .map((row) => ({
      ...row.documents,
      content: '',
      share_permission: row.documents.share_permission ?? 'view',
      shared_by: row.documents.user_id,
      link_token: row.share_token,
    }))
}
