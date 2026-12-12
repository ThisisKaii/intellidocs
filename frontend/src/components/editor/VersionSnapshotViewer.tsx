import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { EditorContent, useEditor } from '@tiptap/react'
import { ChevronRight, Copy, CornerDownLeft, Lock, Loader2, RotateCcw, X } from 'lucide-react'
import { DOMParser as PMDOMParser, DOMSerializer, type Node as PMNode, type Schema } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Editor } from '@tiptap/core'
import { api, type DocumentVersion } from '@/services/api'
import { authorColor } from '@/lib/authorColors'
import { compareVersions, markPosition, type VersionChanges } from '@/lib/snapshotChanges'
import { groupVersionSessions, sessionLabel } from '@/lib/versionSessions'
import { PaginationPlus } from 'tiptap-pagination-plus'
import { editorExtensions } from './TiptapEditor'
import { PAGE_SIZES, inToPx } from './HeaderFooterPlugin'

/** Extensions that react to typing or run checks; a read-only snapshot needs none of them (as on the originality page). */
const INTERACTIVE_EXTENSIONS = new Set([
  'grammarUnderline',
  'suggestionDecorations',
  'blueprintGuides',
  'harperLinter',
  'styleGuide',
  'academicMarkdownTriggers',
])
const SNAPSHOT_EXTENSIONS = editorExtensions.filter((extension) => !INTERACTIVE_EXTENSIONS.has(extension.name))
/** The gap between pages, as in the editor (PagedEditor). */
const PAGE_GAP = 40

interface PageSetup {
  width: number
  height: number
  top: number
  bottom: number
  left: number
  right: number
}

/** The version's page size and margins in px, as the editor lays its pages out. */
function pageSetup(version: DocumentVersion | null): PageSetup {
  const size = PAGE_SIZES[version?.page_size ?? 'letter'] ?? PAGE_SIZES.letter
  const landscape = version?.orientation === 'landscape'
  const margins = version?.margins ?? { top: 1, bottom: 1, left: 1, right: 1 }
  return {
    width: landscape ? size.height : size.width,
    height: landscape ? size.width : size.height,
    top: inToPx(margins.top),
    bottom: inToPx(margins.bottom),
    left: inToPx(margins.left),
    right: inToPx(margins.right),
  }
}

/** One changed page shown on its own: a copy of that page of the laid-out snapshot. */
interface PageCopy {
  page: number
  top: number
  height: number
  node: HTMLElement
}

interface VersionSnapshotViewerProps {
  documentId: string
  /** The share link a collaborator opened the document through. */
  shareToken?: string | null
  version: DocumentVersion
  /** Free plan: the snapshot can be read but not copied or inserted. */
  canTake: boolean
  /** Insert HTML at the cursor of the current document. */
  onInsert: (html: string) => void
  onClose: () => void
  /** Every version, newest first: listed beside the page by session, to move between them. */
  versions?: DocumentVersion[]
  /** Open another version in this viewer. */
  onSelect?: (version: DocumentVersion) => void
  /** Restore the document to the version shown. */
  onRestore?: (version: DocumentVersion) => void
  restoring?: boolean
}

function versionName(version: DocumentVersion): string {
  return version.version_number ? `Version ${version.version_number}` : 'the version before'
}

function shortTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

/** The time tree beside the page: each session (its time span) and its versions, the open one marked. */
function VersionNavigator({ versions, current, onSelect }: { versions: DocumentVersion[]; current: string; onSelect: (version: DocumentVersion) => void }): JSX.Element {
  const sessions = useMemo(() => groupVersionSessions(versions), [versions])
  const [open, setOpen] = useState<Set<string>>(() => new Set(sessions.filter((s) => s.versions.some((v) => v.version_id === current)).map((s) => s.key)))
  // Opening a version from another session opens that session too.
  useEffect(() => {
    const holder = sessions.find((s) => s.versions.some((v) => v.version_id === current))
    if (holder) setOpen((keys) => (keys.has(holder.key) ? keys : new Set(keys).add(holder.key)))
  }, [current, sessions])
  return (
    <nav className="version-nav" aria-label="Versions by time" data-testid="version-nav">
      <p className="m-0 px-2 pb-1 text-xs font-semibold text-muted-foreground">Versions by time</p>
      {sessions.map((session) => {
        const expanded = open.has(session.key) || session.versions.length === 1
        return (
          <div key={session.key}>
            <button
              type="button"
              className="version-nav-session"
              aria-expanded={expanded}
              onClick={() => {
                if (session.versions.length === 1) onSelect(session.versions[0])
                else setOpen((keys) => {
                  const next = new Set(keys)
                  if (next.has(session.key)) next.delete(session.key)
                  else next.add(session.key)
                  return next
                })
              }}
            >
              <ChevronRight className="size-3.5 shrink-0" style={{ transform: expanded ? 'rotate(90deg)' : 'none', visibility: session.versions.length === 1 ? 'hidden' : 'visible' }} />
              <span className="min-w-0 flex-1">
                {sessionLabel(session)}
                {session.versions.length > 1 && <span className="block text-[0.6875rem] font-normal text-muted-foreground">{session.versions.length} versions</span>}
              </span>
            </button>
            {expanded && (
              <ul className="version-nav-versions">
                {session.versions.map((v) => {
                  const people = v.contributor_names ?? []
                  const note = v.reason && v.reason !== 'autosave' ? v.reason.replace(/^Named: /, '') : null
                  return (
                    <li key={v.version_id}>
                      <button type="button" className="version-nav-version" aria-current={v.version_id === current} onClick={() => onSelect(v)} data-testid="nav-version">
                        <span className="font-semibold">{v.version_number ? `Version ${v.version_number}` : 'Version'} · {shortTime(v.created_at)}</span>
                        {note && <span className="truncate text-primary" title={note}>{note}</span>}
                        {people.length > 0 && (
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-muted-foreground">
                            {people.map((person) => (
                              <span key={person.id} className="inline-flex items-center gap-1">
                                <span aria-hidden="true" className="inline-block size-2 rounded-full" style={{ backgroundColor: authorColor(person.id) }} />
                                {person.name}
                              </span>
                            ))}
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )
      })}
    </nav>
  )
}

const changesKey = new PluginKey<DecorationSet>('snapshotChanges')

/** Holds the change marks drawn on the snapshot; a transaction with this key's meta replaces them. */
function changesPlugin(): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key: changesKey,
    state: {
      init: () => DecorationSet.empty,
      apply: (tr, set) => (tr.getMeta(changesKey) as DecorationSet | undefined) ?? set.map(tr.mapping, tr.doc),
    },
    props: { decorations: (state) => changesKey.getState(state) },
  })
}

/** An older version as editor content: its saved editor JSON, else its HTML. */
function versionDoc(schema: Schema, version: DocumentVersion): PMNode {
  if (version.content_json) {
    try {
      return schema.nodeFromJSON(version.content_json)
    } catch {
      // Saved by an older editor with nodes this one no longer has: read the HTML instead.
    }
  }
  const holder = document.createElement('div')
  holder.innerHTML = version.content ?? ''
  return PMDOMParser.fromSchema(schema).parse(holder)
}

/** How many earlier versions are searched for one that differs. */
const MAX_LOOKBACK = 12

interface Comparison {
  /** The version compared with; null when every earlier one searched has the same text. */
  base: DocumentVersion | null
  /** The versions between it and this one, the same as this one. */
  same: DocumentVersion[]
  changes: VersionChanges
}

interface Who {
  label: string
  color: string
}

/** Who made a version's changes: every contributor by full name, else the one who saved it. */
function whoChanged(version: DocumentVersion, same: DocumentVersion[] = []): Who | null {
  const byId = new Map<string, string>()
  for (const v of [version, ...same]) {
    const people = v.contributor_names?.length
      ? v.contributor_names
      : v.edited_by && v.edited_by_name ? [{ id: v.edited_by, name: v.edited_by_name }] : []
    for (const person of people) if (!byId.has(person.id)) byId.set(person.id, person.name)
  }
  const people = Array.from(byId, ([id, name]) => ({ id, name }))
  if (people.length === 0) return null
  return { label: people.map((person) => person.name).join(', '), color: authorColor(people[0].id) }
}

/** The highlights, struck-out removals and name labels for a version's changes. */
function changeDecorations(doc: PMNode, changes: VersionChanges, who: Who | null): DecorationSet {
  const name = who?.label ?? 'Unknown editor'
  const style = `--author: ${who?.color ?? '#1a73e8'}`
  const decorations: Decoration[] = []
  changes.marks.forEach((mark, index) => {
    if (mark.kind === 'word-add') decorations.push(Decoration.inline(mark.from, mark.to, { class: 'snap-word-add', style }))
    else if (mark.kind === 'word-del') {
      decorations.push(Decoration.widget(mark.at, () => {
        const del = document.createElement('del')
        del.className = 'snap-word-del'
        del.setAttribute('style', style)
        del.textContent = mark.text
        return del
      }, { side: -1, key: `del-${index}` }))
    } else if (mark.kind === 'block-del') {
      // A removed paragraph takes no room on the page (the pages break as they did in this version): a
      // line where it was, and its text in a note beside the page.
      decorations.push(Decoration.widget(mark.at, () => {
        const marker = document.createElement('div')
        marker.className = 'snap-block-del'
        marker.setAttribute('style', style)
        marker.contentEditable = 'false'
        const note = document.createElement('div')
        note.className = 'snap-del-note'
        const who = document.createElement('span')
        who.className = 'snap-del-who'
        who.textContent = `${name} · removed`
        const text = document.createElement('del')
        text.textContent = mark.text
        note.append(who, text)
        marker.append(note)
        return marker
      }, { side: mark.after ? 1 : -1, key: `bdel-${index}` }))
    } else {
      const kind = mark.kind === 'block-add' ? 'added' : mark.kind === 'block-format' ? 'formatting' : 'edited'
      decorations.push(Decoration.node(mark.pos, mark.end, { class: 'snap-change', style, 'data-author': `${name} · ${kind}` }))
      // The text itself is marked, not the paragraph's box (a paragraph running onto the next page spans the gap).
      if (kind !== 'edited' && mark.end - mark.pos > 2) {
        decorations.push(Decoration.inline(mark.pos + 1, mark.end - 1, { class: kind === 'added' ? 'snap-word-add' : 'snap-format', style }))
      }
    }
  })
  return DecorationSet.create(doc, decorations)
}

/**
 * The pages the changes are on, as the editor paginates them (the page header zones mark where each
 * page starts, as pageFinder reads them), and a copy of each of those pages to show on its own.
 */
async function changedPages(editor: Editor, changes: VersionChanges): Promise<PageCopy[]> {
  const root = editor.view.dom as HTMLElement
  await Promise.all(Array.from(root.querySelectorAll('img')).map((image) => (image.complete ? null : image.decode().catch(() => null))))
  const origin = root.getBoundingClientRect().top
  const zones = (selector: string): DOMRect[] =>
    Array.from(root.querySelectorAll<HTMLElement>(selector)).map((zone) => zone.getBoundingClientRect()).filter((rect) => rect.height > 0 && rect.top >= origin - 1).sort((a, b) => a.top - b.top)
  const headers = zones('.rm-page-header')
  const footers = zones('.rm-page-footer')
  const pageOf = (y: number): number => Math.max(0, headers.filter((rect) => rect.top <= y + 1).length - 1)
  const pages = new Set<number>()
  const size = editor.state.doc.content.size
  for (const mark of changes.marks) {
    try {
      pages.add(pageOf(editor.view.coordsAtPos(Math.min(markPosition(mark), size)).top))
    } catch {
      // A position with no place on screen: its page cannot be told.
    }
  }
  return Array.from(pages).sort((x, y) => x - y).map((page) => {
    const top = (headers[page]?.top ?? origin) - origin
    const bottom = (footers[page] ? footers[page].bottom : (headers[page + 1]?.top ?? root.getBoundingClientRect().bottom) - PAGE_GAP) - origin
    const node = root.cloneNode(true) as HTMLElement
    node.removeAttribute('contenteditable')
    node.setAttribute('aria-hidden', 'true')
    return { page, top, height: Math.max(0, bottom - top), node }
  })
}

/**
 * An older version, read only, over the editor. The user stays on the latest version and can
 * highlight what changed since, or copy a selection out of the snapshot / insert it at the cursor.
 */
export function VersionSnapshotViewer({ documentId, shareToken, version, canTake, onInsert, onClose, versions, onSelect, onRestore, restoring }: VersionSnapshotViewerProps): JSX.Element {
  const [full, setFull] = useState<DocumentVersion | null>(version.content ? version : null)
  const [error, setError] = useState('')
  const [showChanges, setShowChanges] = useState(false)
  // The earlier versions of this tab, newest first, to find the one this version changed.
  const earlier = useMemo(() => {
    const list = (versions ?? []).filter((v) => (v.tab_id ?? null) === (version.tab_id ?? null))
    const index = list.findIndex((v) => v.version_id === version.version_id)
    return index >= 0 ? list.slice(index + 1, index + 1 + MAX_LOOKBACK) : []
  }, [versions, version.version_id, version.tab_id])
  const earlierKey = earlier.map((v) => v.version_id).join(',')
  // What this version changed: compared with the latest earlier version whose text or formatting
  // differs (a version saved right after another, such as a named one after an autosave, is the same).
  const [comparison, setComparison] = useState<Comparison | null>(null)
  const changes = comparison?.changes ?? null
  const [pageCopies, setPageCopies] = useState<PageCopy[] | null>(null)
  const setup = useMemo(() => pageSetup(full), [full])
  // Who made the changes: the people on this version and on the ones in between that were the same.
  const who = useMemo(() => whoChanged(version, comparison?.same ?? []), [version, comparison])
  const [selectionHtml, setSelectionHtml] = useState('')
  const [notice, setNotice] = useState('')

  const editor = useEditor({
    // Laid out in pages as in the editor, so a change's page is the page it is on there.
    extensions: [
      ...SNAPSHOT_EXTENSIONS,
      PaginationPlus.configure({
        enabled: true,
        pageWidth: setup.width,
        pageHeight: setup.height,
        marginTop: setup.top,
        marginBottom: setup.bottom,
        marginLeft: setup.left,
        marginRight: setup.right,
        pageGap: PAGE_GAP,
        contentMarginTop: 0,
        contentMarginBottom: 0,
        pageBreakBackground: 'var(--canvas-bg)',
        pageGapBorderColor: 'transparent',
        pageGapBorderSize: 0,
        headerLeft: '',
        headerRight: '',
        footerLeft: '',
        footerRight: '{page}',
      }),
    ],
    onCreate: ({ editor: created }) => { created.registerPlugin(changesPlugin()) },
    content: '',
    editable: false,
    onSelectionUpdate: ({ editor: view }) => {
      const { from, to, empty } = view.state.selection
      if (empty) {
        setSelectionHtml('')
        return
      }
      const fragment = view.state.doc.slice(from, to).content
      const holder = document.createElement('div')
      holder.appendChild(DOMSerializer.fromSchema(view.schema).serializeFragment(fragment))
      setSelectionHtml(holder.innerHTML)
    },
  }, [setup.width, setup.height, setup.top, setup.bottom, setup.left, setup.right])

  // Load the version shown; picking another one in the navigator loads that one in its place.
  useEffect(() => {
    let cancelled = false
    setError('')
    setSelectionHtml('')
    setNotice('')
    if (version.content) {
      setFull(version)
      return
    }
    setFull(null)
    api.documents
      .version(documentId, version.version_id, shareToken)
      .then((loaded) => { if (!cancelled) setFull(loaded) })
      .catch(() => { if (!cancelled) setError('Could not load this version.') })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when another version is picked
  }, [documentId, version.version_id, shareToken])

  useEffect(() => {
    // A version with its own page size or margins rebuilds the editor: the old one is destroyed first, and
    // the effect runs again with the new one.
    if (!editor || editor.isDestroyed || !full) return
    editor.commands.setContent(full.content_json ?? full.content, { emitUpdate: false })
    setComparison(null)
    setPageCopies(null)
    let cancelled = false
    const newer = editor.state.doc
    void (async () => {
      const same: DocumentVersion[] = []
      for (const candidate of earlier) {
        let loaded: DocumentVersion
        try {
          loaded = candidate.content ? candidate : await api.documents.version(documentId, candidate.version_id, shareToken)
        } catch {
          break
        }
        if (cancelled || editor.isDestroyed) return
        const found = compareVersions(versionDoc(editor.schema, loaded), newer)
        if (found.marks.length > 0) {
          setComparison({ base: candidate, same, changes: found })
          return
        }
        same.push(candidate)
      }
      if (!cancelled) setComparison({ base: null, same, changes: { marks: [], added: 0, removed: 0, edited: 0, formatted: 0 } })
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `earlier` is followed by its key
  }, [editor, full, earlierKey, documentId, shareToken])

  // Draw the changes on the page; with "Show only changed pages", hide the pages without any.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return
    const draw = (set: DecorationSet): void => { editor.view.dispatch(editor.state.tr.setMeta(changesKey, set).setMeta('addToHistory', false)) }
    if (!changes) {
      draw(DecorationSet.empty)
      return
    }
    draw(changeDecorations(editor.state.doc, changes, who))
    if (!showChanges || changes.marks.length === 0) {
      setPageCopies(null)
      return
    }
    // Wait for the pages to be laid out (pagination runs after the content is set), then copy them.
    let cancelled = false
    const timer = window.setTimeout(() => {
      void changedPages(editor, changes).then((copies) => {
        if (!cancelled && !editor.isDestroyed) setPageCopies(copies)
      })
    }, 300)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [editor, changes, showChanges, who])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  /** Ask for Basic or Pro when the plan only allows viewing. */
  function locked(): boolean {
    if (canTake) return false
    window.dispatchEvent(new CustomEvent('plan:limit', { detail: { message: 'Copying from an old version is part of Basic and Pro. On Free you can view it.', code: 'plan_feature_locked', kind: 'snapshotInsert', limit: null, plan: 'free' } }))
    return true
  }

  async function copySelection(): Promise<void> {
    if (locked() || !selectionHtml) return
    const text = editor?.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, '\n') ?? ''
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([selectionHtml], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })])
    } catch {
      await navigator.clipboard.writeText(text).catch(() => undefined)
    }
    setNotice('Copied. Paste it anywhere in your document.')
  }

  function insertSelection(): void {
    if (locked() || !selectionHtml) return
    onInsert(selectionHtml)
    setNotice('Inserted at your cursor in the current version.')
  }

  const stamp = new Date(version.created_at).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Old version" data-testid="snapshot-viewer" className="fixed inset-0 z-[250] flex flex-col bg-background/95 backdrop-blur-sm">
      <header className="flex flex-wrap items-center gap-2 border-b border-border bg-card px-4 py-2.5">
        <div className="mr-auto min-w-0">
          <p className="m-0 truncate text-sm font-semibold">{version.version_number ? `Version ${version.version_number}` : 'Version'} · {stamp}</p>
          <p className="m-0 text-xs text-muted-foreground">Read only. You are still on the latest version; nothing here changes it unless you insert it.</p>
        </div>
        <label className="flex cursor-pointer items-center gap-1.5 text-xs" title="Show only the pages this version changed, in full, with the changes highlighted">
          <input type="checkbox" checked={showChanges} onChange={(e) => setShowChanges(e.target.checked)} className="size-3.5" data-testid="snapshot-show-changes" />
          Show only changed pages
        </label>
        {/* Bring text back from this old version: select it below first. On Free the buttons are locked (Basic and Pro). */}
        <button
          type="button"
          onClick={() => { void copySelection() }}
          disabled={!selectionHtml || Boolean(showChanges && pageCopies)}
          title={!canTake ? 'Basic and Pro: copy text out of an old version' : selectionHtml ? 'Copy the text you selected in this old version, to paste it anywhere' : 'Select text in the old version below first'}
          className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-secondary disabled:opacity-50"
          data-testid="snapshot-copy"
        >
          {canTake ? <Copy className="size-3.5" /> : <Lock className="size-3.5" />} Copy selection
        </button>
        <button
          type="button"
          onClick={insertSelection}
          disabled={!selectionHtml || Boolean(showChanges && pageCopies)}
          title={!canTake ? 'Basic and Pro: put text from an old version back into your document' : selectionHtml ? 'Put the text you selected back into your current document, where your cursor is' : 'Select text in the old version below first'}
          className="btn-primary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs disabled:opacity-50"
          data-testid="snapshot-insert"
        >
          {canTake ? <CornerDownLeft className="size-3.5" /> : <Lock className="size-3.5" />} Insert at cursor
        </button>
        {onRestore && (
          <button
            type="button"
            onClick={() => onRestore(version)}
            disabled={restoring}
            title="Roll the document back to this version (text and formatting). The current text stays in the history."
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-secondary disabled:opacity-50"
            data-testid="snapshot-restore"
          >
            <RotateCcw className="size-3.5" /> {restoring ? 'Restoring…' : 'Restore this version'}
          </button>
        )}
        <button type="button" onClick={onClose} aria-label="Close" className="inline-flex size-8 items-center justify-center rounded-md hover:bg-secondary">
          <X className="size-4" />
        </button>
      </header>
      {notice && <p role="status" className="m-0 border-b border-border bg-secondary/60 px-4 py-1.5 text-xs">{notice}</p>}
      {full && (
        <div className="m-0 flex flex-wrap items-center gap-x-2 border-b border-border bg-card px-4 py-1.5 text-xs" data-testid="snapshot-change-summary">
          {earlier.length === 0 ? (
            <span className="text-muted-foreground">The first saved version: there is no earlier one to compare it with.</span>
          ) : !comparison || !changes ? (
            <span className="text-muted-foreground">Finding what this version changed…</span>
          ) : !comparison.base ? (
            <span className="text-muted-foreground">The same text and formatting as the {comparison.same.length === 1 ? 'version' : `${comparison.same.length} versions`} before it: nothing changed.</span>
          ) : (
            <>
              <span>
                {comparison.same.length > 0 && `The same as ${versionName(comparison.same[0])}. `}
                Changed since {versionName(comparison.base)} by{' '}
                <strong className="inline-flex items-center gap-1">
                  <span aria-hidden="true" className="inline-block size-2 rounded-full" style={{ backgroundColor: who?.color ?? '#1a73e8' }} />
                  {who?.label ?? 'an unknown editor'}
                </strong>
                :{' '}
                {[
                  changes.edited ? `${changes.edited} edited` : null,
                  changes.added ? `${changes.added} added` : null,
                  changes.removed ? `${changes.removed} removed` : null,
                  changes.formatted ? `${changes.formatted} reformatted` : null,
                ].filter(Boolean).join(', ')}
                {pageCopies && pageCopies.length > 0 && ` · page${pageCopies.length === 1 ? '' : 's'} ${pageCopies.map((copy) => copy.page + 1).join(', ')}`}
              </span>
              <span className="text-muted-foreground">Added words are highlighted; removed words are struck through.</span>
            </>
          )}
        </div>
      )}
      {!showChanges && full && !notice && (
        <p className="m-0 border-b border-border bg-secondary/40 px-4 py-1.5 text-xs text-muted-foreground" data-testid="snapshot-hint">
          To bring something back, select it in the old version below, then <strong>Copy selection</strong> (to paste it anywhere) or <strong>Insert at cursor</strong> (it goes into your document where your cursor is).
          {!canTake && ' Both are part of Basic and Pro; on Free you can read the old version.'}
        </p>
      )}
      <div className="flex min-h-0 flex-1">
      <div className="min-w-0 flex-1 overflow-y-auto px-4 py-6">
        {error ? (
          <p className="text-center text-sm text-destructive">{error}</p>
        ) : !full ? (
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        ) : (
          <>
            {/* The whole version, in pages. With only the changed pages shown it stays laid out (hidden), as their source. */}
            <div className={showChanges && pageCopies ? 'snapshot-laid-out' : 'mx-auto'} style={{ width: setup.width, maxWidth: '100%' }}>
              <EditorContent editor={editor} className="snapshot-viewer-content snapshot-sheet text-black" />
            </div>
            {showChanges && pageCopies && (
              <div className="flex flex-col items-center gap-6" data-testid="snapshot-changed-pages">
                {pageCopies.map((copy) => (
                  <section key={copy.page} aria-label={`Page ${copy.page + 1}`} style={{ width: setup.width, maxWidth: '100%', flexShrink: 0 }}>
                    <p className="m-0 mb-1.5 text-xs font-semibold text-muted-foreground">Page {copy.page + 1}</p>
                    <div className="snapshot-page-window" style={{ height: copy.height }}>
                      <div
                        className="snapshot-viewer-content snapshot-sheet text-black"
                        style={{ transform: `translateY(${-copy.top}px)` }}
                        ref={(holder) => {
                          if (holder && holder.firstChild !== copy.node) holder.replaceChildren(copy.node)
                        }}
                      />
                    </div>
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      {versions && versions.length > 1 && onSelect && <VersionNavigator versions={versions} current={version.version_id} onSelect={onSelect} />}
      </div>
    </div>,
    document.body,
  )
}
