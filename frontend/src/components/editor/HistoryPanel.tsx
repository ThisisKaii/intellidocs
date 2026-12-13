import { useEffect, useRef, useState } from 'react'
import { Bookmark, ChevronRight, Clock, Eye, RotateCcw, History, Diff, Palette, Users } from 'lucide-react'
import { VersionSnapshotViewer } from './VersionSnapshotViewer'
import { useAuth } from '@/hooks/useAuth'
import { PLANS } from '@/lib/planFeatures'
import { api, type DocumentVersion } from '@/services/api'
import { diffBlocks, type BlockDiff } from '@/lib/blockDiff'
import { ChangeList } from './ChangeList'
import { groupVersionSessions, sessionLabel, versionBeforeSession, type VersionSession } from '@/lib/versionSessions'
import { authorColor } from '@/lib/authorColors'
import { readFormatSnapshot } from '@/lib/formatSnapshot'
import { DOCUMENT_SAVED_EVENT, type DocumentSavedDetail } from '@/lib/documentSavedEvent'
import { ConfirmDialog } from '@/components/settings/ConfirmDialog'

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
  /** The share link a collaborator opened the document through: the server checks it for history access. */
  shareToken?: string | null
  /** The page of the current document each text is on (null when it is not found), to say where a change is. */
  findPages?: (texts: Array<string | null>) => Array<number | null>
}

/** The reason of a snapshot the user named (the server counts these against the plan). */
const NAMED_PREFIX = 'Named: '
/** The reason of a version a restore saved: this prefix, then when the restored version was saved (server). */
const RESTORED_PREFIX = 'restored:'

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
  if (reason.startsWith(RESTORED_PREFIX)) {
    const when = new Date(reason.slice(RESTORED_PREFIX.length))
    return Number.isNaN(when.getTime()) ? 'Restored an earlier version' : `Restored the version from ${formatStamp(when.toISOString())}`
  }
  // Named versions ("Before the assistant: Page setup (…)"): the change, as it was described.
  const assistant = /^Before the assistant:\s*(.+)$/s.exec(reason)
  return assistant ? `Before the assistant changed: ${assistant[1]}` : reason
}

/** A person's colour dot, as Google Docs marks each editor in version history. */
function AuthorDot({ id }: { id: string }): JSX.Element {
  return (
    <span
      aria-hidden="true"
      data-testid="author-dot"
      style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', backgroundColor: authorColor(id), flexShrink: 0 }}
    />
  )
}

/** The people of a version, the one who saved it first. */
export function versionAuthors(version: DocumentVersion): Array<{ id: string; name: string }> {
  const people = [...(version.contributor_names ?? [])]
  const saver = people.findIndex((person) => person.id === version.edited_by)
  if (saver > 0) people.unshift(...people.splice(saver, 1))
  return people
}

/** A comparison shown under a version: the changes, or a note why there is nothing to compare. */
interface Comparison {
  diff: BlockDiff | null
  /** The colour of the person who saved the version, for its own changes. */
  color?: string
  pages?: Array<number | null>
  note?: string
  /** A line above the changes, saying what they are compared with when that is not the obvious. */
  lead?: string
}

/** What a comparison shows: the changes made in a version, or the version against the document now. */
type DiffMode = 'version' | 'now'

/** The same versions with the same authors: a background reload that changes nothing keeps the list. */
function sameVersions(a: DocumentVersion[], b: DocumentVersion[]): boolean {
  const key = (list: DocumentVersion[]): string =>
    list.map((v) => `${v.version_id}:${v.edited_by ?? ''}:${(v.contributor_names ?? []).map((p) => p.id).join(',')}`).join('|')
  return a.length === b.length && key(a) === key(b)
}

/** Everyone who edited the document, with their latest edit, newest first. */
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
  shareToken,
  findPages,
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
  // The version waiting for the user to confirm its restore, and what to do once it is restored.
  const [confirmRestore, setConfirmRestore] = useState<{ version: DocumentVersion; after?: () => void } | null>(null)
  const [diffingId, setDiffingId] = useState<string | null>(null)
  const [comparison, setComparison] = useState<Comparison | null>(null)
  const [diffMode, setDiffMode] = useState<DiffMode>('version')
  const [openSessions, setOpenSessions] = useState<Set<string>>(() => new Set())
  // A reload after a save refreshes the list in place, without the "Loading history…" flash.
  const quietReloadRef = useRef(false)

  useEffect(() => {
    if (!documentId) return
    let cancelled = false
    const quiet = quietReloadRef.current
    if (!quiet) setLoading(true)
    quietReloadRef.current = false
    void api.documents
      .versions(documentId, tabId, shareToken)
      .then((list) => {
        if (cancelled) return
        setError(null)
        setVersions((old) => (sameVersions(old, list) ? old : list))
      })
      .catch(() => {
        // A failed background check keeps the list shown; only a first load reports it.
        if (!cancelled && !quiet) setError('Could not load version history.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [documentId, tabId, reloadKey, shareToken])

  // New versions appear without reopening the panel: reload shortly after each save of this
  // document (the server writes the version just after it answers the save).
  useEffect(() => {
    if (!documentId) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let later: ReturnType<typeof setTimeout> | undefined
    const quietReload = (): void => {
      quietReloadRef.current = true
      setReloadKey((key) => key + 1)
    }
    const onSaved = (event: Event): void => {
      if ((event as CustomEvent<DocumentSavedDetail>).detail?.documentId !== documentId) return
      clearTimeout(timer)
      clearTimeout(later)
      timer = setTimeout(quietReload, 1500)
      // A save made right after another becomes a version a few seconds later (the server's throttle).
      later = setTimeout(quietReload, 5000)
    }
    // Anything missed (a collaborator on another connection, a version cut late): check now and then
    // while the page is in view, and as soon as it comes back into view.
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') quietReload()
    }, 20000)
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') quietReload()
    }
    window.addEventListener(DOCUMENT_SAVED_EVENT, onSaved)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearTimeout(timer)
      clearTimeout(later)
      clearInterval(poll)
      window.removeEventListener(DOCUMENT_SAVED_EVENT, onSaved)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [documentId])

  /** Save the document as it is now under a name the user chose. */
  async function saveNamedSnapshot(): Promise<void> {
    const name = snapshotName.trim()
    if (!documentId || name.length < 1) return
    setSavingSnapshot(true)
    setError(null)
    try {
      await api.documents.checkpoint(documentId, `${NAMED_PREFIX}${name.slice(0, 180)}`, tabId, shareToken)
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
    return v.content || !documentId ? v : api.documents.version(documentId, v.version_id, shareToken)
  }

  async function handleRestore(v: DocumentVersion): Promise<void> {
    if (!documentId) return
    setRestoringId(v.version_id)
    try {
      const full = await withBody(v)
      await api.documents.restoreVersion(documentId, v.version_id, shareToken)
      onRestored(full)
    } catch {
      setError('Restore failed. Try again.')
    } finally {
      setRestoringId(null)
    }
  }

  /**
   * Shows a version's changes. By default, as Google Docs does, what changed in that version (against
   * the version before it), highlighted in the colour of the person who saved it; "Compared with now"
   * shows the version against the current document instead.
   */
  async function showDiff(v: DocumentVersion, index: number, mode: DiffMode): Promise<void> {
    setDiffingId(v.version_id)
    setDiffMode(mode)
    setComparison(null)
    const compare = (older: string, newer: string, color?: string): Comparison => {
      const diff = diffBlocks(older, newer)
      return { diff, color, pages: findPages?.(diff.hunks.map((hunk) => hunk.anchor)) }
    }
    try {
      const body = (await withBody(v)).content
      if (mode === 'now') {
        // A tab's version is compared with that tab; a whole-document version with the whole document.
        const current = !v.tab_id && loadCurrentHtml ? await loadCurrentHtml() : currentHtml
        setComparison(compare(body, current))
        return
      }
      // The version before this one of the same tab (or of the whole document). The oldest version
      // in the list has none to compare with: say so, instead of showing all of its text as new.
      const previous = versions.slice(index + 1).find((other) => (other.tab_id ?? null) === (v.tab_id ?? null))
      if (!previous) {
        setComparison({ diff: null, note: 'This is the oldest version in your history, so there is no earlier version to compare it with. Use "Compared with now" to see what changed since.' })
        return
      }
      const before = (await withBody(previous)).content
      const saver = versionAuthors(v)[0]
      setComparison(compare(before, body, saver ? authorColor(saver.id) : undefined))
    } catch {
      setError('Could not load the versions to compare.')
      setDiffingId(null)
    }
  }

  /** Everything changed in a session: its last version against the version before the session. */
  async function toggleSessionDiff(session: VersionSession): Promise<void> {
    const key = `session:${session.key}`
    if (diffingId === key) {
      setDiffingId(null)
      setComparison(null)
      return
    }
    setDiffingId(key)
    setComparison(null)
    try {
      const earlier = versionBeforeSession(versions, session)
      const body = (await withBody(session.versions[0])).content
      // The first session has nothing before it: what changed during it, from its first version on.
      const first = session.versions[session.versions.length - 1]
      const before = earlier ?? (session.versions.length > 1 ? first : null)
      if (!before) {
        setComparison({ diff: null, note: 'This is the first version in your history, so there is nothing earlier to compare it with. Open it and use "Compared with now" instead.' })
        return
      }
      const diff = diffBlocks((await withBody(before)).content, body)
      const people = contributorSummary(session.versions)
      setComparison({
        diff,
        color: people.length === 1 ? authorColor(people[0].id) : undefined,
        pages: findPages?.(diff.hunks.map((hunk) => hunk.anchor)),
        lead: earlier ? undefined : `The first session in your history: the changes since its first version (${formatStamp(first.created_at)}).`,
      })
    } catch {
      setError('Could not load the versions to compare.')
      setDiffingId(null)
    }
  }

  async function toggleDiff(v: DocumentVersion, index: number): Promise<void> {
    if (diffingId === v.version_id) {
      setDiffingId(null)
      setComparison(null)
      return
    }
    await showDiff(v, index, 'version')
  }

  /** One version: a leaf of its session, or on its own when it is the only version of its session. */
  function renderVersion(v: DocumentVersion, idx: number): JSX.Element {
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
                  {versionAuthors(v).length > 0 && (
                    <p data-testid="version-authors" style={{ margin: '0.125rem 0', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.25rem 0.5rem', fontSize: '0.6875rem', color: 'var(--foreground)' }}>
                      <span style={{ color: 'var(--muted-foreground)' }}>Edited by</span>
                      {versionAuthors(v).map((person) => (
                        <span key={person.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', overflowWrap: 'anywhere' }}>
                          <AuthorDot id={person.id} />
                          {person.name}
                        </span>
                      ))}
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
                  onClick={() => void toggleDiff(v, idx)}
                  title="What changed in this version, in the colour of who changed it"
                  style={diffButtonStyle(diffingId === v.version_id)}
                >
                  <Diff style={{ width: '12px', height: '12px' }} />
                  Changes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRestore({ version: v })}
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
              {diffingId === v.version_id && comparison && (
                <div data-testid="version-diff" style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
                  <div className="history-diff-head">
                    {diffMode === 'version' && versionAuthors(v)[0] ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        Changes by <AuthorDot id={versionAuthors(v)[0].id} />
                        <strong style={{ color: 'var(--foreground)' }}>{versionAuthors(v)[0].name}</strong>
                        {versionAuthors(v).length > 1 && <> · also edited: {versionAuthors(v).slice(1).map((p) => p.name).join(', ')}</>}
                      </span>
                    ) : (
                      <span>{diffMode === 'version' ? 'Changes in this version' : 'This version compared with the document now'}</span>
                    )}
                    <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: '0.25rem' }}>
                      <button type="button" style={diffButtonStyle(diffMode === 'version')} onClick={() => void showDiff(v, idx, 'version')}>This version</button>
                      <button type="button" style={diffButtonStyle(diffMode === 'now')} onClick={() => void showDiff(v, idx, 'now')}>Compared with now</button>
                    </span>
                  </div>
                  {renderComparison(comparison, diffMode === 'version' ? 'in this version' : 'since this version')}
                </div>
              )}
            </div>
          )
  }

  /** The versions saved one after another in one sitting, under their time: open it to see each version. */
  function renderSession(session: VersionSession): JSX.Element {
    const open = openSessions.has(session.key)
    const newest = session.versions[0]
    const before = versionBeforeSession(versions, session)
    const delta = newest.word_count != null && before?.word_count != null ? newest.word_count - before.word_count : null
    const people = contributorSummary(session.versions)
    const notes = session.versions.map((v) => versionReasonLabel(v.reason)).filter((label): label is string => Boolean(label))
    const numbers = session.versions.map((v) => v.version_number).filter((n): n is number => typeof n === 'number')
    const sessionKey = `session:${session.key}`
    return (
      <div key={session.key} data-testid="version-session" className="history-session">
        <button
          type="button"
          className="history-session-head"
          aria-expanded={open}
          onClick={() => setOpenSessions((keys) => {
            const next = new Set(keys)
            if (next.has(session.key)) next.delete(session.key)
            else next.add(session.key)
            return next
          })}
          data-testid="session-toggle"
        >
          <ChevronRight style={{ width: '14px', height: '14px', flexShrink: 0, transition: 'transform 120ms', transform: open ? 'rotate(90deg)' : 'none' }} />
          <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
            <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600 }}>{sessionLabel(session)}</span>
            <span style={{ display: 'block', fontSize: '0.6875rem', color: 'var(--muted-foreground)' }}>
              {session.versions.length} versions
              {numbers.length > 1 && ` (v${Math.min(...numbers)}–v${Math.max(...numbers)})`}
              {delta != null && delta !== 0 && ` · ${delta > 0 ? '+' : ''}${delta} words`}
            </span>
          </span>
          <span style={{ display: 'inline-flex', gap: '2px' }} title={people.map((p) => p.name).join(', ')}>
            {people.map((person) => <AuthorDot key={person.id} id={person.id} />)}
          </span>
        </button>
        {notes.length > 0 && (
          <ul className="history-session-notes">
            {notes.slice(0, 3).map((note, n) => <li key={n}>{note}</li>)}
            {notes.length > 3 && <li>…and {notes.length - 3} more</li>}
          </ul>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: '0.375rem' }}>
          <button type="button" onClick={() => setViewing(newest)} style={diffButtonStyle(false)} title="Open the last version of this session, with every version listed beside it">
            <Eye style={{ width: '12px', height: '12px' }} /> View
          </button>
          <button type="button" onClick={() => void toggleSessionDiff(session)} style={diffButtonStyle(diffingId === sessionKey)} title="Everything changed in this session" data-testid="session-changes">
            <Diff style={{ width: '12px', height: '12px' }} /> Changes
          </button>
          <button
            type="button"
            onClick={() => setConfirmRestore({ version: newest })}
            disabled={restoringId === newest.version_id}
            style={diffButtonStyle(false)}
            title="Restore the document to how it was at the end of this session; open the session to restore an earlier version"
          >
            <RotateCcw style={{ width: '12px', height: '12px' }} /> Restore
          </button>
        </div>
        {diffingId === sessionKey && comparison && (
          <div data-testid="session-diff" style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
            <div className="history-diff-head">
              <span style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.25rem' }}>
                Changes in this session by
                {people.map((person, n) => (
                  <span key={person.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                    <AuthorDot id={person.id} /> <strong style={{ color: 'var(--foreground)' }}>{person.name}</strong>{n < people.length - 1 ? ',' : ''}
                  </span>
                ))}
              </span>
            </div>
            {renderComparison(comparison, 'in this session')}
          </div>
        )}
        {open && (
          <div className="history-session-leaves" data-testid="session-versions">
            {session.versions.map((v, n) => renderVersion(v, session.indexes[n]))}
          </div>
        )}
      </div>
    )
  }

  function renderComparison(shown: Comparison, where: string): JSX.Element | null {
    if (shown.note) return <p className="change-summary">{shown.note}</p>
    const lead = shown.lead ? <p className="change-summary">{shown.lead}</p> : null
    if (shown.diff && shown.diff.hunks.length === 0) return <>{lead}<p className="change-summary">No wording changed {where}: only formatting or layout, if anything.</p></>
    return shown.diff ? <>{lead}<ChangeList diff={shown.diff} color={shown.color} pages={shown.pages} variant="panel" /></> : null
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem', padding: '0.5rem 0.75rem 1rem' }}>
      {/* Folded by default: open, it filled the panel and pushed the versions below the fold. */}
      <details
        data-testid="history-help"
        style={{
          padding: '0.5rem 0.625rem',
          borderRadius: '0.5rem',
          backgroundColor: 'var(--secondary)',
          fontSize: '0.75rem',
          color: 'var(--muted-foreground)',
          lineHeight: 1.4,
        }}
      >
        <summary style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 600, color: 'var(--foreground)', listStyle: 'none' }}>
          <History style={{ width: '14px', height: '14px', flexShrink: 0, color: 'var(--primary)' }} />
          How History works
        </summary>
        <p style={{ margin: '0.375rem 0 0' }}>
          Autosave snapshots capture the text plus the document formatting (page setup, headers/footers, formatting history). Before the assistant makes a big change, the document is saved here with a note saying what the change was, so you can Restore to just before it. Each version shows who edited it, each person in their own colour. “Changes” shows only the paragraphs that changed in that version, with the page they are on and a bar beside them in the colour of the person who made them (additions highlighted, removals struck through); “Compared with now” shows what changed since. Restore rolls back both text and formatting.
        </p>
      </details>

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

      {/* Everyone who has edited, newest first, each in their colour. */}
      {contributorSummary(versions).length > 0 && (
        <div data-testid="history-contributors" style={{ padding: '0.5rem 0.625rem', borderRadius: '0.5rem', border: '1px solid var(--border)', backgroundColor: 'var(--card)' }}>
          <p style={{ margin: '0 0 0.375rem', display: 'flex', alignItems: 'center', gap: '0.375rem', fontSize: '0.75rem', fontWeight: 600 }}>
            <Users style={{ width: '13px', height: '13px', color: 'var(--primary)' }} /> Contributors
          </p>
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            {contributorSummary(versions).map((person) => (
              <li key={person.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', fontSize: '0.6875rem' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', minWidth: 0, fontWeight: 500 }}>
                  <AuthorDot id={person.id} />
                  <span style={{ overflowWrap: 'anywhere' }}>{person.name}</span>
                </span>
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
        groupVersionSessions(versions).map((session) =>
          session.versions.length === 1 ? renderVersion(session.versions[0], session.indexes[0]) : renderSession(session),
        )
      )}
      {viewing && documentId && (
        <VersionSnapshotViewer
          documentId={documentId}
          shareToken={shareToken}
          version={viewing}
          canTake={canTake}
          onInsert={(html) => onInsertHtml?.(html)}
          onClose={() => setViewing(null)}
          versions={versions}
          onSelect={setViewing}
          onRestore={(version) => setConfirmRestore({ version, after: () => setViewing(null) })}
          restoring={restoringId === viewing.version_id}
        />
      )}
      <ConfirmDialog
        open={confirmRestore !== null}
        title="Restore this version?"
        confirmLabel="Restore"
        busy={confirmRestore !== null && restoringId === confirmRestore.version.version_id}
        onCancel={() => setConfirmRestore(null)}
        onConfirm={() => {
          if (!confirmRestore) return
          const { version, after } = confirmRestore
          void handleRestore(version).then(() => {
            setConfirmRestore(null)
            after?.()
          })
        }}
      >
        {confirmRestore && (
          <p className="m-0">
            The document goes back to how it was on {formatStamp(confirmRestore.version.created_at)}, for everyone working on it.
            The current text is kept in History, so you can restore it again.
          </p>
        )}
      </ConfirmDialog>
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