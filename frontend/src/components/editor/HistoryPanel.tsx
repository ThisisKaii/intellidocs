import { useEffect, useRef, useState } from 'react'
import { Bookmark, Clock, Eye, RotateCcw, History, Diff, Palette, Users } from 'lucide-react'
import { VersionSnapshotViewer } from './VersionSnapshotViewer'
import { useAuth } from '@/hooks/useAuth'
import { PLANS } from '@/lib/planFeatures'
import { api, type DocumentVersion } from '@/services/api'
import { diffToHtml } from '@/lib/htmlDiff'
import { readFormatSnapshot } from '@/lib/formatSnapshot'
import { DOCUMENT_SAVED_EVENT, type DocumentSavedDetail } from '@/lib/documentSavedEvent'

interface HistoryPanelProps {
  documentId: string | undefined
  /** The full HTML of the document as it is now; never a shortened summary. */
  currentHtml: string
  /**
   * For a document split into tabs: the whole current document (all tabs), loaded when a
   * comparison is asked for — versions hold the whole document, the editor only one tab.
   */
  loadCurrentHtml?: () => Promise<string>
  /** The tab open in a document split into tabs: its versions are listed (tabs are versioned one by one). */
  tabId?: string | null
  onRestored: (version: DocumentVersion) => void
  /** Insert HTML taken from an old version at the cursor of the current document. */
  onInsertHtml?: (html: string) => void
}

/** The reason of a snapshot the user named (the server counts these against the plan). */
const NAMED_PREFIX = 'Named: '

/** Format a Supabase timestamptz into a short human-readable stamp. */
function formatStamp(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** Why a version was saved, in words; null for an ordinary autosave (most of the list). */
export function versionReasonLabel(reason: string | null | undefined): string | null {
  if (!reason || reason === 'autosave') return null
  if (reason === 'preset') return 'Saved when a formatting preset was applied'
  if (reason === 'before_tab_deleted') return 'Saved before a tab was deleted'
  if (reason.startsWith(NAMED_PREFIX)) return `Snapshot: ${reason.slice(NAMED_PREFIX.length)}`
  // Named versions ("Before the assistant: Page setup (…)"): the change, as it was described.
  const assistant = /^Before the assistant:\s*(.+)$/s.exec(reason)
  return assistant ? `Before the assistant changed: ${assistant[1]}` : reason
}

/** Everyone who edited a shared document, with their latest edit, newest first. */
export function contributorSummary(versions: DocumentVersion[]): Array<{ id: string; name: string; lastEdit: string }> {
  const people = new Map<string, { id: string; name: string; lastEdit: string }>()
  for (const version of versions) {
    for (const person of version.contributor_names ?? []) {
      const known = people.get(person.id)
      if (!known || version.created_at > known.lastEdit) people.set(person.id, { ...person, lastEdit: version.created_at })
    }
  }
  return Array.from(people.values()).sort((a, b) => b.lastEdit.localeCompare(a.lastEdit))
}

/**
 * Undo-lock version history (plan points 22–23): lists autosave snapshots with
 * word counts and a "Show Changes" toggle that renders a green/red word diff
 * against the current document. Restores are validated server-side.
 */
export default function HistoryPanel({
  documentId,
  currentHtml,
  loadCurrentHtml,
  tabId,
  onRestored,
  onInsertHtml,
}: HistoryPanelProps): JSX.Element {
  const { user } = useAuth()
  const canTake = PLANS[user?.plan ?? 'free'].features.snapshotInsert
  const [viewing, setViewing] = useState<DocumentVersion | null>(null)
  const [naming, setNaming] = useState(false)
  const [snapshotName, setSnapshotName] = useState('')
  const [savingSnapshot, setSavingSnapshot] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [versions, setVersions] = useState<DocumentVersion[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)
  const [restoringId, setRestoringId] = useState<string | null>(null)
  const [diffingId, setDiffingId] = useState<string | null>(null)
  const [diffHtml, setDiffHtml] = useState<string | null>(null)
  // A reload after a save refreshes the list in place, without the "Loading history…" flash.
  const quietReloadRef = useRef(false)

  useEffect(() => {
    if (!documentId) return
    let cancelled = false
    if (!quietReloadRef.current) setLoading(true)
    quietReloadRef.current = false
    void api.documents
      .versions(documentId, tabId)
      .then((list) => {
        if (!cancelled) setVersions(list)
      })
      .catch(() => {
        if (!cancelled) setError('Could not load version history.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [documentId, tabId, reloadKey])

  // New versions appear without reopening the panel: reload shortly after each save of this
  // document (the server writes the version just after it answers the save).
  useEffect(() => {
    if (!documentId) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const onSaved = (event: Event): void => {
      if ((event as CustomEvent<DocumentSavedDetail>).detail?.documentId !== documentId) return
      clearTimeout(timer)
      timer = setTimeout(() => {
        quietReloadRef.current = true
        setReloadKey((key) => key + 1)
      }, 1500)
    }
    window.addEventListener(DOCUMENT_SAVED_EVENT, onSaved)
    return () => {
      clearTimeout(timer)
      window.removeEventListener(DOCUMENT_SAVED_EVENT, onSaved)
    }
  }, [documentId])

  /** Save the document as it is now under a name the user chose. */
  async function saveNamedSnapshot(): Promise<void> {
    const name = snapshotName.trim()
    if (!documentId || name.length < 1) return
    setSavingSnapshot(true)
    setError(null)
    try {
      await api.documents.checkpoint(documentId, `${NAMED_PREFIX}${name.slice(0, 180)}`, tabId)
      setNaming(false)
      setSnapshotName('')
      setReloadKey((key) => key + 1)
    } catch (err) {
      // Over the plan's limit the plan chooser opens; anything else is shown here.
      if ((err as { status?: number }).status !== 402) setError('Could not save the snapshot. Try again.')
    } finally {
      setSavingSnapshot(false)
    }
  }

  /** The version with its text: the history list leaves each version's text out. */
  async function withBody(v: DocumentVersion): Promise<DocumentVersion> {
    return v.content || !documentId ? v : api.documents.version(documentId, v.version_id)
  }

  async function handleRestore(v: DocumentVersion): Promise<void> {
    if (!documentId) return
    setRestoringId(v.version_id)
    try {
      const full = await withBody(v)
      await api.documents.restoreVersion(documentId, v.version_id)
      onRestored(full)
    } catch {
      setError('Restore failed. Try again.')
    } finally {
      setRestoringId(null)
    }
  }

  async function toggleDiff(v: DocumentVersion): Promise<void> {
    if (diffingId === v.version_id) {
      setDiffingId(null)
      setDiffHtml(null)
      return
    }
    setDiffingId(v.version_id)
    try {
      // A tab's version is compared with that tab; a whole-document version with the whole document.
      const current = !v.tab_id && loadCurrentHtml ? await loadCurrentHtml() : currentHtml
      setDiffHtml(diffToHtml((await withBody(v)).content, current))
    } catch {
      setError('Could not load the document to compare.')
      setDiffingId(null)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem', padding: '0.5rem 0.75rem 1rem' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.5rem 0.625rem',
          borderRadius: '0.5rem',
          backgroundColor: 'var(--secondary)',
          fontSize: '0.75rem',
          color: 'var(--muted-foreground)',
          lineHeight: 1.4,
        }}
      >
        <History style={{ width: '14px', height: '14px', flexShrink: 0, color: 'var(--primary)' }} />
        <span>
          Autosave snapshots capture the text plus the document formatting (page setup, headers/footers, formatting history). Before the assistant makes a big change, the document is saved here with a note saying what the change was, so you can Restore to just before it. “Show Changes” compares a snapshot to the current text — additions in green, removals struck through red. Restore rolls back both text and formatting.
        </span>
      </div>

      {naming ? (
        <form
          onSubmit={(event) => { event.preventDefault(); void saveNamedSnapshot() }}
          style={{ display: 'flex', gap: '0.375rem' }}
        >
          <input
            autoFocus
            value={snapshotName}
            onChange={(event) => setSnapshotName(event.target.value)}
            placeholder="Name this snapshot, e.g. Before adviser's comments"
            maxLength={180}
            data-testid="snapshot-name"
            className="settings-input"
            style={{ flex: 1, height: '2rem', fontSize: '0.75rem' }}
          />
          <button type="submit" disabled={savingSnapshot || !snapshotName.trim()} className="btn-primary" style={{ fontSize: '0.75rem', padding: '0 0.75rem' }}>Save</button>
          <button type="button" onClick={() => setNaming(false)} style={diffButtonStyle(false)}>Cancel</button>
        </form>
      ) : (
        <button type="button" onClick={() => setNaming(true)} style={{ ...diffButtonStyle(false), alignSelf: 'flex-start' }} data-testid="save-snapshot">
          <Bookmark style={{ width: '12px', height: '12px' }} /> Save snapshot
        </button>
      )}

      {error && (
        <p style={{ fontSize: '0.75rem', color: 'var(--destructive)', margin: 0 }}>{error}</p>
      )}

      {/* Shared documents only: who has edited, newest first. */}
      {contributorSummary(versions).length > 0 && (
        <div data-testid="history-contributors" style={{ padding: '0.5rem 0.625rem', borderRadius: '0.5rem', border: '1px solid var(--border)', backgroundColor: 'var(--card)' }}>
          <p style={{ margin: '0 0 0.375rem', display: 'flex', alignItems: 'center', gap: '0.375rem', fontSize: '0.75rem', fontWeight: 600 }}>
            <Users style={{ width: '13px', height: '13px', color: 'var(--primary)' }} /> Contributors
          </p>
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            {contributorSummary(versions).map((person) => (
              <li key={person.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', fontSize: '0.6875rem' }}>
                <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{person.name}</span>
                <span style={{ color: 'var(--muted-foreground)', flexShrink: 0 }}>last edit {formatStamp(person.lastEdit)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {loading ? (
        <p style={{ fontSize: '0.75rem', color: 'var(--muted-foreground)', margin: 0 }}>Loading history…</p>
      ) : versions.length === 0 ? (
        <p style={{ fontSize: '0.75rem', color: 'var(--muted-foreground)', margin: 0 }}>
          No snapshots yet. Versions are captured automatically as you edit.
        </p>
      ) : (
        versions.map((v, idx) => {
          const delta =
            v.word_count != null && idx + 1 < versions.length && versions[idx + 1].word_count != null
              ? v.word_count - (versions[idx + 1].word_count ?? 0)
              : null
          const snapshot = readFormatSnapshot(v.editor_prefs)
          const hasFormatState =
            snapshot.formatting_history.length > 0 ||
            snapshot.formatting_preset != null ||
            snapshot.show_header ||
            snapshot.show_footer ||
            snapshot.header_number_format !== 'none' ||
            snapshot.footer_number_format !== 'none'
          return (
            <div key={v.version_id} style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
              <div
                data-testid="version-card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.375rem',
                  padding: '0.5rem 0.625rem',
                  borderRadius: '0.5rem',
                  border: '1px solid var(--border)',
                  backgroundColor: 'var(--card)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
                <Clock style={{ width: '14px', height: '14px', color: 'var(--muted-foreground)', flexShrink: 0, marginTop: '1px' }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ margin: 0, fontSize: '0.75rem', fontWeight: 600, color: 'var(--foreground)' }}>
                    {v.version_number ? `Version ${v.version_number} — ` : ''}
                    {formatStamp(v.created_at)}
                    {v.tab_id ? ` · ${v.tab_title ?? 'Tab'}` : tabId ? ' · Whole document' : ''}
                    {delta != null && delta !== 0 && (
                      <span style={{ fontWeight: 500 }}>
                        {' '}
                        {delta > 0
                          ? `(+${delta} words)`
                          : `(${delta} words)`}
                      </span>
                    )}
                    {hasFormatState && (
                      <span
                        title="This snapshot stores the document formatting applied at that time — Restore will roll back to it too."
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.2rem',
                          marginLeft: '0.5rem',
                          fontSize: '0.625rem',
                          fontWeight: 600,
                          color: 'var(--primary)',
                          border: '1px solid var(--primary)',
                          borderRadius: '999px',
                          padding: '0 0.375rem',
                          verticalAlign: 'middle',
                        }}
                      >
                        <Palette style={{ width: '9px', height: '9px' }} />
                        {snapshot.formatting_preset ?? 'Format'}
                      </span>
                    )}
                  </p>
                  {versionReasonLabel(v.reason) && (
                    <p
                      title={versionReasonLabel(v.reason) ?? undefined}
                      style={{
                        margin: '0.125rem 0',
                        fontSize: '0.6875rem',
                        fontWeight: 600,
                        lineHeight: 1.35,
                        color: 'var(--primary)',
                        overflow: 'hidden',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                      }}
                    >
                      {versionReasonLabel(v.reason)}
                    </p>
                  )}
                  {(v.contributor_names?.length ?? 0) > 0 && (
                    <p data-testid="version-authors" style={{ margin: '0.125rem 0', display: 'flex', alignItems: 'flex-start', gap: '0.25rem', fontSize: '0.6875rem', color: 'var(--foreground)' }}>
                      <Users style={{ width: '11px', height: '11px', color: 'var(--muted-foreground)', flexShrink: 0 }} />
                      <span style={{ overflowWrap: 'anywhere' }}>
                        Edited by {(v.contributor_names ?? []).map((person) => person.name).join(', ')}
                      </span>
                    </p>
                  )}
                  <p style={{ margin: 0, fontSize: '0.65625rem', color: 'var(--muted-foreground)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {/* The list comes without each version's text (see api.documents.version). */}
                    {(v.content ? v.content.replace(/<[^>]+>/g, '').slice(0, 60) : v.word_count === 0 ? '' : v.tab_title ?? v.title) || '(empty)'}
                    {v.word_count != null && <> · {v.word_count} words</>}
                  </p>
                </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: '0.375rem' }}>
                <button
                  type="button"
                  onClick={() => setViewing(v)}
                  style={diffButtonStyle(viewing?.version_id === v.version_id)}
                  title="Open this version read only, to copy something from it"
                  data-testid="view-version"
                >
                  <Eye style={{ width: '12px', height: '12px' }} />
                  View
                </button>
                <button
                  type="button"
                  onClick={() => void toggleDiff(v)}
                  style={diffButtonStyle(diffingId === v.version_id)}
                >
                  <Diff style={{ width: '12px', height: '12px' }} />
                  Changes
                </button>
                <button
                  type="button"
                  onClick={() => void handleRestore(v)}
                  disabled={restoringId === v.version_id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    fontSize: '0.6875rem',
                    fontWeight: 600,
                    padding: '0.25rem 0.5rem',
                    borderRadius: '0.375rem',
                    border: '1px solid var(--border)',
                    backgroundColor: 'transparent',
                    color: 'var(--foreground)',
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    flexShrink: 0,
                  }}
                >
                  <RotateCcw style={{ width: '12px', height: '12px' }} />
                  Restore
                </button>
                </div>
              </div>
              {diffingId === v.version_id && diffHtml && (
                <div
                  className="history-diff"
                  // Rendered from a sanitized token sequence produced by diffWords.
                  dangerouslySetInnerHTML={{ __html: diffHtml }}
                />
              )}
            </div>
          )
        })
      )}
      {viewing && documentId && (
        <VersionSnapshotViewer
          documentId={documentId}
          version={viewing}
          currentHtml={currentHtml}
          canTake={canTake}
          onInsert={(html) => onInsertHtml?.(html)}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  )
}

/** Style helper for the "Show Changes" toggle button. */
function diffButtonStyle(active: boolean): React.CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.25rem',
    fontSize: '0.6875rem',
    fontWeight: 600,
    padding: '0.25rem 0.5rem',
    borderRadius: '0.375rem',
    border: '1px solid var(--border)',
    backgroundColor: active ? 'var(--secondary)' : 'transparent',
    color: active ? 'var(--primary)' : 'var(--foreground)',
    cursor: 'pointer',
    fontFamily: 'inherit',
    flexShrink: 0,
    whiteSpace: 'nowrap',
  }
}