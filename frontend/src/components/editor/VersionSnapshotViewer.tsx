import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { EditorContent, useEditor } from '@tiptap/react'
import { Copy, CornerDownLeft, Lock, Loader2, X } from 'lucide-react'
import { DOMSerializer } from '@tiptap/pm/model'
import { api, type DocumentVersion } from '@/services/api'
import { diffBlocks } from '@/lib/blockDiff'
import { ChangeList } from './ChangeList'
import { editorExtensions } from './TiptapEditor'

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

interface VersionSnapshotViewerProps {
  documentId: string
  /** The share link a collaborator opened the document through. */
  shareToken?: string | null
  version: DocumentVersion
  /** The document as it is now, for "Show only changes". */
  currentHtml: string
  /** The page of the current document each text is on (null when not found). */
  findPages?: (texts: Array<string | null>) => Array<number | null>
  /** Free plan: the snapshot can be read but not copied or inserted. */
  canTake: boolean
  /** Insert HTML at the cursor of the current document. */
  onInsert: (html: string) => void
  onClose: () => void
}

/**
 * An older version, read only, over the editor. The user stays on the latest version and can
 * highlight what changed since, or copy a selection out of the snapshot / insert it at the cursor.
 */
export function VersionSnapshotViewer({ documentId, shareToken, version, currentHtml, findPages, canTake, onInsert, onClose }: VersionSnapshotViewerProps): JSX.Element {
  const [full, setFull] = useState<DocumentVersion | null>(version.content ? version : null)
  const [error, setError] = useState('')
  const [showChanges, setShowChanges] = useState(false)
  // What changed from this version to the document now: only the changed paragraphs, by page.
  const changes = useMemo(() => {
    if (!showChanges || !full) return null
    const diff = diffBlocks(full.content, currentHtml)
    return { diff, pages: findPages?.(diff.hunks.map((hunk) => hunk.anchor)) }
  }, [showChanges, full, currentHtml, findPages])
  const [selectionHtml, setSelectionHtml] = useState('')
  const [notice, setNotice] = useState('')

  const editor = useEditor({
    extensions: SNAPSHOT_EXTENSIONS,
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
  })

  useEffect(() => {
    if (full) return
    api.documents.version(documentId, version.version_id, shareToken).then(setFull).catch(() => setError('Could not load this version.'))
  }, [documentId, version.version_id, full, shareToken])

  useEffect(() => {
    if (!editor || !full) return
    editor.commands.setContent(full.content_json ?? full.content, { emitUpdate: false })
  }, [editor, full])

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
        <label className="flex cursor-pointer items-center gap-1.5 text-xs" title="Show only the pages that changed between this version and your document now">
          <input type="checkbox" checked={showChanges} onChange={(e) => setShowChanges(e.target.checked)} className="size-3.5" data-testid="snapshot-show-changes" />
          Show only changes since
        </label>
        {/* Bring text back from this old version: select it below first. On Free the buttons are locked (Basic and Pro). */}
        <button
          type="button"
          onClick={() => { void copySelection() }}
          disabled={!selectionHtml || showChanges}
          title={!canTake ? 'Basic and Pro: copy text out of an old version' : selectionHtml ? 'Copy the text you selected in this old version, to paste it anywhere' : 'Select text in the old version below first'}
          className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-secondary disabled:opacity-50"
          data-testid="snapshot-copy"
        >
          {canTake ? <Copy className="size-3.5" /> : <Lock className="size-3.5" />} Copy selection
        </button>
        <button
          type="button"
          onClick={insertSelection}
          disabled={!selectionHtml || showChanges}
          title={!canTake ? 'Basic and Pro: put text from an old version back into your document' : selectionHtml ? 'Put the text you selected back into your current document, where your cursor is' : 'Select text in the old version below first'}
          className="btn-primary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs disabled:opacity-50"
          data-testid="snapshot-insert"
        >
          {canTake ? <CornerDownLeft className="size-3.5" /> : <Lock className="size-3.5" />} Insert at cursor
        </button>
        <button type="button" onClick={onClose} aria-label="Close" className="inline-flex size-8 items-center justify-center rounded-md hover:bg-secondary">
          <X className="size-4" />
        </button>
      </header>
      {notice && <p role="status" className="m-0 border-b border-border bg-secondary/60 px-4 py-1.5 text-xs">{notice}</p>}
      {!showChanges && full && !notice && (
        <p className="m-0 border-b border-border bg-secondary/40 px-4 py-1.5 text-xs text-muted-foreground" data-testid="snapshot-hint">
          To bring something back, select it in the old version below, then <strong>Copy selection</strong> (to paste it anywhere) or <strong>Insert at cursor</strong> (it goes into your document where your cursor is).
          {!canTake && ' Both are part of Basic and Pro; on Free you can read the old version.'}
        </p>
      )}
      <div className="flex-1 overflow-y-auto px-4 py-6">
        {error ? (
          <p className="text-center text-sm text-destructive">{error}</p>
        ) : !full ? (
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        ) : changes ? (
          changes.diff.hunks.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground">No wording changed since this version: only formatting or layout, if anything.</p>
          ) : (
            <ChangeList diff={changes.diff} pages={changes.pages} variant="page" />
          )
        ) : (
          <div className="mx-auto w-full max-w-[816px] rounded-md border border-border bg-white p-[72px] text-black shadow-sm">
            <EditorContent editor={editor} className="snapshot-viewer-content" />
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
