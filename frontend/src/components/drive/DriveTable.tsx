import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Check,
  ChevronRight,
  Eye,
  FileText,
  GraduationCap,
  FolderIcon,
  Home,
  KeyRound,
  LayoutGrid,
  List,
  MoreVertical,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { ClassRosterModal } from '@/components/drive/ClassRosterModal'
import { DocumentPreview, PreviewStyles, sanitizePreviewHtml } from '@/components/drive/DocumentPreview'
import type { PreviewPageSetup } from '@/components/drive/DocumentPreview'
import type { DocumentRecord, FolderRecord } from '@/services/api'
import { columnsForWidth, hiddenCount, MAX_GRID_WIDTH, ROWS_PER_PAGE, visibleLimit } from '@/lib/paging'

/* ─── Shared types ────────────────────────────────────────────── */

export interface DriveTableEditState {
  id: string
  title: string
  kind: 'file' | 'folder'
}

export interface BreadcrumbEntry {
  id: string
  name: string
}

interface DriveItem {
  id: string
  kind: 'file' | 'folder'
  title: string
  updatedAt: string
  /** Sanitized Page 1 markup rendered on the card's paper sheet. */
  previewHtml: string
  /** Page setup so the thumbnail matches the real first page. */
  pageSetup: PreviewPageSetup
  /** The owner pinned it to the top of the list. */
  pinned: boolean
  /** Student's display name — present for class folder documents (professor view). */
  ownerName?: string | null
  /** Opened by link: it opens through that link again. */
  linkToken?: string
}

/** Where a document opens: with its share link when it is listed through one. */
function documentPath(item: DriveItem, readOnly: boolean): string {
  const query = new URLSearchParams()
  if (readOnly) query.set('readonly', '1')
  if (item.linkToken) query.set('share', item.linkToken)
  const qs = query.toString()
  return `/document/${item.id}${qs ? `?${qs}` : ''}`
}

interface DriveTableProps {
  documents: DocumentRecord[]
  folders: FolderRecord[]
  loading: boolean
  breadcrumbs: BreadcrumbEntry[]
  editing: DriveTableEditState | null
  selectedIds: Set<string>
  onBreadcrumbNavigate: (crumb: BreadcrumbEntry | null) => void
  onCreate: () => void
  onCreateFolder: () => void
  onOpenFolder: (folder: FolderRecord) => void
  onStartEdit: (id: string, title: string, kind: 'file' | 'folder') => void
  onCancelEdit: () => void
  onSaveEdit: () => void
  onDelete: (id: string, kind: 'file' | 'folder') => void
  onRestore: (id: string) => void
  readOnlyView: boolean
  onTitleChange: (nextTitle: string) => void
  onSelect: (id: string, event: React.MouseEvent) => void
  onClearSelection: () => void
  onMoveToFolder: (docId: string, folderId: string) => void
  onDragStart: (e: React.DragEvent, id: string) => void
  onShare?: (id: string) => void
  /** Re-fetch folders so class badges (student/submission counts) stay accurate. */
  onFoldersChanged?: () => void
  /** Changes whenever the list shown changes (module, folder, search); "Show more" starts over. */
  pageResetKey?: string
  /** Which module is shown, so an empty list says the right thing (and "Shared with me" never offers to create). */
  emptyVariant?: 'default' | 'shared' | 'recent' | 'pinned' | 'trash' | 'classes'
  /** Opens the "enter a share code" dialog (shown in the empty "Shared with me" state). */
  onEnterCode?: () => void
  /** Opens the join-a-class dialog (shown in the empty "Class folders" state). */
  onJoinClass?: () => void
  /** What the user typed in the search box: an empty list then says nothing matched it. */
  searchQuery?: string
  /** Pin or unpin a document for the signed-in user; omitted where pins do not apply (Trash). */
  onTogglePin?: (id: string, pinned: boolean) => void
  /** Ids of the documents this user pinned (shown with a pin icon; the menu offers Unpin). */
  pinnedIds?: ReadonlySet<string>
}

/** What each module says when it has nothing to show. */
const EMPTY_COPY: Record<'shared' | 'recent' | 'pinned' | 'trash' | 'classes', { title: string; body: string }> = {
  classes: {
    title: 'No class folders yet',
    body: 'Join a class with the code your professor gave you. Its folder, your workspace and your submissions appear here.',
  },
  shared: {
    title: 'Nothing shared with you yet',
    body: 'Documents others share with you appear here. Got a share code? Enter it to open a document you were invited to.',
  },
  recent: {
    title: 'Nothing opened this week',
    body: 'Documents you open show up here for 7 days. Open one again to move it back to the top.',
  },
  pinned: {
    title: 'Nothing pinned yet',
    body: 'Pin a document from its ⋮ menu (in My documents or Shared with me) to keep it here for quick access.',
  },
  trash: {
    title: 'Trash is empty',
    body: 'Documents you delete wait here until you restore or permanently delete them.',
  },
}

/* ─── Helpers ─────────────────────────────────────────────────── */

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))
  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) return `${diffDays} days ago`
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  })
}

/* ─── Context Menu Overlay ────────────────────────────────────── */

interface ContextMenuState {
  x: number
  y: number
  item: DriveItem
}

function ContextMenuOverlay({
  ctx,
  onClose,
  onRename,
  onDelete,
  onRestore,
  onShare,
  onTogglePin,
  readOnlyView,
}: {
  ctx: ContextMenuState
  onClose: () => void
  onRename: () => void
  onDelete: () => void
  onRestore: () => void
  onShare?: () => void
  /** Pin or unpin this document (absent for folders and where pins do not apply). */
  onTogglePin?: () => void
  readOnlyView: boolean
}): JSX.Element {
  return (
    <>
      <div className="fixed inset-0 z-50" onClick={onClose} onContextMenu={(e) => { e.preventDefault(); onClose() }} />
      <div
        className="fixed z-50 min-w-[180px] rounded-xl border border-border bg-background py-1.5 px-1 animate-popover"
        style={{
          top: ctx.y,
          left: ctx.x,
          boxShadow: '0 8px 30px rgba(0,0,0,0.12), 0 2px 8px rgba(0,0,0,0.06)',
        }}
      >
        {readOnlyView ? (
          <>
            <button
              onClick={() => { onRestore(); onClose() }}
              className="flex items-center gap-3 w-full px-3 py-2 text-[0.8125rem] font-medium text-foreground bg-transparent border-none cursor-pointer rounded-lg hover:bg-secondary transition-colors text-left"
              style={{ fontFamily: 'inherit' }}
            >
              <RotateCcw className="size-3.5 text-muted-foreground" />
              Restore
            </button>
            <button
              onClick={() => { onDelete(); onClose() }}
              className="flex items-center gap-3 w-full px-3 py-2 text-[0.8125rem] font-medium text-destructive bg-transparent border-none cursor-pointer rounded-lg hover:bg-destructive/8 transition-colors text-left"
              style={{ fontFamily: 'inherit' }}
            >
              <Trash2 className="size-3.5" />
              Delete permanently
            </button>
          </>
        ) : (
          <>
            {onTogglePin && (
              <button
                onClick={() => { onTogglePin(); onClose() }}
                className="flex items-center gap-3 w-full px-3 py-2 text-[0.8125rem] font-medium text-foreground bg-transparent border-none cursor-pointer rounded-lg hover:bg-secondary transition-colors text-left"
                style={{ fontFamily: 'inherit' }}
              >
                {ctx.item.pinned ? <PinOff className="size-3.5 text-muted-foreground" /> : <Pin className="size-3.5 text-muted-foreground" />}
                {ctx.item.pinned ? 'Unpin' : 'Pin'}
              </button>
            )}
            <button
              onClick={() => { onRename(); onClose() }}
              className="flex items-center gap-3 w-full px-3 py-2 text-[0.8125rem] font-medium text-foreground bg-transparent border-none cursor-pointer rounded-lg hover:bg-secondary transition-colors text-left"
              style={{ fontFamily: 'inherit' }}
            >
              <Pencil className="size-3.5 text-muted-foreground" />
              Rename
            </button>
            {ctx.item.kind === 'file' && onShare && (
              <button
                onClick={() => { onShare(); onClose() }}
                className="flex items-center gap-3 w-full px-3 py-2 text-[0.8125rem] font-medium text-foreground bg-transparent border-none cursor-pointer rounded-lg hover:bg-secondary transition-colors text-left"
                style={{ fontFamily: 'inherit' }}
              >
                <Share2 className="size-3.5 text-muted-foreground" />
                Share
              </button>
            )}
            <button
              onClick={() => { onDelete(); onClose() }}
              className="flex items-center gap-3 w-full px-3 py-2 text-[0.8125rem] font-medium text-destructive bg-transparent border-none cursor-pointer rounded-lg hover:bg-destructive/8 transition-colors text-left"
              style={{ fontFamily: 'inherit' }}
            >
              <Trash2 className="size-3.5" />
              Delete
            </button>
          </>
        )}
      </div>
    </>
  )
}

/* ─── Skeletons ───────────────────────────────────────────────── */

function ListSkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-0.5 mt-1">
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="h-12 rounded-lg bg-secondary/50 animate-pulse" />
      ))}
    </div>
  )
}

/* ─── Main Component ──────────────────────────────────────────── */


/** Save and Cancel buttons beside an inline rename (Enter and Escape do the same). */
function RenameButtons({ onSave, onCancel }: { onSave: () => void; onCancel: () => void }): JSX.Element {
  const base = 'shrink-0 flex items-center justify-center w-7 h-7 rounded-md border-none cursor-pointer'
  return (
    <>
      <button
        type="button"
        title="Save name"
        aria-label="Save name"
        onClick={(e) => { e.stopPropagation(); onSave() }}
        className={`${base} bg-primary text-primary-foreground`}
      >
        <Check className="size-3.5" />
      </button>
      <button
        type="button"
        title="Cancel rename"
        aria-label="Cancel rename"
        onClick={(e) => { e.stopPropagation(); onCancel() }}
        className={`${base} bg-transparent text-muted-foreground hover:bg-foreground/5 hover:text-foreground`}
      >
        <X className="size-3.5" />
      </button>
    </>
  )
}

export function DriveTable({
  documents,
  folders,
  loading,
  breadcrumbs,
  editing,
  selectedIds,
  onBreadcrumbNavigate,
  onCreate,
  onCreateFolder,
  onOpenFolder,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onDelete,
  onRestore,
  readOnlyView,
  onTitleChange,
  onSelect,
  onClearSelection,
  onMoveToFolder,
  onDragStart,
  onShare,
  onFoldersChanged,
  onTogglePin,
  pinnedIds,
  pageResetKey = '',
  emptyVariant = 'default',
  onEnterCode,
  onJoinClass,
  searchQuery = '',
}: DriveTableProps): JSX.Element {
  const searching = searchQuery.trim().length > 0
  const navigate = useNavigate()
  const { user } = useAuth()
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null)
  const [rosterFolder, setRosterFolder] = useState<FolderRecord | null>(null)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const containerRef = useRef<HTMLDivElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  // Pagination: three rows first, three more per "Show more". A grid row holds as many cards as fit.
  const [columns, setColumns] = useState<number>(1)
  const [rows, setRows] = useState<number>(ROWS_PER_PAGE)

  const items: DriveItem[] = useMemo(
    () =>
      documents.map((d): DriveItem => ({
        id: d.id,
        kind: 'file',
        title: d.title,
        updatedAt: d.updated_at,
        previewHtml: sanitizePreviewHtml(d.preview_snippet ?? d.content ?? ''),
        pageSetup: {
          pageSize: d.page_size ?? null,
          orientation: d.orientation ?? null,
          margins: d.margins ?? null,
          formattingPreset: d.formatting_preset ?? null,
        },
        pinned: Boolean(pinnedIds?.has(d.id)),
        ownerName: d.owner_display_name,
        linkToken: d.link_token,
      })),
    [documents, pinnedIds],
  )

  const handleContextMenu = useCallback((e: React.MouseEvent, item: DriveItem) => {
    e.preventDefault()
    setCtxMenu({ x: e.clientX, y: e.clientY, item })
  }, [])

  const handleDoubleClick = useCallback((item: DriveItem) => {
    if (item.kind === 'file') {
      navigate(documentPath(item, readOnlyView))
    } else {
      const folder = folders.find((f) => f.folder_id === item.id)
      if (folder) onOpenFolder(folder)
    }
  }, [navigate, folders, onOpenFolder, readOnlyView])

  const handleBackgroundClick = useCallback((e: React.MouseEvent) => {
    if (e.target === containerRef.current || (e.target as HTMLElement).dataset.driveBackground === 'true') {
      onClearSelection()
    }
  }, [onClearSelection])

  const isEmpty = items.length === 0 && folders.length === 0 && !loading
  const hasItems = items.length > 0

  // A list of items is one per row; a grid's row holds as many cards as the width allows.
  useLayoutEffect(() => {
    if (viewMode === 'list') {
      setColumns(1)
      return
    }
    const grid = gridRef.current
    if (!grid) return
    const measure = (): void => setColumns(columnsForWidth(grid.clientWidth))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(grid)
    return () => observer.disconnect()
  }, [viewMode, loading, hasItems])

  // A different list (module, folder, search) or layout starts again at three rows.
  useEffect(() => {
    setRows(ROWS_PER_PAGE)
  }, [pageResetKey, viewMode])

  const shownItems = items.slice(0, visibleLimit(rows, columns))
  const hidden = hiddenCount(items.length, rows, columns)

  /** Pin / Unpin menu entry for a document. */
  function pinMenuItem(item: DriveItem): JSX.Element | null {
    if (!onTogglePin || item.kind !== 'file') return null
    return (
      <DropdownMenuItem onSelect={() => onTogglePin(item.id, !item.pinned)} className="cursor-pointer gap-2 text-sm text-foreground">
        {item.pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />} {item.pinned ? 'Unpin' : 'Pin'}
      </DropdownMenuItem>
    )
  }

  return (
    <div ref={containerRef} className="flex flex-col gap-6 min-h-0 pb-12" onClick={handleBackgroundClick} data-drive-background="true">

      {/* ── Toolbar (the class folders view is a top-level module: no path to show) ── */}
      {emptyVariant !== 'classes' && (
      <div className="flex items-center justify-between gap-4">
        {/* Breadcrumbs */}
        <nav className="flex items-center gap-1 text-sm min-w-0">
          <button
            type="button"
            onClick={() => onBreadcrumbNavigate(null)}
            className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors bg-transparent border-none cursor-pointer px-2 py-1 rounded-md hover:bg-secondary"
            style={{ fontFamily: 'inherit' }}
          >
            <Home className="size-4" />
            <span className="text-sm font-medium">My documents</span>
          </button>
          {breadcrumbs.map((crumb) => (
            <span key={crumb.id} className="flex items-center gap-1 min-w-0">
              <ChevronRight className="size-3.5 text-muted-foreground/50 shrink-0" />
              <button
                type="button"
                onClick={() => onBreadcrumbNavigate(crumb)}
                className="text-sm font-medium text-muted-foreground hover:text-foreground truncate bg-transparent border-none cursor-pointer px-2 py-1 rounded-md hover:bg-secondary transition-colors"
                style={{ fontFamily: 'inherit', maxWidth: '180px' }}
              >
                {crumb.name}
              </button>
            </span>
          ))}
        </nav>
      </div>
      )}

      {/* ── Loading ─────────────────────────────────── */}
      {loading && <ListSkeleton />}

      {/* ── Empty search: say that nothing matched, rather than that the place is empty ── */}
      {isEmpty && searching && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-24 px-8 text-center bg-secondary/30 mt-4">
          <div
            className="flex items-center justify-center w-16 h-16 rounded-2xl bg-secondary mb-5"
            style={{ boxShadow: 'inset 0 0 0 1px var(--border)' }}
          >
            <FileText className="size-7 text-muted-foreground" />
          </div>
          <p className="text-lg font-semibold text-foreground mb-1.5">No results for “{searchQuery.trim()}”</p>
          <p className="text-sm text-muted-foreground max-w-sm">No document or folder here has that in its name. Check the spelling or try fewer words.</p>
        </div>
      )}

      {/* ── Empty state: Shared, Recent and Trash say what they are; they never offer to create ── */}
      {isEmpty && !searching && emptyVariant !== 'default' && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-24 px-8 text-center bg-secondary/30 mt-4">
          <div
            className="flex items-center justify-center w-16 h-16 rounded-2xl bg-secondary mb-5"
            style={{ boxShadow: 'inset 0 0 0 1px var(--border)' }}
          >
            {emptyVariant === 'shared' ? (
              <Users className="size-7 text-muted-foreground" />
            ) : emptyVariant === 'classes' ? (
              <GraduationCap className="size-7 text-muted-foreground" />
            ) : (
              <FileText className="size-7 text-muted-foreground" />
            )}
          </div>
          <p className="text-lg font-semibold text-foreground mb-1.5">{EMPTY_COPY[emptyVariant].title}</p>
          <p className="text-sm text-muted-foreground mb-6 max-w-sm">{EMPTY_COPY[emptyVariant].body}</p>
          {emptyVariant === 'shared' && onEnterCode && (
            <button
              type="button"
              onClick={onEnterCode}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-primary hover:bg-[var(--accent-hover)] text-white text-sm font-semibold border-none cursor-pointer transition-all"
              style={{ fontFamily: 'inherit', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}
            >
              <KeyRound className="size-4" /> Enter code
            </button>
          )}
          {emptyVariant === 'classes' && onJoinClass && (
            <button
              type="button"
              onClick={onJoinClass}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-primary hover:bg-[var(--accent-hover)] text-white text-sm font-semibold border-none cursor-pointer transition-all"
              style={{ fontFamily: 'inherit', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}
            >
              <GraduationCap className="size-4" /> Join a class
            </button>
          )}
        </div>
      )}

      {/* ── Empty state (My documents, folders) ──────── */}
      {isEmpty && !searching && emptyVariant === 'default' && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-24 px-8 text-center bg-secondary/30 mt-4">
          <div
            className="flex items-center justify-center w-16 h-16 rounded-2xl bg-secondary mb-5"
            style={{ boxShadow: 'inset 0 0 0 1px var(--border)' }}
          >
            <FileText className="size-7 text-muted-foreground" />
          </div>
          <p className="text-lg font-semibold text-foreground mb-1.5">No items here</p>
          <p className="text-sm text-muted-foreground mb-8 max-w-xs">Create a document or folder to get started</p>
          <div className="flex gap-3">
            <button
              onClick={onCreate}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-primary hover:bg-[var(--accent-hover)] text-white text-sm font-semibold border-none cursor-pointer transition-all shadow-md shadow-primary/25"
              style={{ fontFamily: 'inherit', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}
            >
              <Plus className="size-4" /> New document
            </button>
            <button
              onClick={onCreateFolder}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-card text-foreground text-sm font-medium border border-border cursor-pointer hover:bg-secondary transition-colors"
              style={{ fontFamily: 'inherit' }}
            >
              <FolderIcon className="size-4" /> New folder
            </button>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════ */}
      {/* ── FOLDERS (Sub-folders Grid) ──────────────── */}
      {/* ══════════════════════════════════════════════ */}
      {!loading && folders.length > 0 && (
        <div className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold tracking-tight text-foreground px-1">{emptyVariant === 'classes' ? 'Classes' : 'Folders'}</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4">
            {folders.map((f) => {
              const item: DriveItem = {
                id: f.folder_id,
                kind: 'folder',
                title: f.name,
                updatedAt: f.updated_at,
                previewHtml: '',
                pageSetup: { pageSize: null, orientation: null, margins: null, formattingPreset: null },
                pinned: false,
              }
              const isEditing = editing?.id === f.folder_id
              const isSelected = selectedIds.has(f.folder_id)
              const isClass = f.folder_type === 'class'
              // Only the folder's owner manages the roster. An enrolled student
              // sees the same card but must not get the management entry.
              const canManageRoster = isClass && Boolean(user?.id) && f.user_id === user?.id
              const FolderGlyph = isClass ? GraduationCap : FolderIcon

              return (
                <div
                  key={f.folder_id}
                  draggable={!isEditing}
                  onDragStart={(e) => onDragStart(e, f.folder_id)}
                  onDragOver={(e) => {
                    e.preventDefault()
                    e.currentTarget.classList.add('bg-accent/80')
                  }}
                  onDragLeave={(e) => {
                    e.currentTarget.classList.remove('bg-accent/80')
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    e.currentTarget.classList.remove('bg-accent/80')
                    const docId = e.dataTransfer.getData('text/document-id')
                    if (docId) onMoveToFolder(docId, f.folder_id)
                  }}
                  onClick={(e) => onSelect(f.folder_id, e)}
                  onDoubleClick={() => handleDoubleClick(item)}
                  onContextMenu={(e) => handleContextMenu(e, item)}
                  className={`group relative flex flex-col justify-between p-4 rounded-2xl cursor-pointer transition-all duration-200 border ${
                    isSelected
                      ? 'bg-primary/10 border-primary/50 ring-1 ring-primary/40 shadow-sm'
                      : isClass
                        ? 'bg-card/70 hover:bg-card border-border/70 hover:border-accent/60 shadow-sm hover:shadow-md hover:-translate-y-0.5'
                        : 'bg-card/70 hover:bg-card border-border/70 hover:border-primary/40 shadow-sm hover:shadow-md hover:-translate-y-0.5'
                  }`}
                >
                  {/* Top row: Icon glyph + code badge + actions menu */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`size-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                          isClass
                            ? 'bg-accent/15 text-accent-foreground group-hover:bg-accent/25'
                            : 'bg-primary/10 text-primary group-hover:bg-primary/20'
                        }`}
                      >
                        <FolderGlyph className="size-5" strokeWidth={1.75} />
                      </div>
                      {isClass && f.class_code && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-accent/15 text-accent-foreground border border-accent/30 shrink-0">
                          {f.class_code}
                        </span>
                      )}
                    </div>

                    {!isEditing && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            className="flex items-center justify-center w-8 h-8 rounded-full bg-transparent text-muted-foreground border-none cursor-pointer opacity-60 transition-all hover:opacity-100 hover:bg-foreground/5 group-hover:opacity-100 data-[state=open]:opacity-100 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                            title="Folder actions"
                            aria-label="Folder actions"
                          >
                            <MoreVertical className="size-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" style={{ minWidth: '160px' }}>
                          {canManageRoster && (
                            <>
                              <DropdownMenuItem
                                onSelect={() => setRosterFolder(f)}
                                className="cursor-pointer gap-2 text-sm text-foreground"
                              >
                                <Users className="size-3.5" /> Manage roster
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                            </>
                          )}
                          <DropdownMenuItem
                            onSelect={() => onStartEdit(item.id, item.title, item.kind)}
                            className="cursor-pointer gap-2 text-sm text-foreground"
                          >
                            <Pencil className="size-3.5" /> Rename
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onSelect={() => onDelete(item.id, item.kind)}
                            className="cursor-pointer gap-2 text-sm text-destructive"
                          >
                            <Trash2 className="size-3.5" /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>

                  {/* Body: Title and term */}
                  <div className="min-w-0 mb-3">
                    {isEditing ? (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <input
                          value={editing.title}
                          onChange={(e) => onTitleChange(e.target.value)}
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') onSaveEdit()
                            if (e.key === 'Escape') onCancelEdit()
                          }}
                          className="flex-1 min-w-0 h-8 rounded-lg bg-background text-foreground text-sm px-2.5 outline-none border border-ring font-medium"
                          style={{ fontFamily: 'inherit' }}
                          onClick={(e) => e.stopPropagation()}
                        />
                        <RenameButtons onSave={onSaveEdit} onCancel={onCancelEdit} />
                      </div>
                    ) : (
                      <div>
                        <h3
                          className="text-[0.9375rem] font-semibold text-foreground truncate m-0 tracking-tight"
                          title={f.name}
                        >
                          {f.name}
                        </h3>
                        {isClass && f.academic_term && (
                          <p className="text-xs text-muted-foreground truncate m-0 mt-0.5 font-normal">
                            {f.academic_term}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Footer: Clean metadata line with subtle icons */}
                  {isClass ? (
                    <div className="flex items-center justify-between pt-2.5 border-t border-border/50 text-xs font-medium text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <Users className="size-3.5 opacity-70" />
                        <span>{f.enrolled_count ?? 0} {f.enrolled_count === 1 ? 'student' : 'students'}</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <FileText className="size-3.5 opacity-70" />
                        <span>{f.submission_count ?? 0} submitted</span>
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/40 text-xs text-muted-foreground/80">
                      {f.source_class_name ? (
                        <span
                          className="flex items-center gap-1.5 min-w-0"
                          title={`Class document from ${f.source_class_name}. The class was deleted; your work stays with you.`}
                        >
                          <GraduationCap className="size-3.5 shrink-0 opacity-70" />
                          <span className="truncate">Class document · from {f.source_class_name}</span>
                        </span>
                      ) : (
                        <span>Personal workspace</span>
                      )}
                      {f.updated_at && <span>{formatDate(f.updated_at)}</span>}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════ */}
      {/* ── FILES (Suggested Files List) ────────────── */}
      {/* ══════════════════════════════════════════════ */}
      {/* Documents empty but folders exist: still give feedback below the grid. */}
      {!loading && items.length === 0 && folders.length > 0 && emptyVariant !== 'classes' && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-16 px-8 text-center bg-secondary/30 mt-2">
          <FileText className="size-10 text-muted-foreground/40 mb-3" />
          <h3 className="text-base font-semibold text-foreground">No documents yet</h3>
          <p className="text-sm text-muted-foreground max-w-sm mt-1 mb-6">
            Start by creating a blank document or pick an academic template like APA or IEEE.
          </p>
          <button
            onClick={onCreate}
            className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-primary hover:bg-[var(--accent-hover)] text-white text-sm font-semibold border-none cursor-pointer transition-all shadow-md shadow-primary/25"
            style={{ fontFamily: 'inherit', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}
          >
            <Plus className="size-4" /> Create a new document
          </button>
        </div>
      )}

      {!loading && items.length > 0 && (
        <div className="flex flex-col gap-3 mt-4">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-semibold tracking-tight text-foreground m-0">
              Files ({items.length})
            </h2>
            <div className="flex items-center gap-1 bg-secondary/80 p-0.5 rounded-lg border border-border/60">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`flex items-center justify-center size-7 rounded-md border-none cursor-pointer transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'bg-transparent text-muted-foreground hover:text-foreground'
                }`}
                title="Grid view"
                aria-label="Grid view"
              >
                <LayoutGrid className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`flex items-center justify-center size-7 rounded-md border-none cursor-pointer transition-colors ${
                  viewMode === 'list'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'bg-transparent text-muted-foreground hover:text-foreground'
                }`}
                title="List view"
                aria-label="List view"
              >
                <List className="size-3.5" />
              </button>
            </div>
          </div>

          <PreviewStyles />
          {viewMode === 'grid' ? (
            <div ref={gridRef} className="grid grid-cols-[repeat(auto-fill,minmax(232px,1fr))] gap-4" style={{ maxWidth: MAX_GRID_WIDTH }}>
              {shownItems.map((item, index) => {
                const isEditing = editing?.id === item.id
                const isSelected = selectedIds.has(item.id)

                return (
                  <Fragment key={item.id}>
                  <div
                    draggable={!isEditing}
                    onDragStart={(e) => onDragStart(e, item.id)}
                    onClick={(e) => onSelect(item.id, e)}
                    onDoubleClick={() => handleDoubleClick(item)}
                    onContextMenu={(e) => handleContextMenu(e, item)}
                    className={`group relative flex flex-col rounded-2xl cursor-pointer border overflow-hidden transition-all duration-200 ${
                      isSelected
                        ? 'bg-primary/10 border-primary/50 ring-2 ring-primary/40 shadow-sm'
                        : 'bg-card/70 hover:bg-card border-border/70 hover:border-primary/40 shadow-xs hover:shadow-md hover:-translate-y-1'
                    }`}
                  >
                    {/* Google Docs-style preview: page 1 scaled to the card width, cropped to its top part */}
                    <div className="relative aspect-[4/3] bg-slate-100/90 border-b border-border/40 overflow-hidden p-2.5 flex items-center justify-center">
                      <DocumentPreview html={item.previewHtml} setup={item.pageSetup} priority={index < columns} />
                    </div>

                    {/* Card Footer */}
                    <div className="p-3 flex flex-col gap-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <div className="size-6 rounded-md bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                            <FileText className="size-3.5" />
                          </div>
                          {isEditing ? (
                            <input
                              value={editing.title}
                              onChange={(e) => onTitleChange(e.target.value)}
                              autoFocus
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') onSaveEdit()
                                if (e.key === 'Escape') onCancelEdit()
                              }}
                              className="flex-1 min-w-0 h-7 rounded-md bg-background text-foreground text-sm px-2 outline-none border border-ring font-medium"
                              style={{ fontFamily: 'inherit' }}
                              onClick={(e) => e.stopPropagation()}
                            />
                          ) : null}
                          {isEditing ? (
                            <RenameButtons onSave={onSaveEdit} onCancel={onCancelEdit} />
                          ) : (
                            <h3
                              className="text-sm font-semibold text-foreground truncate m-0 tracking-tight"
                              title={item.title}
                            >
                              {item.title}
                            </h3>
                          )}
                        </div>

                        {!isEditing && (
                          // Share lives in this menu: a separate button left narrow cards no room for the title.
                          <div className="flex items-center gap-0.5 shrink-0">
                            <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                className="flex items-center justify-center w-7 h-7 rounded-full bg-transparent text-muted-foreground border-none cursor-pointer opacity-60 transition-all hover:opacity-100 hover:bg-foreground/5 group-hover:opacity-100 data-[state=open]:opacity-100 shrink-0"
                                onClick={(e) => e.stopPropagation()}
                                title="Document actions"
                                aria-label="Document actions"
                              >
                                <MoreVertical className="size-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" style={{ minWidth: '160px' }}>
                              {readOnlyView ? (
                                <>
                                  <DropdownMenuItem
                                    onSelect={() => onRestore(item.id)}
                                    className="cursor-pointer gap-2 text-sm text-foreground"
                                  >
                                    <RotateCcw className="size-3.5" /> Restore
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onSelect={() => onDelete(item.id, item.kind)}
                                    className="cursor-pointer gap-2 text-sm text-destructive"
                                  >
                                    <Trash2 className="size-3.5" /> Delete permanently
                                  </DropdownMenuItem>
                                </>
                              ) : (
                                <>
                                  {pinMenuItem(item)}
                                  <DropdownMenuItem
                                    onSelect={() => onStartEdit(item.id, item.title, item.kind)}
                                    className="cursor-pointer gap-2 text-sm text-foreground"
                                  >
                                    <Pencil className="size-3.5" /> Rename
                                  </DropdownMenuItem>
                                  {onShare && item.kind === 'file' && (
                                    <DropdownMenuItem
                                      onSelect={() => onShare(item.id)}
                                      className="cursor-pointer gap-2 text-sm text-foreground"
                                    >
                                      <Share2 className="size-3.5" /> Share
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onSelect={() => onDelete(item.id, item.kind)}
                                    className="cursor-pointer gap-2 text-sm text-destructive"
                                  >
                                    <Trash2 className="size-3.5" /> Delete
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-xs text-muted-foreground mt-1">
                        {item.ownerName ? (
                          <span className="flex items-center gap-1.5 truncate" title={item.ownerName}>
                            <GraduationCap className="size-3 shrink-0 opacity-70" />
                            <span className="truncate">{item.ownerName}</span>
                          </span>
                        ) : (
                          <span>Opened {formatDate(item.updatedAt)}</span>
                        )}
                        <span className="inline-flex items-center gap-1 shrink-0">
                          {item.pinned && <Pin className="size-3 text-primary" aria-label="Pinned" />}
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-primary/80 bg-primary/10 px-1.5 py-0.5 rounded">Doc</span>
                        </span>
                      </div>
                    </div>
                  </div>
                  </Fragment>
                )
              })}
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              {/* Header row */}
              <div className="flex items-center gap-4 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/40">
                <span className="w-8" />
                <span className="flex-1">Name</span>
                <span className="w-32 text-left hidden md:block">Last opened</span>
                <span className="w-32 text-left hidden md:block">Owner</span>
                <span className="w-8" />
              </div>

              {shownItems.map((item) => {
                const isEditing = editing?.id === item.id
                const isSelected = selectedIds.has(item.id)
                const ownerLabel = item.ownerName ?? user?.email?.split('@')[0] ?? 'Unknown'
                const ownerInitials = ownerLabel.substring(0, 2).toUpperCase()

                return (
                  <Fragment key={item.id}>
                  <div
                    draggable={!isEditing}
                    onDragStart={(e) => onDragStart(e, item.id)}
                    onClick={(e) => onSelect(item.id, e)}
                    onDoubleClick={() => handleDoubleClick(item)}
                    onContextMenu={(e) => handleContextMenu(e, item)}
                    className={`group flex items-center gap-4 px-4 py-3 rounded-xl cursor-pointer border border-transparent transition-all duration-150 ${
                      isSelected
                        ? 'bg-primary/10 border-primary/40 ring-1 ring-primary/30'
                        : 'hover:bg-card hover:border-border/60 hover:shadow-xs'
                    }`}
                  >
                    {/* Icon */}
                    <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <FileText className="size-4" strokeWidth={1.75} />
                    </div>

                    {/* Name */}
                    <div className="flex-1 min-w-0">
                      {isEditing ? (
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            value={editing.title}
                            onChange={(e) => onTitleChange(e.target.value)}
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') onSaveEdit()
                              if (e.key === 'Escape') onCancelEdit()
                            }}
                            className="flex-1 min-w-0 h-8 rounded-md bg-background text-foreground text-sm px-2 outline-none border border-ring font-medium"
                            style={{ fontFamily: 'inherit' }}
                            onClick={(e) => e.stopPropagation()}
                          />
                          <RenameButtons onSave={onSaveEdit} onCancel={onCancelEdit} />
                        </div>
                      ) : (
                        <div>
                          <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground min-w-0" title={item.title}>
                            {item.pinned && <Pin className="size-3.5 shrink-0 text-primary" aria-label="Pinned" />}
                            <span className="truncate">{item.title}</span>
                          </span>
                          <span className="block md:hidden text-xs text-muted-foreground truncate mt-0.5">
                            Opened • {formatDate(item.updatedAt)}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Reason suggested (using Modified date) */}
                    <span className="w-32 text-left text-xs font-medium text-muted-foreground shrink-0 truncate hidden md:block">
                      {formatDate(item.updatedAt)}
                    </span>

                    {/* Owner */}
                    <div className="w-32 items-center gap-2 text-left text-xs text-muted-foreground shrink-0 hidden md:flex">
                      <div className="size-5 rounded-full bg-primary/20 text-primary flex items-center justify-center overflow-hidden shrink-0 font-bold text-[10px]">
                        {ownerInitials}
                      </div>
                      <span className="truncate">{ownerLabel}</span>
                    </div>

                    {/* Actions */}
                    <div className={`flex items-center justify-end gap-1 shrink-0 ${readOnlyView ? '' : 'w-8'}`}>
                      {!isEditing && readOnlyView ? (
                        <>
                          <button
                            title="Open (view only)"
                            onClick={(e) => { e.stopPropagation(); navigate(documentPath(item, true)) }}
                            className="flex items-center justify-center w-8 h-8 rounded-full bg-transparent text-muted-foreground border-none cursor-pointer transition-colors hover:bg-secondary"
                          >
                            <Eye className="size-4" />
                          </button>
                          <button
                            title="Restore"
                            onClick={(e) => { e.stopPropagation(); onRestore(item.id) }}
                            className="flex items-center justify-center w-8 h-8 rounded-full bg-transparent text-foreground border-none cursor-pointer transition-colors hover:bg-secondary"
                          >
                            <RotateCcw className="size-4" />
                          </button>
                          <button
                            title="Delete permanently"
                            onClick={(e) => { e.stopPropagation(); onDelete(item.id, item.kind) }}
                            className="flex items-center justify-center w-8 h-8 rounded-full bg-transparent text-destructive border-none cursor-pointer transition-colors hover:bg-destructive/10"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </>
                      ) : (
                        !isEditing && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                className="flex items-center justify-center w-8 h-8 rounded-full bg-transparent text-muted-foreground border-none cursor-pointer opacity-60 transition-opacity hover:opacity-100 hover:bg-secondary group-hover:opacity-100 data-[state=open]:opacity-100 shrink-0"
                                onClick={(e) => e.stopPropagation()}
                                title="Document actions"
                                aria-label="Document actions"
                              >
                                <MoreVertical className="size-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" style={{ minWidth: '160px' }}>
                              {pinMenuItem(item)}
                              <DropdownMenuItem
                                onSelect={() => onStartEdit(item.id, item.title, item.kind)}
                                className="cursor-pointer gap-2 text-sm text-foreground"
                              >
                                <Pencil className="size-3.5" /> Rename
                              </DropdownMenuItem>
                              {onShare && item.kind === 'file' && (
                                <DropdownMenuItem
                                  onSelect={() => onShare(item.id)}
                                  className="cursor-pointer gap-2 text-sm text-foreground"
                                >
                                  <Share2 className="size-3.5" /> Share
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onSelect={() => onDelete(item.id, item.kind)}
                                className="cursor-pointer gap-2 text-sm text-destructive"
                              >
                                <Trash2 className="size-3.5" /> Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )
                      )}
                    </div>
                  </div>
                  </Fragment>
                )
              })}
            </div>
          )}

          {hidden > 0 && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setRows((current) => current + ROWS_PER_PAGE)}
                className="inline-flex items-center gap-2 h-9 px-5 rounded-lg border border-border bg-card text-sm font-medium text-foreground cursor-pointer transition-colors hover:bg-secondary"
                style={{ fontFamily: 'inherit' }}
              >
                Show more
                <span className="text-xs font-normal text-muted-foreground">({hidden} more)</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── Context Menu ────────────────────────────── */}
      {ctxMenu && (
        <ContextMenuOverlay
          ctx={ctxMenu}
          onClose={() => setCtxMenu(null)}
          readOnlyView={readOnlyView}
          onRename={() => onStartEdit(ctxMenu.item.id, ctxMenu.item.title, ctxMenu.item.kind)}
          onRestore={() => onRestore(ctxMenu.item.id)}
          onDelete={() => onDelete(ctxMenu.item.id, ctxMenu.item.kind)}
          onShare={onShare ? () => onShare(ctxMenu.item.id) : undefined}
          onTogglePin={onTogglePin && ctxMenu.item.kind === 'file' ? () => onTogglePin(ctxMenu.item.id, !ctxMenu.item.pinned) : undefined}
        />
      )}

      {/* ── Class roster ─────────────────────────────── */}
      {rosterFolder && (
        <ClassRosterModal
          folder={rosterFolder}
          onClose={() => setRosterFolder(null)}
          onChanged={onFoldersChanged}
        />
      )}
    </div>
  )
}