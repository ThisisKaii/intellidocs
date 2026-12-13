import { isDocumentShared, namesFor, noteContributor, saveCredit, versionAuthorFields } from './versionAuthorModel'
import { professorFeaturesEnabled } from '../utils/features'
import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'
import { createHash, randomUUID } from 'crypto'
import { Document, CreateDocumentRequest, UpdateDocumentRequest, DocumentVersion, EditorJson, FormatSnapshot, PageNumberFormat, DocumentGenre, GenreSource } from '../types/index'
import { getRedisClient } from '../utils/redisClient'
import { isDestructiveBlankOverwrite } from '../utils/documentGuards'
import { assertWithinStorageQuota } from './userModel'
import { isShareLinkExpired } from './shareModel'
import { professorCanReview } from './professorModel'
import { nextUniqueTitle } from '../utils/uniqueTitle'
import { extractPreviewSnippet } from '../utils/previewSnippet'
import { genreForPreset } from '../utils/documentGenre'
import { hasTabBreaks } from '../utils/documentTabs'
// Circular on purpose: the tab model builds on this one, and whole-body saves of a tabbed document
// re-sync its tabs. Only used inside functions, so the cycle is safe.
import { checkpointTab, restoreTabVersion, syncTabsFromBody } from './documentTabModel'
import { linkImagesToDocument, removeDocumentImages, removeImages, storeImage } from './imageStorageModel'

export const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY!,
)

/**
 * Column set for list endpoints. Excludes the heavyweight `content` column:
 * documents can contain several MB of formatted text, and fetching it for
 * every row on the home screen exceeded Supabase's statement timeout.
 */
const LIST_BASE_COLUMNS =
  'id,user_id,title,header_content,footer_content,show_header,show_footer,header_number_format,footer_number_format,page_size,margins,orientation,formatting_history,is_isolated,formatting_preset,is_deleted,deleted_at,share_permission,share_token,share_expires_at,created_at,updated_at'

/** List columns plus the lightweight grid-preview snippet (migration 026). */
const LIST_COLUMNS = `${LIST_BASE_COLUMNS},preview_snippet`

/** Column sets to try, newest first: while migration 026 is not applied, the list falls back instead of failing. */
const LIST_COLUMN_FALLBACKS = [LIST_COLUMNS, LIST_BASE_COLUMNS]

/** PostgREST/Postgres error codes for an unknown column (a migration not applied yet). */
const UNDEFINED_COLUMN_CODES = ['42703', 'PGRST204']

/** True when the error means a listed column does not exist yet. */
function isUndefinedColumnError(error: { code?: string } | null): boolean {
  return Boolean(error?.code && UNDEFINED_COLUMN_CODES.includes(error.code))
}

/** Postgres "canceling statement due to statement timeout". */
function isStatementTimeout(error: { code?: string; message?: string } | null): boolean {
  return Boolean(error) && (error?.code === '57014' || /statement timeout/i.test(error?.message ?? ''))
}

/** Subset of a Supabase list response the preview fallback inspects. */
export interface ListResponse<T> {
  data: T[] | null
  error: { code?: string; message: string } | null
}

/**
 * Run a documents list query with `preview_snippet`, retrying with the legacy
 * column set while migration 026 has not been applied.
 * The builder resolves through `unknown` because Supabase's untyped client
 * otherwise rejects the structural `PromiseLike` match.
 */
export async function listDocuments<T>(
  build: (columns: string) => unknown,
): Promise<ListResponse<T>> {
  let result: ListResponse<T> = { data: null, error: null }
  for (const columns of LIST_COLUMN_FALLBACKS) {
    result = (await build(columns)) as ListResponse<T>
    if (!isUndefinedColumnError(result.error)) return result
  }
  return result
}

/**
 * Store an editor or imported picture under the owner's folder (Cloudflare R2 when configured,
 * else the Supabase `document-images` bucket) and return its public URL. It counts toward the
 * owner's storage (migration 050).
 */
export async function uploadDocumentImage(
  userId: string,
  file: { buffer: Buffer; mimetype: string },
  documentId?: string | null,
): Promise<string> {
  return storeImage(userId, file, documentId)
}

/**
 * Delete pictures uploaded for an import that did not create its document, so a failed import
 * leaves nothing behind in storage. Best-effort: a picture that cannot be removed is left.
 */
export async function deleteDocumentImages(urls: string[]): Promise<void> {
  await removeImages(urls)
}

/** Tie the pictures a new document shows (in its body, JSON or layout) to it. */
export async function linkDocumentImages(userId: string, documentId: string, texts: string[]): Promise<void> {
  await linkImagesToDocument(userId, documentId, texts)
}

/** 1-hour TTL for cached document reads. */
const DOC_CACHE_TTL = 3600

/** Count words in a serialized HTML document by stripping tags first. */
function countWords(content: string): number {
  const text = content.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ')
  return text.trim() ? text.trim().split(/\s+/).length : 0
}

/** Cache is opt-in to keep local dev snappy when Redis is not running. */
const DOC_CACHE_ENABLED = Boolean(
  process.env.UPSTASH_REDIS_REST_URL ||
  process.env.DOC_CACHE_ENABLED === 'true',
)

/** Write a document into the Redis read cache (fail-open). */
async function cacheDocument(doc: Document): Promise<void> {
  if (!DOC_CACHE_ENABLED) return
  try {
    const redis = await getRedisClient()
    await redis.set(`doc:cache:${doc.id}`, JSON.stringify(doc), { EX: DOC_CACHE_TTL })
  } catch {
    /* Cache failures must never break document reads. */
  }
}

/** Read a document from the Redis cache, or null on miss/error. */
async function getCachedDocument(id: string): Promise<Document | null> {
  if (!DOC_CACHE_ENABLED) return null
  try {
    const redis = await getRedisClient()
    const raw = await redis.get(`doc:cache:${id}`)
    if (!raw) return null
    return JSON.parse(raw) as Document
  } catch {
    return null
  }
}

/** Invalidate a document cache entry after a write (fail-open). */
export async function invalidateDocumentCache(id: string): Promise<void> {
  if (!DOC_CACHE_ENABLED) return
  try {
    const redis = await getRedisClient()
    await redis.del(`doc:cache:${id}`)
  } catch {
    /* noop */
  }
}

export async function getDocuments(userId: string): Promise<Document[]> {
  const { data, error } = await listDocuments<Omit<Document, 'content'>>((columns) =>
    supabase
      .from('documents')
      .select(columns)
      .eq('user_id', userId)
      .eq('is_deleted', false)
      .order('created_at', { ascending: false }),
  )
  if (error) throw new Error(`Failed to get documents: ${error.message}`)
  return (data || []).map((row) => ({ ...row, content: '' }))
}

/** Return documents in the trash (soft-deleted, owned by the user). */
export async function getTrashDocuments(userId: string): Promise<Document[]> {
  const { data, error } = await listDocuments<Omit<Document, 'content'>>((columns) =>
    supabase
      .from('documents')
      .select(columns)
      .eq('user_id', userId)
      .eq('is_deleted', true)
      .order('deleted_at', { ascending: false }),
  )
  if (error) throw new Error(`Failed to get trash documents: ${error.message}`)
  return (data || []).map((row) => ({ ...row, content: '' }))
}

/** Return documents shared to this user by others (active non-deleted shares). */
export async function getSharedDocuments(userId: string): Promise<Document[]> {
  const { data, error } = await listDocuments<
    Omit<Document, 'content'> & { document_shares?: { permission: string; owner_id: string }[] }
  >((columns) =>
    supabase
      .from('documents')
      .select(`${columns}, document_shares!inner(permission, owner_id)`)
      .eq('document_shares.shared_with', userId)
      .eq('is_deleted', false),
  )

  if (error) throw new Error(`Failed to get shared documents: ${error.message}`)

  return (data || []).map((d) => ({
    ...d,
    content: '',
    share_permission: (d.document_shares?.[0]?.permission ?? 'view') as Document['share_permission'],
    shared_by: d.document_shares?.[0]?.owner_id,
  }))
}

export async function getDocumentById(id: string, userId: string): Promise<Document> {
  const cached = await getCachedDocument(id)
  if (cached && cached.user_id === userId) return cached

  const { data, error } = await supabase
    .from('documents')
    .select('*')
    .eq('id', id)
    .eq('user_id', userId)
    .single()

  if (error) {
    if (error.code === 'PGRST116') {
      const notFound = new Error('Document not found') as Error & { status: number }
      notFound.status = 404
      throw notFound
    }
    throw new Error(`Failed to get document: ${error.message}`)
  }
  void cacheDocument(data!)
  return data!
}

/**
 * Fetch a document by id with access checks: owners, active collaborators,
 * pending-email collaborators, or the professor of a class it was submitted to can retrieve it. A valid (unexpired) share
 * link token grants access; edit links are honored on the write path too.
 * Throws 404 when the document does not exist or is not readable by this user.
 */
export async function getDocumentForUser(
  id: string,
  userId: string,
  userEmail: string | undefined,
  shareToken?: string | undefined,
): Promise<Document> {
  // Owner hits can be served from the read cache (permission is static).
  const cached = await getCachedDocument(id)
  if (cached && cached.user_id === userId) return cached

  const { data, error } = await supabase
    .from('documents')
    .select('*')
    .eq('id', id)
    .single()

  if (error) {
    if (error.code === 'PGRST116') {
      const notFound = new Error('Document not found') as Error & { status: number }
      notFound.status = 404
      throw notFound
    }
    throw new Error(`Failed to get document: ${error.message}`)
  }

  const doc = data as Document
  const viaShareLink =
    Boolean(shareToken) &&
    doc.share_token === shareToken &&
    !isShareLinkExpired(doc.share_expires_at)
  // A professor may read a document submitted to one of their classes.
  const canRead =
    doc.user_id === userId ||
    (await hasShareAccess(id, userId, userEmail, 'view')) ||
    viaShareLink ||
    (professorFeaturesEnabled() && (await professorCanReview(userId, id)))

  if (!canRead) {
    const forbidden = new Error('You do not have access to this document') as Error & { status: number }
    forbidden.status = 403
    throw forbidden
  }

  void cacheDocument(doc)
  return doc
}

/**
 * A document's settings without its body (no `content` / `content_json`), with the same access
 * checks as getDocumentForUser. Used where the body is not needed (saving one tab of a document
 * split into tabs), so a long manuscript is not read on every save.
 */
export async function getDocumentMetaForUser(
  id: string,
  userId: string,
  userEmail: string | undefined,
  shareToken?: string | undefined,
): Promise<Document> {
  const { data, error } = await supabase.from('documents').select(LIST_BASE_COLUMNS).eq('id', id).single()
  if (error) {
    if (error.code === 'PGRST116') {
      const notFound = new Error('Document not found') as Error & { status: number }
      notFound.status = 404
      throw notFound
    }
    throw new Error(`Failed to get document: ${error.message}`)
  }
  const doc = { ...(data as unknown as Document), content: '', content_json: null }
  const viaShareLink = Boolean(shareToken) && doc.share_token === shareToken && !isShareLinkExpired(doc.share_expires_at)
  const canRead =
    doc.user_id === userId ||
    (await hasShareAccess(id, userId, userEmail, 'view')) ||
    viaShareLink ||
    (professorFeaturesEnabled() && (await professorCanReview(userId, id)))
  if (!canRead) {
    const forbidden = new Error('You do not have access to this document') as Error & { status: number }
    forbidden.status = 403
    throw forbidden
  }
  return doc
}

/** Whether the user holds at least the given permission level on a document. */
export async function hasShareAccess(
  documentId: string,
  userId: string,
  _userEmail: string | undefined,
  minimum: 'view' | 'comment' | 'edit',
): Promise<boolean> {
  const { data, error } = await supabase
    .from('document_shares')
    .select('permission')
    .eq('document_id', documentId)
    .eq('shared_with', userId)
    .in('permission', minimum === 'edit' ? ['edit'] : minimum === 'comment' ? ['edit', 'comment'] : ['edit', 'comment', 'view'])
    .limit(1)
  if (error) throw new Error(`Failed to check share access: ${error.message}`)
  return (data?.length ?? 0) > 0
}

/** Soft-delete a document (moves it to the trash). */
/**
 * Set the genre partition of a document the user owns (migration 038). `source` records whether
 * the classifier ('auto') or the user ('manual') chose it.
 */
export async function setDocumentGenre(
  id: string,
  userId: string,
  genre: DocumentGenre,
  source: GenreSource,
): Promise<{ genre: DocumentGenre; genre_source: GenreSource }> {
  const { data, error } = await supabase
    .from('documents')
    .update({ genre, genre_source: source })
    .eq('id', id)
    .eq('user_id', userId)
    .select('genre, genre_source')
    .single()

  if (error) {
    if (error.code === 'PGRST116') {
      const notFound = new Error('Document not found') as Error & { status: number }
      notFound.status = 404
      throw notFound
    }
    throw new Error(`Failed to set document genre: ${error.message}`)
  }
  void invalidateDocumentCache(id)
  return data as { genre: DocumentGenre; genre_source: GenreSource }
}

export async function softDeleteDocument(id: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('documents')
    .update({ is_deleted: true, deleted_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', userId)
  if (error) throw new Error(`Failed to trash document: ${error.message}`)
  void invalidateDocumentCache(id)
}

/** Restore a trash document back into the active list. */
export async function restoreDocument(id: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('documents')
    .update({ is_deleted: false, deleted_at: null })
    .eq('id', id)
    .eq('user_id', userId)
  if (error) throw new Error(`Failed to restore document: ${error.message}`)
  void invalidateDocumentCache(id)
}

/** Delete a document's pictures before it is deleted for good, when the user owns it. */
async function removeOwnDocumentImages(id: string, userId: string): Promise<void> {
  const { data } = await supabase.from('documents').select('id').eq('id', id).eq('user_id', userId).maybeSingle()
  if (data) await removeDocumentImages(id)
}

/** Permanently delete a document (owner only, removes the row entirely), and its pictures. */
export async function purgeDocument(id: string, userId: string): Promise<void> {
  await removeOwnDocumentImages(id, userId)
  const { error } = await supabase
    .from('documents')
    .delete()
    .eq('id', id)
    .eq('user_id', userId)
  if (error) throw new Error(`Failed to permanently delete document: ${error.message}`)
  void invalidateDocumentCache(id)
}

/**
 * Resolve a title that does not clash with any of the user's active documents,
 * numbering duplicates "Name (1)", "Name (2)", ... (trashed documents do not count).
 */
export async function resolveUniqueTitle(userId: string, base: string): Promise<string> {
  const clean = base.trim()
  // `_` and `%` are LIKE wildcards; escape them so a title is matched literally.
  const pattern = `${clean.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
  const { data, error } = await supabase
    .from('documents')
    .select('title')
    .eq('user_id', userId)
    .eq('is_deleted', false)
    .ilike('title', pattern)
  if (error) throw new Error(`Failed to check document titles: ${error.message}`)
  return nextUniqueTitle(clean, (data ?? []).map((row: { title: string }) => row.title))
}

export async function createDocument(
  userId: string,
  req: CreateDocumentRequest
): Promise<Document> {
  await assertWithinStorageQuota(userId, contentBytes(req.content, req.content_json))
  const row: Record<string, unknown> = {
    user_id: userId,
    title: req.unique_title ? await resolveUniqueTitle(userId, req.title) : req.title,
    content: req.content ?? '',
    header_content: req.header_content ?? '',
    footer_content: req.footer_content ?? '',
    show_header: req.show_header ?? false,
    show_footer: req.show_footer ?? false,
    header_number_format: req.header_number_format ?? 'none',
    footer_number_format: req.footer_number_format ?? 'none',
    page_size: req.page_size ?? 'short',
    margins: req.margins ?? { top: 1, bottom: 1, left: 1, right: 1 },
    orientation: req.orientation ?? 'portrait',
    formatting_history: [],
    ...(req.formatting_preset
      ? { formatting_preset: req.formatting_preset }
      : {}),
  }
  const layoutColumn = req.page_layout ? { page_layout: req.page_layout } : {}
  // A document created from a preset starts in that preset's genre partition (migration 038).
  const genreColumn = req.formatting_preset ? { genre: genreForPreset(req.formatting_preset) } : {}
  // The editor's JSON of `content` (an import the converter wrote JSON for), loaded in place of the HTML.
  const jsonColumn = req.content_json ? { content_json: req.content_json } : {}

  const full = { ...row, ...layoutColumn, ...jsonColumn, ...genreColumn, preview_snippet: extractPreviewSnippet(req.content ?? '') }
  // Only the light columns come back: echoing a large manuscript's content (13 MB of HTML) doubled the
  // statement's time and ran it past Supabase's statement timeout. The content is what was just sent.
  let sent: Record<string, unknown> = full
  let { data, error } = await supabase.from('documents').insert(full).select(LIST_BASE_COLUMNS).single()

  if (isStatementTimeout(error) && full.content_json) {
    console.warn('createDocument: statement timeout with content_json; retrying with HTML only')
    const withoutJson = { ...full, content_json: null }
    sent = withoutJson
    ;({ data, error } = await supabase.from('documents').insert(withoutJson).select(LIST_BASE_COLUMNS).single())
  }

  if (isStatementTimeout(error)) {
    console.warn('createDocument: statement timeout with full document; retrying with minimal row')
    sent = row
    ;({ data, error } = await supabase.from('documents').insert(row).select(LIST_BASE_COLUMNS).single())
  }

  if (isUndefinedColumnError(error)) {
    // A migration (026 snippet, 032 page layout, 037 content JSON) is missing: retry without those columns.
    sent = row
    ;({ data, error } = await supabase.from('documents').insert(row).select(LIST_BASE_COLUMNS).single())
  }

  if (error || !data) throw new Error(`Failed to create document: ${error?.message ?? 'no row returned'}`)
  return { ...sent, ...data } as Document
}

/**
 * Bytes a document's content counts against the storage quota: its editor JSON when it has one,
 * else its HTML, as `user_storage_bytes` counts it (migration 037).
 */
export function contentBytes(content: string | undefined, contentJson: EditorJson | null | undefined): number {
  return contentJson ? Buffer.byteLength(JSON.stringify(contentJson)) : Buffer.byteLength(content ?? '')
}

/** Copy an update payload without the columns added by later migrations (pre-migration retry). */
function withoutPreviewSnippet(payload: Record<string, unknown>): Record<string, unknown> {
  const clone: Record<string, unknown> = { ...payload }
  delete clone.preview_snippet
  delete clone.content_json
  delete clone.citation_data
  delete clone.page_layout
  delete clone.caption_config
  return clone
}

/**
 * Whether the given user may write to this document: they own it, have an
 * active edit share link, or are listed in document_shares with edit permission.
 */
export async function canEditDocument(doc: Document, userId: string, shareToken?: string): Promise<boolean> {
  return (
    doc.user_id === userId ||
    (Boolean(shareToken) &&
      doc.share_token === shareToken &&
      doc.share_permission === 'edit' &&
      !isShareLinkExpired(doc.share_expires_at)) ||
    (await hasShareAccess(doc.id, userId, undefined, 'edit'))
  )
}

export async function updateDocument(
  id: string,
  userId: string,
  req: UpdateDocumentRequest,
  shareToken?: string | undefined,
): Promise<Document> {
  // Owner and edit/comment collaborators may update. Verified via share access.
  // An unexpired share link with edit permission also permits updates.
  const doc = await getDocumentForUser(id, userId, undefined, shareToken)
  const canWrite =
    doc.user_id === userId ||
    (doc.share_token === shareToken &&
      doc.share_permission === 'edit' &&
      !isShareLinkExpired(doc.share_expires_at)) ||
    (await hasShareAccess(id, userId, undefined, 'edit'))

  if (!canWrite) {
    const forbidden = new Error('You do not have permission to edit this document') as Error & { status: number }
    forbidden.status = 403
    throw forbidden
  }

  // A page that saved before its document finished loading sends the editor's
  // defaults (blank content + "Untitled Document"); never let that replace a
  // real, renamed document. Older cached client bundles can still do this.
  if (isDestructiveBlankOverwrite(doc, req)) {
    const conflict = new Error('Refusing to replace a non-empty document with an empty, untitled one') as Error & { status: number }
    conflict.status = 409
    throw conflict
  }

  // Only growth counts toward the owner's quota; shrinking a document always saves.
  if (req.content !== undefined) {
    await assertWithinStorageQuota(
      doc.user_id,
      contentBytes(req.content, req.content_json) - contentBytes(doc.content, doc.content_json),
    )
  }

  // A document split into tabs (migration 048) keeps each tab in its own row. A whole body sent for
  // it must carry the tab markers: its tabs are re-synced from them. Without markers (an editor that
  // does not know the document has tabs) it would silently drop every tab, so it is refused.
  if (req.content !== undefined && (hasTabBreaks(doc.content) || hasTabBreaks(req.content))) {
    if (!hasTabBreaks(req.content)) {
      const conflict = new Error('This document is split into tabs. Reload it to keep editing.') as Error & { status: number; code: string }
      conflict.status = 409
      conflict.code = 'document_has_tabs'
      throw conflict
    }
    const rest: Record<string, unknown> = { ...req }
    delete rest.content
    delete rest.content_json
    if (Object.keys(rest).length > 0) {
      const { error: restError } = await supabase.from('documents').update(rest).eq('id', id)
      if (restError) throw new Error(`Failed to update document: ${restError.message}`)
    }
    await syncTabsFromBody(doc, req.content, req.content_json)
    await invalidateDocumentCache(id)
    return getDocumentForUser(id, userId, undefined, shareToken)
  }

  // Refresh the grid-preview snippet whenever the content changes. The stored editor JSON is
  // replaced with the JSON sent alongside, or cleared when none was: JSON left over from an
  // earlier save would otherwise load in place of this newer HTML.
  const updates =
    req.content === undefined
      ? req
      : {
          ...req,
          content_json: req.content_json ?? null,
          preview_snippet: extractPreviewSnippet(req.content),
        }

  let { data, error } = await supabase
    .from('documents')
    .update(updates)
    .eq('id', id)
    .select()
    .single()

  if (isUndefinedColumnError(error)) {
    // Migration 026 not applied yet — retry without the snippet column.
    ;({ data, error } = await supabase
      .from('documents')
      .update(withoutPreviewSnippet(updates as Record<string, unknown>))
      .eq('id', id)
      .select()
      .single())
  }

  if (error) throw new Error(`Failed to update document: ${error.message}`)
  void invalidateDocumentCache(id)

  // Snapshot the new state for the undo-lock version history (best-effort).
  const updated = data! as Document
  if (updated.content) {
    const credit = saveCredit(updated.id, userId)
    if (credit) noteContributor(updated.id, credit)
    void snapshotDocumentVersion(updated, 'autosave', false, credit)
  }

  return updated
}

export async function deleteDocument(
  id: string,
  userId: string
): Promise<void> {
  await removeOwnDocumentImages(id, userId)
  const { error } = await supabase
    .from('documents')
    .delete()
    .eq('id', id)
    .eq('user_id', userId)

  if (error) throw new Error(`Failed to delete document: ${error.message}`)
}

/** Minimum time (ms) between consecutive snapshots for the same document. */
const VERSION_THROTTLE_MS = 3000

/** Format state bundled into every version snapshot (stored in editor_prefs). */
export const buildFormatSnapshot = (doc: Document): FormatSnapshot => ({
  formatting_history: Array.isArray(doc.formatting_history)
    ? (doc.formatting_history as string[])
    : [],
  formatting_preset: doc.formatting_preset ?? null,
  header_content: doc.header_content ?? '',
  footer_content: doc.footer_content ?? '',
  show_header: doc.show_header ?? false,
  show_footer: doc.show_footer ?? false,
  header_number_format: doc.header_number_format ?? 'none',
  footer_number_format: doc.footer_number_format ?? 'none',
})

/** Read a format snapshot back from a version's editor_prefs (defensive). */
const readFormatSnapshot = (
  raw: Record<string, unknown> | null | undefined,
): FormatSnapshot => {
  if (!raw || typeof raw !== 'object') {
    return {
      formatting_history: [],
      formatting_preset: null,
      header_content: '',
      footer_content: '',
      show_header: false,
      show_footer: false,
      header_number_format: 'none',
      footer_number_format: 'none',
    }
  }
  const stringArray = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : []
  const stringOf = (value: unknown, fallback: string): string =>
    typeof value === 'string' ? value : fallback
  const boolOf = (value: unknown, fallback: boolean): boolean =>
    typeof value === 'boolean' ? value : fallback
  const numberFormat = (value: unknown): PageNumberFormat =>
    value === 'number' || value === 'roman' || value === 'manuscript' ? value : 'none'

  return {
    formatting_history: stringArray(raw.formatting_history),
    formatting_preset:
      typeof raw.formatting_preset === 'string' ? raw.formatting_preset : null,
    header_content: stringOf(raw.header_content, ''),
    footer_content: stringOf(raw.footer_content, ''),
    show_header: boolOf(raw.show_header, false),
    show_footer: boolOf(raw.show_footer, false),
    header_number_format: numberFormat(raw.header_number_format),
    footer_number_format: numberFormat(raw.footer_number_format),
  }
}

/**
 * Whether a document is due a version snapshot (none in the last VERSION_THROTTLE_MS). Throws when
 * the throttle store cannot be read; callers treat snapshots as best-effort.
 */
export async function versionSnapshotDue(documentId: string): Promise<boolean> {
  const redis = await getRedisClient()
  const raw = await redis.get(`version:${documentId}:last`)
  return !raw || Date.now() - Number(raw) >= VERSION_THROTTLE_MS
}

/** Record that a document was just snapshotted (starts the throttle window), with the text it saved. */
export async function markVersionSnapshot(documentId: string, content?: string): Promise<void> {
  const redis = await getRedisClient()
  await redis.set(`version:${documentId}:last`, String(Date.now()), { EX: 3600 })
  if (content !== undefined) await redis.set(`version:${documentId}:hash`, contentHash(content), { EX: 3600 })
}

const contentHash = (content: string): string => createHash('sha1').update(content).digest('hex')

/**
 * True when `content` is what the last version of `key` already holds: a save that changes nothing
 * (the editors re-saving a version just restored, say) adds no version of its own.
 */
export async function sameAsLastSnapshot(key: string, content: string): Promise<boolean> {
  const redis = await getRedisClient()
  return (await redis.get(`version:${key}:hash`)) === contentHash(content)
}

/** Trailing versions waiting for their throttle window to pass, by throttle key. */
const trailingVersions = new Map<string, ReturnType<typeof setTimeout>>()

/**
 * A save that fell inside the throttle window cut no version, so the last edit of a session (often a
 * collaborator's, saved seconds after someone else's) would reach History only when someone saved
 * again. Cut it once the window has passed, unless a later version already holds that save.
 */
export function scheduleTrailingVersion(key: string, run: () => Promise<void>): void {
  // Unit tests drive saves with mocks; a timer firing into the next test would break it.
  if (process.env.NODE_ENV === 'test' || trailingVersions.has(key)) return
  const throttledAt = Date.now()
  const timer = setTimeout(() => {
    trailingVersions.delete(key)
    void (async () => {
      const redis = await getRedisClient()
      const last = Number(await redis.get(`version:${key}:last`))
      if (last >= throttledAt) return // a later version already includes this save
      await run()
    })().catch(() => { /* best-effort, like every snapshot */ })
  }, VERSION_THROTTLE_MS + 250)
  timer.unref?.()
  trailingVersions.set(key, timer)
}

/** Insert a new version snapshot, throttled to avoid a row per keystroke unless `force`. */
export async function snapshotDocumentVersion(
  doc: Document,
  reason = 'autosave',
  force = false,
  /** Who saved this version; recorded with everyone who edited since the version before. */
  editorId?: string,
): Promise<void> {
  // A tabbed document's row holds only its skeleton: its versions are kept per tab
  // (documentTabModel), and a skeleton restored as a version would empty every tab.
  if (hasTabBreaks(doc.content)) return
  try {
    if (!force && (await sameAsLastSnapshot(doc.id, doc.content))) return
    if (!force && !(await versionSnapshotDue(doc.id))) {
      scheduleTrailingVersion(doc.id, async () => {
        const latest = await getDocumentById(doc.id, doc.user_id)
        await snapshotDocumentVersion(latest, reason, false, editorId)
      })
      return
    }

    const snapshot: Record<string, unknown> = {
      document_id: doc.id,
      user_id: doc.user_id,
      content: doc.content,
      content_json: doc.content_json ?? null,
      title: doc.title,
      word_count: countWords(doc.content),
      page_size: doc.page_size,
      margins: doc.margins ?? null,
      orientation: doc.orientation,
      editor_prefs: buildFormatSnapshot(doc),
      reason,
      ...(await versionAuthorFields(doc, editorId)),
    }
    let { error } = await supabase.from('document_versions').insert(snapshot)
    if (error && /edited_by|contributors/.test(error.message)) {
      // Migration 057 not applied yet: keep the version without its authors.
      delete snapshot.edited_by
      delete snapshot.contributors
      ;({ error } = await supabase.from('document_versions').insert(snapshot))
    }
    if (isUndefinedColumnError(error)) {
      // Migration 037 not applied yet: keep the snapshot without the editor JSON.
      delete snapshot.content_json
      ;({ error } = await supabase.from('document_versions').insert(snapshot))
    }
    if (error) {
      throw new Error(`Failed to snapshot document version: ${error.message}`)
    }
    await markVersionSnapshot(doc.id, doc.content)
  } catch {
    /* Version snapshotting is best-effort and must never break saves. */
  }
}

/**
 * List version snapshots for a document, newest first. With `tabId`, a tabbed document's history
 * of that tab plus its whole-document versions (from before the split); every version without
 * migration 049, which adds per-tab versions.
 */
export async function getDocumentVersions(
  documentId: string,
  userId: string,
  tabId?: string,
  /** Leave out versions older than this (the plan's history window). */
  since?: string,
  userEmail?: string,
  /** The share link the document was opened through, for a collaborator who joined by link. */
  shareToken?: string,
): Promise<DocumentVersion[]> {
  // The owner, or anyone who may edit the shared document (invited or by link), may read its history.
  const doc = await getDocumentForHistory(documentId, userId, userEmail, shareToken)

  // The list leaves out each version's body (content, content_json): for a long manuscript that is
  // megabytes a row, and fifty of them timed the query out, so History could not open at all. A
  // version's body is read on its own when it is compared or restored (getDocumentVersion).
  const list = (forTab: string | undefined, columns: string) => {
    let query = supabase.from('document_versions').select(columns).eq('document_id', doc.id)
    if (since) query = query.gte('created_at', since)
    return (forTab ? query.or(`tab_id.eq.${forTab},tab_id.is.null`) : query).order('created_at', { ascending: false }).limit(50)
  }
  let { data, error } = await list(tabId, VERSION_LIST_COLUMNS_WITH_AUTHORS)
  // Without the author columns (migration 057 not run yet), list the versions without them.
  if (isUndefinedColumnError(error)) ({ data, error } = await list(tabId, VERSION_LIST_COLUMNS))
  // A database without the tab columns (migration 048 not run yet) lists every version without them.
  if (isUndefinedColumnError(error)) ({ data, error } = await list(undefined, VERSION_LIST_COLUMNS_BEFORE_TABS))

  if (error) throw new Error(`Failed to list document versions: ${error.message}`)
  const versions = ((data as unknown as DocumentVersion[] | null) || []).map((version) => ({ ...version, content: version.content ?? '' }))
  // Versions saved before authors were recorded (or before migration 057): on a document never
  // shared, only its owner could have edited them.
  if (versions.some((version) => !version.edited_by && !(version.contributors?.length))) {
    const shared = await isDocumentShared(doc).catch(() => true)
    if (!shared) {
      for (const version of versions) {
        if (!version.edited_by && !(version.contributors?.length)) {
          version.edited_by = doc.user_id
          version.contributors = [doc.user_id]
        }
      }
    }
  }
  return withAuthorNames(versions)
}

/** Add display names for each version's editor and contributors. */
async function withAuthorNames(versions: DocumentVersion[]): Promise<DocumentVersion[]> {
  const ids = versions.flatMap((version) => [version.edited_by ?? null, ...(version.contributors ?? [])]).filter((id): id is string => Boolean(id))
  if (ids.length === 0) return versions
  const names = await namesFor(ids).catch(() => new Map<string, string>())
  return versions.map((version) => ({
    ...version,
    edited_by_name: version.edited_by ? names.get(version.edited_by) ?? null : null,
    contributor_names: (version.contributors ?? []).map((id) => ({ id, name: names.get(id) ?? 'Someone' })),
  }))
}

/**
 * The document, when the user may read or restore its history: its owner, or a collaborator who may
 * edit it, invited or through an edit link (`shareToken`). Anyone else gets 404, as for any
 * document they cannot see.
 */
async function getDocumentForHistory(documentId: string, userId: string, userEmail?: string, shareToken?: string): Promise<Document> {
  try {
    return await getDocumentById(documentId, userId)
  } catch (error) {
    if ((error as { status?: number }).status !== 404) throw error
  }
  const doc = await getDocumentForUser(documentId, userId, userEmail, shareToken)
  if (!(await canEditDocument(doc, userId, shareToken))) {
    throw Object.assign(new Error('Document not found'), { status: 404 })
  }
  return doc
}

const VERSION_LIST_COLUMNS_BEFORE_TABS =
  'version_id, document_id, user_id, title, word_count, version_number, page_size, margins, orientation, editor_prefs, reason, created_at'
const VERSION_LIST_COLUMNS = `${VERSION_LIST_COLUMNS_BEFORE_TABS}, tab_id, tab_title`
const VERSION_LIST_COLUMNS_WITH_AUTHORS = `${VERSION_LIST_COLUMNS}, edited_by, contributors`

/** One version with its body, for comparing or restoring it; whoever may read the history. */
export async function getDocumentVersion(
  documentId: string,
  userId: string,
  versionId: string,
  userEmail?: string,
  shareToken?: string,
): Promise<DocumentVersion> {
  const doc = await getDocumentForHistory(documentId, userId, userEmail, shareToken)
  const { data, error } = await supabase
    .from('document_versions')
    .select('*')
    .eq('document_id', doc.id)
    .eq('version_id', versionId)
    .maybeSingle()
  if (error) throw new Error(`Failed to read the version: ${error.message}`)
  if (!data) throw Object.assign(new Error('Version not found'), { status: 404 })
  return data as DocumentVersion
}

/**
 * Save the document as it is now as a named version ("Before the assistant: page setup"), however
 * recently the last one was taken, so the history always has the moment before a big change.
 * The owner or an editor, like the history itself. A tabbed document is checkpointed one tab at a time
 * (documentTabModel.checkpointTab); for it this returns the document without saving anything.
 */
export async function checkpointDocumentVersion(documentId: string, userId: string, reason: string, shareToken?: string): Promise<Document> {
  const doc = await getDocumentForHistory(documentId, userId, undefined, shareToken)
  if (!hasTabBreaks(doc.content)) await snapshotDocumentVersion(doc, reason, true, userId)
  return doc
}

/** Fetch a single version snapshot; whoever may read the history (owner or editor). */
export async function getDocumentVersionById(
  documentId: string,
  versionId: string,
  userId: string,
  shareToken?: string,
): Promise<DocumentVersion> {
  await getDocumentForHistory(documentId, userId, undefined, shareToken)

  const { data, error } = await supabase
    .from('document_versions')
    .select('*')
    .eq('document_id', documentId)
    .eq('version_id', versionId)
    .single()

  if (error) {
    const notFound = new Error('Document version not found') as Error & { status: number }
    notFound.status = 404
    throw notFound
  }
  return data
}

/**
 * Restore a snapshot onto the document (newest state presumes latest content). The owner or any
 * editor may restore, as in Google Docs; a collaborator who joined by link passes its `shareToken`.
 */
export async function restoreDocumentVersion(
  documentId: string,
  versionId: string,
  userId: string,
  shareToken?: string,
): Promise<Document> {
  const doc = await getDocumentForHistory(documentId, userId, undefined, shareToken)
  const version = await getDocumentVersionById(documentId, versionId, userId, shareToken)
  const reload = () => getDocumentForUser(documentId, userId, undefined, shareToken)
  // A version of one tab restores that tab only (migration 049).
  // The restore is a version of its own, saved by whoever restored, so History shows who went back to what.
  const reason = `${RESTORED_PREFIX}${version.created_at}`
  if (version.tab_id) {
    await restoreTabVersion(doc, { ...version, tab_id: version.tab_id })
    await invalidateDocumentCache(documentId)
    await checkpointTab(doc, version.tab_id, reason, userId).catch(() => undefined)
    return reload()
  }
  const prefs = readFormatSnapshot(version.editor_prefs)

  // Edits made since the last version would be lost by the restore: keep them as a version first.
  if (!(await sameAsLastSnapshot(doc.id, doc.content).catch(() => false))) await snapshotDocumentVersion(doc, 'autosave', true)

  // A version saved before migration 037 has no JSON, so the restored HTML must load on its own:
  // null clears whatever JSON the document held.
  const restored: Record<string, unknown> = {
    content: version.content,
    content_json: version.content_json ?? null,
    title: version.title,
    page_size: version.page_size ?? undefined,
    margins: version.margins ?? undefined,
    orientation: version.orientation ?? undefined,
    header_content: prefs.header_content,
    footer_content: prefs.footer_content,
    show_header: prefs.show_header,
    show_footer: prefs.show_footer,
    header_number_format: prefs.header_number_format,
    footer_number_format: prefs.footer_number_format,
    formatting_history: prefs.formatting_history,
    formatting_preset: prefs.formatting_preset,
  }
  const restore = (payload: Record<string, unknown>) =>
    supabase.from('documents').update(payload).eq('id', documentId).eq('user_id', doc.user_id).select().single()

  let { data, error } = await restore(restored)
  if (isUndefinedColumnError(error)) {
    // Migration 037 not applied yet: restore without the editor JSON column.
    delete restored.content_json
    ;({ data, error } = await restore(restored))
  }

  if (error) throw new Error(`Failed to restore document version: ${error.message}`)
  void invalidateDocumentCache(documentId)

  // The restored body's tab markers decide the tabs: a version taken while the document had tabs
  // brings them back, one taken before the split leaves it untabbed. Before migration 048 there
  // are no tabs to sync.
  const restoredDoc = data! as Document
  try {
    await syncTabsFromBody(restoredDoc, version.content, version.content_json ?? null)
  } catch (syncError) {
    if ((syncError as { code?: string }).code !== 'tabs_unavailable') throw syncError
  }
  if (hasTabBreaks(version.content)) {
    await invalidateDocumentCache(documentId)
    return reload()
  }
  await snapshotDocumentVersion(restoredDoc, reason, true, userId)
  return restoredDoc
}

/** The reason of a version recorded by a restore: this prefix, then when the restored version was saved. */
export const RESTORED_PREFIX = 'restored:'
