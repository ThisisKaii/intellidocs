import { hasBodyText } from '@/lib/bodyText'
import { announceDocumentSaved } from '@/lib/documentSavedEvent'
import { professorFeaturesEnabled } from '@/lib/features'
import { feedbackBlock } from '@/lib/feedbackBlock'
import { useEffect, useRef, useState, useCallback, useMemo, type ChangeEvent } from 'react'
import { useParams, Link, useSearchParams, useNavigate } from 'react-router-dom'
import { setActiveDocumentId } from '@/lib/activeDocument'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { api, type AIGroundedPaper, type AISuggestionGroup, type DocumentFeedback, type DocumentRecord, type DocumentTabSummary, type EditorJson, type PageNumberFormat, type TabNumbering, type TierCheckResponse } from '@/services/api'
import { getHTMLFromFragment } from '@tiptap/core'
import TabSidebar from '@/components/editor/TabSidebar'
import SplitTabsDialog from '@/components/editor/SplitTabsDialog'
import TabLayoutMeasurer, { type TabFacts } from '@/components/editor/TabLayoutMeasurer'
import CaptionSettingsDialog from '@/components/editor/CaptionSettingsDialog'
import { isTypographyOverride, OVERRIDE_FORK_THRESHOLD, structuralRole } from '@/lib/presetFormatting'
import { DEFAULT_CAPTIONS, IEEE_CAPTIONS, type CaptionConfig } from '@/components/editor/captionNumbering'
import { inSuggestionScope, readSuggestionScope, storeSuggestionScope, type SuggestionScope } from '@/lib/suggestionScope'
import { dismissSplitPrompt, insertTabBreaks, proposalWordCounts, proposeChapterSplit, splitPromptDismissed, type ProposedTab } from '@/lib/documentTabs'
import { defaultTabFormat, resolveTabNumbering, sectionTabNumbering, splitNumbering, tabPageLabel } from '@/lib/tabNumbering'
import { readSectionProps } from '@/lib/sectionProps'
import ExportTabsDialog, { type ExportChoice } from '@/components/editor/ExportTabsDialog'
import WholeDocumentView from '@/components/editor/WholeDocumentView'
import { documentOutline, pageFinder, type CrossTabEntries } from '@/components/editor/DocumentParts'
import { captionScheme, findCaptions, type CaptionContext } from '@/components/editor/captionNumbering'
import { bodyForExport, exportTitle, selectedTabs, type ExportFormat } from '@/lib/tabExport'
import { exportDocumentPdf, exportThesisWord } from '@/lib/thesisExport'
import { exportIeeeDocx } from '@/lib/ieeeExport'
import {
  TiptapToolbar,
  downloadDOCX,
  downloadHTML,
  type Editor,
  type PageSizeKey,
  type PageOrientation,
  type MarginValues,
  type HeaderFooterConfig,
  type HeaderFooterPlacement,
} from '@/components/editor/TiptapEditor'
import { PagedEditor, type EditorCollaboration } from '@/components/editor/PagedEditor'
import { textRangeInside } from '@/components/editor/selectionRanges'
import type { Transaction } from '@tiptap/pm/state'
import { LogoMark } from '@/components/Logo'
import { UserMenu } from '@/components/UserMenu'
import {
  type BehaviorEventPayload,
  createBehaviorEvent,
} from '@/components/editor/behaviorListener'
import type { GrammarIssue } from '@/components/editor/GrammarPanel'
import type { Suggestion } from '@/components/editor/SuggestionPanel'
import TwoColumnPrompt from '@/components/TwoColumnPrompt'
import DocumentTypePrompt from '@/components/DocumentTypePrompt'
import { GenreBadge } from '@/components/editor/GenreBadge'
import { canUsePreset } from '@/lib/presetAccess'
import { headingLikeLines } from '@/lib/headingLikeLines'
import { describePresetChanges, presetFontFamily } from '@/lib/presetSummary'
import { applyPresetToBody } from '@/components/editor/chatFormatting'
import { buildGenreSignals, type DocumentGenre, type GenreSource } from '@/lib/genreSignals'
import { IeeePrintPreview } from '@/components/editor/IeeePrintPreview'
import { IeeeConvertCopyDialog } from '@/components/editor/IeeeRestructureDialog'
import { buildIeeeHtmlFromDoc, buildIeeeHtmlFromHtml } from '@/components/editor/ieeeConvertCommand'
import { type FormatSuggestion } from '@/components/editor/FormatPrompt'
import EditorSidePanel, { grammarCardKey, type SidePanelTab, type SuggestionReview } from '@/components/editor/EditorSidePanel'
import { ACADEMIC_PRESETS, USER_PRESETS_CHANGED, basePresetKey, findAcademicPreset, registerUserPresets } from '@/components/editor/academicPresets'
import { hasDriftedFromPreset } from '@/components/editor/documentBlueprints'
import PresetForkPrompt from '@/components/PresetForkPrompt'
import { applyStyleCommand } from '@/components/editor/styleCommands'
import WordProgress from '@/components/editor/WordProgress'
import { useWebOriginalityJob } from '@/lib/originalityJobs'
import DocumentZoomWidget, { clampZoom, ZOOM_STEP } from '@/components/editor/DocumentZoomWidget'
import { PAGE_SIZES } from '@/components/editor/HeaderFooterPlugin'
import { useAuth } from '@/hooks/useAuth'
import { useCollaboration } from '@/hooks/useCollaboration'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import ShareModal from '@/components/ShareModal'
import PersonalizationProfileModal from '@/components/editor/PersonalizationProfileModal'
import { ShieldCheck, ShieldOff, Shield, PanelRight, PanelRightClose, Share2, PanelLeft, PanelLeftClose, Cloud, CloudOff, RefreshCw, Loader2 } from 'lucide-react'
import { useGrammarCheck } from '@/hooks/useGrammarCheck'
import { useAutoFormatScanner, classifyStructuralRole, REMOVE_BLANK_LINES, type ScannerSuggestion } from '@/hooks/useAutoFormatScanner'
import { isBlankParagraph } from '@/lib/blankLines'
import { CENTER_FIGURE, FIX_CAPTION_NUMBER, UNWRAP_FIGURE, centerFigure, unwrapFigure } from '@/lib/figurePlacement'
import { describeBlock, isFormatSatisfied, isTitleCandidate } from '@/lib/formatSatisfied'
import { documentUsesHeadingStyles, isHeadingStyleFormat } from '@/lib/headingStyles'
import { buildStyleProfile, documentStyleOverrides } from '@/lib/documentStyleProfile'
import type { PageLayoutData } from '@/lib/pageLayout'
import { addLearnedFormatSteps, type LearnedFormatSpec } from '@/lib/learnedFormat'
import { dismissFontNotice, fontFamiliesIn, fontNoticeDismissed, missingFonts } from '@/lib/fontAvailability'
import { findHeadingPosition } from '@/components/editor/OutlineNavigator'
import { extractTOCFromHTML } from '@/components/editor/TableOfContents'
import type { TOCEntry } from '@/components/editor/TableOfContents'
import { OutlineNavigator } from '@/components/editor/OutlineNavigator'
import { CitationAssistant } from '@/components/editor/CitationAssistant'
import HelpSheet from '@/components/editor/HelpSheet'
import { CITATION_STYLE_LABELS, citeReferences, formatBibliographyEntry, generateCitationKey, orderForBibliography, type CitationData, type CitationNumberMap, type CitationReference, type CitationStyle } from '@/lib/citationFormats'
import { onFindCitationsRequest } from '@/lib/findCitationsRequest'
import { onAutoCaptionRequest } from '@/lib/autoCaptionRequest'
import type { TextRange } from '@/components/editor/chatFormatting'
import DocumentPartsPanel from '@/components/editor/DocumentPartsPanel'
import { buildReferenceNodes, insertOrUpdateGenerated, pageNumberAt, referencesHeadingEnd } from '@/components/editor/DocumentParts'
import { OfflineIndicator } from '@/components/editor/OfflineIndicator'
import { useOfflineSync } from '@/hooks/useOfflineBuffer'
import { useEditorPreferences } from '@/hooks/useEditorPreferences'
import { confidenceThreshold, highlightColorCss, setEditorPreferences } from '@/lib/editorPreferences'
import { readFormatSnapshot } from '@/lib/formatSnapshot'
import { clearLocalDraft, readLocalDraft, writeLocalDraft, type LocalDraft } from '@/lib/localDraft'
import { fetchAnnouncedDocument, isDocSyncNotice, isNewer, type DocSyncNotice } from '@/lib/docSync'
import {
  cacheDocumentRead,
  evictCachedDocument,
  getCachedDocumentRead,
} from '@/hooks/useDocumentCache'
import { supabase } from '@/lib/supabase'
import { type RealtimeChannel } from '@supabase/supabase-js'

const AUTOSAVE_DELAY = 3000
const MAX_SAVE_RETRIES = 3

// Darkened 700-level hues so the white 10px initials meet WCAG AA (4.5:1).
const AVATAR_COLORS = [
  '#b91c1c', '#1d4ed8', '#047857', '#b45309',
  '#6d28d9', '#be185d', '#0e7490', '#4d7c0f',
]

/** Deterministic avatar color for a collaborator. */
/** The caption settings a preset gives its documents (IEEE and APA have their own; the rest the default). */
function captionsForPreset(key: string | null | undefined): CaptionConfig {
  const base = basePresetKey(key)
  return findAcademicPreset(base ?? key)?.captions ?? (base === 'ieee' ? IEEE_CAPTIONS : DEFAULT_CAPTIONS)
}

/** Where this browser remembers whether the editor's side panel was open. */
const RIGHT_PANEL_KEY = 'intellidocs.rightPanelOpen'

/** The citation style a preset gives its documents (a user's own preset takes its base preset's). */
function citationStyleForPreset(key: string | null | undefined): CitationStyle | undefined {
  return findAcademicPreset(key)?.citationStyle ?? findAcademicPreset(basePresetKey(key) ?? key)?.citationStyle
}

/**
 * The citation style this browser kept for a document, if the author has used it (see the references
 * copy below). The copy is written as soon as the page opens, with the default style, so a copy
 * without references is not a choice.
 */
function browserCitationStyle(documentId: string): CitationStyle | null {
  try {
    const raw = localStorage.getItem(`intellidocs.references.${documentId}`)
    const saved = raw ? (JSON.parse(raw) as Partial<CitationData>) : null
    if (!saved || !Array.isArray(saved.references) || saved.references.length === 0) return null
    const style = saved.style
    return style && style in CITATION_STYLE_LABELS ? style : null
  } catch {
    return null
  }
}

/** Where a document's unsaved local copy is kept: per tab for a document split into tabs. */
function tabDraftKey(documentId: string, tabId: string | null): string {
  return tabId ? `${documentId}#${tabId}` : documentId
}

/** Keep the open tab in the address bar (`?tab=`), so a reload or a shared link opens the same tab. */
function setTabInUrl(tabId: string | null): void {
  const url = new URL(window.location.href)
  if (tabId) url.searchParams.set('tab', tabId)
  else url.searchParams.delete('tab')
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url)
}

function avatarColor(userId: string): string {
  let hash = 0
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}

/** Two-letter initials for an avatar circle. */
function avatarInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

/** Presence-tracked collaborator entry. */
interface RemotePresence {
  user_id: string
  display_name: string
  color: string
  updated_at: number
}

const AUTO_FORMAT_DELAY = 1200
const AUTO_FORMAT_CONFIDENCE_THRESHOLD = 0.22
const AUTO_FORMAT_SUPPRESSION_MS = 5 * 60 * 1000

/** One plain sentence explaining why a chip suggestion is offered. */
function describeSuggestionReason(prompt: { suggestionSource?: string; formatGroup?: string; groupMembers?: unknown[]; detail?: string }): string {
  if (prompt.detail) return `${prompt.detail}.`
  if (prompt.suggestionSource === 'learned') return 'You formatted matching text this way before, so IntelliDocs is offering the same look here.'
  if (prompt.formatGroup?.startsWith('blueprint-')) return 'Your document type has a standard style for this part, and a few blocks do not match it yet.'
  if (prompt.formatGroup) return 'Blocks that play the same role in your document are styled differently.'
  if (prompt.suggestionSource === 'ml') return 'Predicted from how similar documents are laid out.'
  return 'This line looks like it should be formatted this way, based on its wording and position.'
}

/** CSS that draws a suggestion's look on the page, or null when it cannot be drawn as a style. */
function suggestionPreviewStyle(prompt: {
  format: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  fontSize?: number | null
  textAlign?: string
}): { inlineStyle: string; blockStyle: string } | null {
  const inline: string[] = []
  const block: string[] = []
  if (prompt.bold) inline.push('font-weight:700')
  if (prompt.italic) inline.push('font-style:italic')
  if (prompt.underline) inline.push('text-decoration:underline')
  if (typeof prompt.fontSize === 'number' && prompt.fontSize > 0) inline.push(`font-size:${prompt.fontSize}pt`)
  if (prompt.textAlign) block.push(`text-align:${prompt.textAlign}`)
  switch (prompt.format) {
    case 'bold': inline.push('font-weight:700'); break
    case 'italic': inline.push('font-style:italic'); break
    case 'underline': inline.push('text-decoration:underline'); break
    case 'heading1': case 'h1': inline.push('font-size:20pt', 'font-weight:700'); break
    case 'heading2': case 'h2': inline.push('font-size:16pt', 'font-weight:700'); break
    case 'heading3': case 'h3': inline.push('font-size:14pt', 'font-weight:700'); break
    case 'title': inline.push('font-size:22pt', 'font-weight:700'); block.push('text-align:center'); break
    default: break
  }
  if (inline.length === 0 && block.length === 0) return null
  return { inlineStyle: inline.join(';'), blockStyle: block.join(';') }
}

/** Show the model's real confidence as a whole percent (never rescaled upward). */
function confidenceToPercent(confidence: number): number {
  return Math.min(99, Math.max(1, Math.round(confidence * 100)))
}

/** Key that remembers a rejected suggestion for one piece of text, so it is not re-offered. */
function suppressionKey(format: string, text: string): string {
  return `${format}::${text.trim().toLowerCase()}`
}

/** Char delta in one editor update treated as a bulk insertion (paste). */
const COMPOSITION_PASTE_MIN_CHARS = 50

/** Char delta in one editor update treated as a bulk deletion. */
const COMPOSITION_DELETE_MIN_CHARS = 20

/** How long typed characters accumulate before one 'type' event is logged. */
const COMPOSITION_TYPING_FLUSH_MS = 15_000

/** Ignore composition deltas right after a document load (hydration window). */
const COMPOSITION_LOAD_SUPPRESS_MS = 5_000

export default function Document(): JSX.Element {
  const { id } = useParams()
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  // `?readonly=1` is used when opening a trash document (view only).
  // `?share=TOKEN` grants read-only access to non-owners via a share link.
  const shareToken = searchParams.get('share') ?? undefined
  const [viewOnly, setViewOnly] = useState<boolean>(false)
  /** Why the document could not be opened (no access, or gone); null once it loads. */
  const [loadError, setLoadError] = useState<string | null>(null)
  const readOnly = searchParams.get('readonly') === '1' || viewOnly
  const originalityJob = useWebOriginalityJob(!readOnly && id ? id : '')
  const [docOwnerId, setDocOwnerId] = useState<string | null>(null)
  const [shareOpen, setShareOpen] = useState<boolean>(false)
  const [profileModalOpen, setProfileModalOpen] = useState<boolean>(false)
  const docChannelRef = useRef<RealtimeChannel | null>(null)
  const [remotePresence, setRemotePresence] = useState<Map<string, RemotePresence>>(new Map())

  // Document tabs (a document split into chapter tabs, migration 048): the tabs (null until the
  // document loads, [] when it has none), the tab open in the editor, and — separately — the tab whose
  // text the save refs below hold, so a save during a switch can never land in the wrong tab.
  const [docTabs, setDocTabs] = useState<DocumentTabSummary[] | null>(null)
  const docTabsRef = useRef<DocumentTabSummary[] | null>(null)
  docTabsRef.current = docTabs
  const [activeTabId, setActiveTabId] = useState<string | null>(null)
  const contentTabRef = useRef<string | null>(null)
  // The document-wide fields (title, header/footer, page setup) as last saved, for a tabbed save.
  const savedDocumentFieldsRef = useRef<string>('')
  const [tabBusy, setTabBusy] = useState<boolean>(false)
  // The whole document, read-only, one tab under another (instead of the open tab's editor).
  const [wholeView, setWholeView] = useState<boolean>(false)
  // Bumped to load the document again (after a split, merge, tab delete or restored version).
  const [reloadKey, setReloadKey] = useState<number>(0)
  const isTabbed = Boolean(docTabs && docTabs.length > 0)

  // Live collaboration: a shared Yjs document per open document (per open tab when it has tabs),
  // or solo when that isn't possible.
  const collabRoom = id && isTabbed && activeTabId ? `${id}/${activeTabId}` : id
  const collab = useCollaboration(collabRoom, shareToken, Boolean(user?.id))
  const collabModeRef = useRef(collab.mode)
  collabModeRef.current = collab.mode
  // The document id whose server copy has been applied (or failed to load).
  const [loadedDocId, setLoadedDocId] = useState<string | null>(null)
  // The shared editor mounts only after the server copy is in: that copy reaches the editor as a
  // `content` change, and arriving after the shared document it would overwrite everyone's edits.
  const editorReady = collab.mode === 'solo' || (collab.mode === 'collab' && loadedDocId === id && collab.room === collabRoom)
  const collabUserName = (user?.displayName || user?.email?.split('@')[0] || 'Anonymous').trim()
  const editorCollaboration = useMemo<EditorCollaboration | null>(
    () =>
      collab.mode === 'collab' && collab.ydoc && collab.provider && user?.id
        ? { ydoc: collab.ydoc, provider: collab.provider, user: { name: collabUserName, color: avatarColor(user.id) } }
        : null,
    [collab.mode, collab.ydoc, collab.provider, user?.id, collabUserName]
  )

  const [editor, setEditor] = useState<Editor | null>(null)
  // The current editor for handlers registered once (closing the tab reads its latest content).
  const liveEditorRef = useRef<Editor | null>(null)
  liveEditorRef.current = editor

  /**
   * The page each text is on in the open editor (null when no paragraph has it), so History can say
   * which pages a change is on. Matched on the paragraph's start, as the History diff gives it.
   */
  const findChangePages = useCallback((texts: Array<string | null>): Array<number | null> => {
    const live = liveEditorRef.current
    if (!live || live.isDestroyed) return texts.map(() => null)
    const key = (text: string): string => text.replace(/[\u00a0\s]+/g, ' ').trim().slice(0, 80)
    const starts = new Map<string, number>()
    live.state.doc.descendants((node, pos) => {
      if (!node.isTextblock) return true
      const text = key(node.textContent)
      if (text && !starts.has(text)) starts.set(text, pos + 1)
      return false
    })
    const pageOf = pageFinder(live)
    return texts.map((text) => {
      const pos = text ? starts.get(key(text)) : undefined
      return pos === undefined ? null : pageOf(pos)
    })
  }, [])

  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const savingRef = useRef<boolean>(false)
  /**
   * True only once the server copy of this document has been applied. The
   * "latest" refs below start as 'Untitled Document' / '' and the empty editor
   * emits an update on mount, so a save before the load finishes would write
   * those defaults over the real document (it did, whenever the fetch took
   * longer than AUTOSAVE_DELAY). Nothing is saved while this is false.
   */
  const documentLoadedRef = useRef<boolean>(false)
  /**
   * Whether the body loaded from the server had text, and whether the user has typed, pasted or
   * dropped anything since. A body the editor could not read comes out empty; saving that over a
   * stored body with text erased whole imported tabs, so such a save is refused (see saveDocument).
   */
  const loadedHadTextRef = useRef<boolean>(false)
  const userInputSinceLoadRef = useRef<boolean>(false)
  /**
   * Whether the user has done anything since the document or tab loaded: typed, clicked, pasted or
   * dropped. Until then a content change is the editor settling what it loaded (it writes the stored
   * HTML in its own normal form), not an edit: saving it marked every opened document "Unsaved
   * changes" and added a History version identical to the text.
   */
  const userActedSinceLoadRef = useRef<boolean>(false)
  const latestTitleRef = useRef<string>('Untitled Document')
  /** The last title that was not blank: what a cleared title field goes back to (the server keeps it). */
  const keptTitleRef = useRef<string>('Untitled Document')
  const latestContentRef = useRef<string>('')
  /**
   * The editor's JSON of latestContentRef, saved with it. Null when the content came from somewhere
   * other than the editor (an import, a pre-JSON version): the HTML is then saved alone, and the
   * server clears the stored JSON so it cannot load over the newer HTML.
   */
  const latestJsonRef = useRef<EditorJson | null>(null)
  const latestFormatHistoryRef = useRef<string[]>([])
  const pendingSaveRef = useRef<boolean>(false)
  const saveRetryCountRef = useRef<number>(0)
  const autoFormatTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const suppressedAutoFormatsRef = useRef<Record<string, number>>({})
  // Set while a grammar/spelling replacement dispatches its own transaction.
  // The resulting content change must not re-trigger auto-formatting (especially
  // the auto-apply tier) — fixing a typo should never reformat the paragraph.
  const suppressAutoFormatRef = useRef<boolean>(false)
  // Composition telemetry for timeline forensics: plain-text length bookkeeping
  // (never text content), pending typed characters, and a load-suppress window.
  const compositionRef = useRef({ lastTextLength: 0, pendingTypedChars: 0, suppressUntil: 0 })
  const compositionFlushTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [title, setTitle] = useState<string>('Untitled Document')
  // Whatever set the title (loading, a rename, an import, a recovered draft), remember the last
  // non-blank one for handleTitleBlur.
  useEffect(() => {
    if (title.trim()) keptTitleRef.current = title
  }, [title])
  // Any keyboard, clipboard or drop input counts as the user editing (see loadedHadTextRef).
  useEffect(() => {
    const mark = (): void => {
      userInputSinceLoadRef.current = true
    }
    const events = ['keydown', 'paste', 'cut', 'drop'] as const
    const acted = (): void => {
      userActedSinceLoadRef.current = true
    }
    const actions = ['keydown', 'paste', 'cut', 'drop', 'pointerdown'] as const
    for (const name of events) window.addEventListener(name, mark, true)
    for (const name of actions) window.addEventListener(name, acted, true)
    return () => {
      for (const name of events) window.removeEventListener(name, mark, true)
      for (const name of actions) window.removeEventListener(name, acted, true)
    }
  }, [])
  const [content, setContent] = useState<string>('')
  /** Saved editor JSON handed to the editor with each external `content` load (it loads in preference). */
  const [contentJson, setContentJson] = useState<EditorJson | null>(null)
  const latestHeaderRef = useRef<string>('')
  const latestFooterRef = useRef<string>('')
  const [headerContent, setHeaderContent] = useState<string>('')
  const [footerContent, setFooterContent] = useState<string>('')
  const [showHeader, setShowHeader] = useState<boolean>(false)
  const [showFooter, setShowFooter] = useState<boolean>(false)
  const [headerNumberFormat, setHeaderNumberFormat] = useState<PageNumberFormat>('none')
  const [footerNumberFormat, setFooterNumberFormat] = useState<PageNumberFormat>('none')
  // The user's presets made from their own documents: a document bound to one gets its look.
  // Pictures inserted in the editor are stored as this document's.
  useEffect(() => {
    setActiveDocumentId(id ?? null)
    return () => setActiveDocumentId(null)
  }, [id])

  // Reloaded when the Styles panel makes or imports one.
  const [, setUserPresetsVersion] = useState(0)
  useEffect(() => {
    let cancelled = false
    const load = (): void => {
      api.formatting
        .listUserPresets()
        .then((presets) => {
          if (cancelled) return
          registerUserPresets(presets)
          setUserPresetsVersion((version) => version + 1)
        })
        .catch(() => {
          // No user presets (or the table is not there yet): the built-in presets still work.
        })
    }
    load()
    window.addEventListener(USER_PRESETS_CHANGED, load)
    return () => {
      cancelled = true
      window.removeEventListener(USER_PRESETS_CHANGED, load)
    }
  }, [])
  const [headerPlacement, setHeaderPlacement] = useState<HeaderFooterPlacement>('split')
  const [footerPlacement, setFooterPlacement] = useState<HeaderFooterPlacement>('split')
  const [headerMarginIn, setHeaderMarginIn] = useState<number>(0.5)
  const [footerMarginIn, setFooterMarginIn] = useState<number>(0.5)
  const [differentFirstPage, setDifferentFirstPage] = useState<boolean>(false)
  const [pageLayout, setPageLayout] = useState<PageLayoutData | null>(null)
  // Fonts the document names that this computer lacks (the notice is dismissed per document).
  const [missingDocFonts, setMissingDocFonts] = useState<string[]>([])
  const latestHeaderSettingsRef = useRef({
    showHeader: false,
    showFooter: false,
    headerNumberFormat: 'none' as PageNumberFormat,
    footerNumberFormat: 'none' as PageNumberFormat,
  })
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved' | 'error'>('saved')
  // True while the server refuses saves because the account is out of storage.
  const [storageFull, setStorageFull] = useState(false)
  /** Set when a baseline user picks a thesis preset, which needs student verification. */
  const [presetLocked, setPresetLocked] = useState(false)
  /** "See changes" after a preset applies: what it set up, and the result of reformatting existing text. */
  const [presetToast, setPresetToast] = useState<{ presetKey: string; summary: string; result: string | null } | null>(null)
  const presetToastTimer = useRef<number | null>(null)
  useEffect(() => () => {
    if (presetToastTimer.current !== null) window.clearTimeout(presetToastTimer.current)
  }, [])
  /** Unsaved edits from an earlier session that are newer than the server copy. */
  const [recoveredDraft, setRecoveredDraft] = useState<LocalDraft | null>(null)
  const [helpOpen, setHelpOpen] = useState<boolean>(false)
  /** Spoken to screen readers after an accept, fix or dismiss, which otherwise change the page silently. */
  const [announcement, setAnnouncement] = useState<string>('')
  // The slash menu's /help command asks for the sheet through a window event.
  useEffect(() => {
    const open = (): void => setHelpOpen(true)
    window.addEventListener('intellidocs:open-help', open)
    return () => window.removeEventListener('intellidocs:open-help', open)
  }, [])
  const [wordCount, setWordCount] = useState<number>(0)
  const [formatHistory, setFormatHistory] = useState<string[]>([])

  /* ── Page layout state ─────────────────────────────────────────────── */
  const [pageSize, setPageSize] = useState<PageSizeKey>('short')
  const [margins, setMargins] = useState<MarginValues>({ top: 1, bottom: 1, left: 1, right: 1 })
  const [orientation, setOrientation] = useState<PageOrientation>('portrait')
  const latestPageSetupRef = useRef({
    pageSize: 'short' as PageSizeKey,
    margins: { top: 1, bottom: 1, left: 1, right: 1 } as MarginValues,
    orientation: 'portrait' as PageOrientation,
  })

  /** Phones and small tablets: panels start closed and the assistant is a bottom sheet. */
  const [isNarrow, setIsNarrow] = useState<boolean>(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches)
  useEffect(() => {
    const query = window.matchMedia('(max-width: 767px)')
    const onChange = (event: MediaQueryListEvent): void => setIsNarrow(event.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  // The side panel stays as the user last left it (it reopened on every load); a phone starts with it closed.
  const [rightPanelOpen, setRightPanelOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true
    try {
      const saved = window.localStorage.getItem(RIGHT_PANEL_KEY)
      if (saved === 'open' || saved === 'closed') return saved === 'open'
    } catch { /* blocked storage: fall back to the screen size */ }
    return !window.matchMedia('(max-width: 767px)').matches
  })
  useEffect(() => {
    try {
      window.localStorage.setItem(RIGHT_PANEL_KEY, rightPanelOpen ? 'open' : 'closed')
    } catch { /* blocked storage: the panel opens by default next time */ }
  }, [rightPanelOpen])
  const [sidePanelTab, setSidePanelTab] = useState<SidePanelTab>('assistant')
  // A professor's grade and comments on this submission (owner or reviewing professor only).
  const [feedback, setFeedback] = useState<DocumentFeedback | null>(null)
  // Save to Google Drive (Basic and Pro): a short status line, and "keep in sync" per document.
  const [driveNotice, setDriveNotice] = useState<{ text: string; link?: string | null } | null>(null)
  const driveNoticeTimer = useRef<number | null>(null)
  const driveSyncKey = `intellidocs.driveSync.${id ?? ''}`
  const [driveSync, setDriveSync] = useState<boolean>(() => {
    try { return localStorage.getItem(`intellidocs.driveSync.${id ?? ''}`) === '1' } catch { return false }
  })
  const driveSyncRef = useRef(driveSync)
  driveSyncRef.current = driveSync
  const lastDriveSaveRef = useRef(0)
  const driveLocked = (user?.plan ?? 'free') === 'free'

  /** Show the Drive status line for a few seconds. */
  function showDriveNotice(text: string, link?: string | null): void {
    setDriveNotice({ text, link })
    if (driveNoticeTimer.current !== null) window.clearTimeout(driveNoticeTimer.current)
    driveNoticeTimer.current = window.setTimeout(() => setDriveNotice(null), 6000)
  }

  /** Save this document to Google Drive; `quiet` (sync after autosave) only speaks up on failure. */
  async function saveToDrive(quiet = false): Promise<void> {
    if (!id) return
    if (driveLocked) {
      window.dispatchEvent(new CustomEvent('plan:limit', { detail: { message: 'Saving to Google Drive is part of Basic and Pro.', code: 'plan_feature_locked', kind: 'driveSave', limit: null, plan: 'free' } }))
      return
    }
    lastDriveSaveRef.current = Date.now()
    if (!quiet) showDriveNotice('Saving to Google Drive…')
    try {
      const saved = await api.drive.saveDocument(id)
      if (!quiet) showDriveNotice(saved.created ? 'Saved to Google Drive as a new Google Doc.' : 'Google Drive copy updated.', saved.webViewLink)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save to Google Drive'
      showDriveNotice(/connect google drive/i.test(message) ? 'Connect Google Drive in Settings → Security first.' : message)
    }
  }

  /** Turn "keep in sync" on or off for this document; turning it on saves once straight away. */
  function toggleDriveSync(): void {
    const next = !driveSync
    setDriveSync(next)
    try { localStorage.setItem(driveSyncKey, next ? '1' : '0') } catch { /* storage blocked: on for this visit only */ }
    showDriveNotice(next ? 'This document will be saved to Google Drive as you work (every 5 minutes at most).' : 'Drive sync is off for this document.')
    if (next) void saveToDrive(true)
  }

  // Formatting suggestions the plan still allows this week (null: unlimited or not known yet).
  const suggestionAllowanceRef = useRef<number | null>(null)
  useEffect(() => {
    if (!user?.id || shareToken) return
    api.billing.usage()
      .then((usage) => {
        const weekly = usage.weekly.find((item) => item.kind === 'suggestion_applied')
        suggestionAllowanceRef.current = weekly && weekly.limit !== null ? Math.max(0, weekly.limit - weekly.used) : null
      })
      .catch(() => { suggestionAllowanceRef.current = null })
  }, [user?.id, shareToken])

  /**
   * Count `count` applied formatting suggestions against the plan's weekly allowance. Returns false
   * (and opens the plan chooser) when they would go past it; the server keeps the real count.
   */
  function allowSuggestions(count: number): boolean {
    if (count <= 0) return true
    const remaining = suggestionAllowanceRef.current
    if (remaining !== null && count > remaining) {
      window.dispatchEvent(new CustomEvent('plan:limit', {
        detail: {
          message: remaining === 0
            ? 'You have applied all the formatting suggestions your plan allows this week.'
            : `Your plan allows ${remaining} more formatting ${remaining === 1 ? 'suggestion' : 'suggestions'} this week, and this would apply ${count}.`,
          code: 'plan_limit_reached',
          kind: 'suggestion_applied',
          limit: null,
          plan: user?.plan ?? 'free',
        },
      }))
      return false
    }
    if (remaining !== null) suggestionAllowanceRef.current = remaining - count
    api.usage.consume('suggestion_applied', count)
      .then((usage) => {
        const weekly = usage.weekly.find((item) => item.kind === 'suggestion_applied')
        suggestionAllowanceRef.current = weekly && weekly.limit !== null ? Math.max(0, weekly.limit - weekly.used) : null
      })
      .catch((error: { status?: number }) => { if (error.status === 402) suggestionAllowanceRef.current = 0 })
    return true
  }
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [showSuggestions, setShowSuggestions] = useState<boolean>(false)
  const [formatPrompt, setFormatPrompt] = useState<FormatSuggestion | null>(null)
  /** The review card open in the side panel ('active' = a suggestion with no list card). */
  const [expandedSuggestionKey, setExpandedSuggestionKey] = useState<string | null>(null)
  const [previewMode, setPreviewMode] = useState<'before' | 'after'>('after')
  // Learned-format match awaiting a click: highlight only, popup opens on click.
  const [pendingLearnedFormat, setPendingLearnedFormat] = useState<FormatSuggestion | null>(null)
  const [grammarIssues, setGrammarIssues] = useState<GrammarIssue[]>([])
  const [activeGrammarIssue, setActiveGrammarIssue] = useState<GrammarIssue | null>(null)
  const [suggestionRange, setSuggestionRangeState] = useState<{ from: number; to: number } | null>(null)
  // Callers pass fresh objects on every scanner sync and editor transaction; keeping the previous
  // object when nothing moved lets React bail out instead of re-rendering into the anchor effect
  // again (that cycle hit "Maximum update depth exceeded" during fast typing).
  const setSuggestionRange = useCallback((next: { from: number; to: number } | null): void => {
    setSuggestionRangeState((prev) => (prev === next || (prev && next && prev.from === next.from && prev.to === next.to) ? prev : next))
  }, [])
  /** Spotlight rect (canvas-relative px) shown briefly after an outline jump. */
  const [flashCoords, setFlashCoords] = useState<{ top: number; left: number; width: number; height: number } | null>(null)
  const [flashKey, setFlashKey] = useState<number>(0)
  const flashTimerRef = useRef<number | null>(null)
  const editorCanvasRef = useRef<HTMLDivElement>(null)
  const [isIsolated, setIsIsolated] = useState<boolean>(false)
  const [formattingPreset, setFormattingPreset] = useState<string | null>(null)
  /** Genre partition the document learns in; suggestions never come from another genre. */
  const [genre, setGenre] = useState<DocumentGenre>('general')
  const [genreSource, setGenreSource] = useState<GenreSource>('auto')
  const [spreadPreview, setSpreadPreview] = useState<boolean>(false)
  const isIeeePreset = basePresetKey(formattingPreset) === 'ieee'
  // The two-page spread is an IEEE view; leave it when the document stops being IEEE.
  useEffect(() => {
    if (!isIeeePreset) setSpreadPreview(false)
  }, [isIeeePreset])
  // Captions follow the document's own settings (Page Setup → Captions), else its preset's: IEEE
  // "Fig. 1" / "TABLE I", APA bold "Figure 1" with the title below. Opening a document only sets
  // them; labels are rewritten when the settings or the preset change, never just by opening.
  const [captionConfig, setCaptionConfig] = useState<CaptionConfig | null>(null)
  const effectiveCaptions = useMemo(() => captionConfig ?? captionsForPreset(formattingPreset), [captionConfig, formattingPreset])
  useEffect(() => {
    if (editor && !editor.isDestroyed) editor.storage.captions.labelStyle = effectiveCaptions
  }, [editor, effectiveCaptions])
  const [captionDialogOpen, setCaptionDialogOpen] = useState(false)
  const [captionBusy, setCaptionBusy] = useState(false)
  const [captionError, setCaptionError] = useState('')

  /** Save this document's caption settings (null: follow the preset) and relabel its captions. */
  async function saveCaptionSettings(next: CaptionConfig | null): Promise<void> {
    if (!id) return
    setCaptionBusy(true)
    setCaptionError('')
    try {
      await api.documents.update(id, { caption_config: next }, shareToken)
      setCaptionConfig(next)
      if (editor && !editor.isDestroyed) editor.commands.setCaptionLabelStyle(next ?? captionsForPreset(formattingPreset))
      setCaptionDialogOpen(false)
    } catch (error) {
      setCaptionError(error instanceof Error ? error.message : 'The caption settings could not be saved.')
    } finally {
      setCaptionBusy(false)
    }
  }
  /** Visual canvas zoom (1 = 100%). Layout and pagination are unaffected. */
  const [zoomLevel, setZoomLevel] = useState<number>(1)
  /** Latest zoom value for listeners bound with empty dependency lists. */
  const zoomLevelRef = useRef<number>(1)
  /** Set once the user picks a zoom; the laptop auto-fit then leaves the zoom alone. */
  const userZoomedRef = useRef<boolean>(false)
  zoomLevelRef.current = zoomLevel
  /** Non-printing alignment gridlines over each page's text area. */
  const [showGridlines, setShowGridlines] = useState<boolean>(false)
  const [citationStyle, setCitationStyle] = useState<CitationStyle>('ieee')
  const [references, setReferences] = useState<CitationReference[]>([])
  /** A message for the assistant to send, set by the selection toolbar's "Find citations". */
  const [assistantPrompt, setAssistantPrompt] = useState<string | null>(null)
  const [assistantAutoCaption, setAssistantAutoCaption] = useState(false)
  /** The citation data last loaded from or saved to the server, as JSON; edits are compared against it. */
  const savedCitationsRef = useRef<string | null>(null)
  const referencesKey = id ? `intellidocs.references.${id}` : null

  // A copy kept in this browser covers the time before the server copy loads, and
  // servers that have not applied the citation migration yet.
  useEffect(() => {
    if (!referencesKey) return
    try {
      const raw = localStorage.getItem(referencesKey)
      if (!raw) return
      const saved = JSON.parse(raw) as Partial<CitationData>
      if (Array.isArray(saved.references)) setReferences(saved.references)
      if (saved.style && saved.style in CITATION_STYLE_LABELS) setCitationStyle(saved.style)
    } catch {
      /* unreadable or blocked storage: start with no saved references */
    }
  }, [referencesKey])

  // Save style and references with the document shortly after they change.
  useEffect(() => {
    if (!id) return
    const data: CitationData = { style: citationStyle, references }
    const json = JSON.stringify(data)
    try {
      if (referencesKey) localStorage.setItem(referencesKey, json)
    } catch {
      /* storage full or blocked: the server copy is the one that matters */
    }
    if (readOnly || savedCitationsRef.current === null || savedCitationsRef.current === json) return
    const timer = window.setTimeout(() => {
      api.documents
        .update(id, { citation_data: data }, shareToken)
        .then(() => {
          savedCitationsRef.current = json
        })
        .catch((error) => console.error('Saving references failed', error))
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [id, referencesKey, citationStyle, references, readOnly, shareToken])

  // The outline starts closed below 1440 CSS px (laptops, lab monitors) so the page keeps its width; it opens on demand.
  const [leftPanelOpen, setLeftPanelOpen] = useState<boolean>(() => typeof window === 'undefined' || !window.matchMedia('(max-width: 1440px)').matches)
  const [leftPanelCollapsed, setLeftPanelCollapsed] = useState<boolean>(false)
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(null)
 
  const prefs = useEditorPreferences()
  /** Master switch for in-canvas formatting suggestions: outlines, chips and the panel list. */
  const showFormatOverlays = prefs.formattingSuggestions
  const formattingSuggestionsRef = useRef<boolean>(prefs.formattingSuggestions)
  formattingSuggestionsRef.current = prefs.formattingSuggestions
  // One preference drives every preset overlay: the guide boxes and the style borders.
  useEffect(() => {
    if (editor && !editor.isDestroyed) editor.commands.setBlueprintGuidesEnabled(prefs.showStyleGuides)
  }, [editor, prefs.showStyleGuides])
 
  /** Memoized header/footer config to prevent re-render loops in PagedEditor */
  const headerFooterConfig = useMemo<HeaderFooterConfig>(() => ({
    header: {
      default: { id: 'header-default', label: 'Header', content: headerContent, numberFormat: headerNumberFormat, startAt: 1, enabled: showHeader },
      firstPage: { id: 'header-first', label: 'First Page Header', content: '', numberFormat: 'none', startAt: 1, enabled: false },
      evenPages: { id: 'header-even', label: 'Even Page Header', content: '', numberFormat: 'none', startAt: 1, enabled: false },
      oddPages: { id: 'header-odd', label: 'Odd Page Header', content: '', numberFormat: 'none', startAt: 1, enabled: false },
      placement: headerPlacement,
    },
    footer: {
      default: { id: 'footer-default', label: 'Footer', content: footerContent, numberFormat: footerNumberFormat, startAt: 1, enabled: showFooter },
      firstPage: { id: 'footer-first', label: 'First Page Footer', content: '', numberFormat: 'none', startAt: 1, enabled: false },
      evenPages: { id: 'footer-even', label: 'Even Page Footer', content: '', numberFormat: 'none', startAt: 1, enabled: false },
      oddPages: { id: 'footer-odd', label: 'Odd Page Footer', content: '', numberFormat: 'none', startAt: 1, enabled: false },
      placement: footerPlacement,
    },
    differentFirstPage,
    differentOddEven: false,
    headerMargin: headerMarginIn,
    footerMargin: footerMarginIn,
    sections: [
      { name: 'Prelims', startPage: 0, numberFormat: 'roman', startAt: 1 },
      { name: 'Main', startPage: 1, numberFormat: 'number', startAt: 1 },
    ],
  }), [headerContent, footerContent, headerNumberFormat, footerNumberFormat, showHeader, showFooter, headerPlacement, footerPlacement, differentFirstPage, headerMarginIn, footerMarginIn])

  // Whole-document derivations (the AI's context re-parses the HTML for an outline; the outline
  // panel does the same) follow the content once typing pauses, not on every keystroke: on a
  // 20-page thesis they took most of each keystroke's time.
  const settledContent = useDebouncedValue(content, 700)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const chatContent = useMemo(() => buildAiDocumentContext(settledContent), [settledContent])

  // ── Progressive hydration state (large documents) ────────────────────
  /** True while PagedEditor is still streaming page chunks into the doc. */
  const [isHydrating, setIsHydrating] = useState(false)

  // ── Canvas header/footer direct manipulation (Bug 3) ─────────────────
  /** Set when a canvas double-click asks Page Setup to focus a field. */
  const [pageSetupFocusRequest, setPageSetupFocusRequest] = useState<'header' | 'footer' | null>(null)

  // ── Agentic auto-format scanner ──────────────────────────────────────
  const {
    suggestions: scannerSuggestions,
    activeSuggestion: scannerActive,
    acceptSuggestion: acceptScannerSuggestion,
    rejectSuggestion: rejectScannerSuggestion,
    selectSuggestion: selectScannerSuggestion,
  } = useAutoFormatScanner({
    editor,
    enabled: !!editor && !readOnly && !isHydrating && prefs.formattingSuggestions,
    minConfidence: confidenceThreshold(prefs),
    presetKey: formattingPreset,
    documentId: id,
    genre,
  })

  // Grammar + spelling auto-check runs whatever side-panel tab is open, so the
  // wavy underlines in the document never depend on the panel being visible.
  const grammarCheck = useGrammarCheck({
    text: content,
    editor,
    enabled: !!editor && !readOnly && prefs.grammarSuggestions,
    onIssues: setGrammarIssues,
  })
  // Turning grammar checking off clears its underlines and list at once.
  useEffect(() => {
    if (!prefs.grammarSuggestions) setGrammarIssues([])
  }, [prefs.grammarSuggestions])

  const ctrlPrintRef = useRef<(() => void) | null>(null)

  /** Ctrl+\ keyboard shortcut toggles the docked side panel, Ctrl+P opens clean PDF print. */
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      const mod = event.ctrlKey || event.metaKey
      // Ctrl+P opens the clean document print/PDF sheet instead of printing the raw editor UI.
      if (mod && !event.shiftKey && event.key.toLowerCase() === 'p') {
        event.preventDefault()
        ctrlPrintRef.current?.()
        return
      }
      // Ctrl+Shift+\ toggles the left outline panel
      if (mod && event.shiftKey && event.key === '\\') {
        event.preventDefault()
        setLeftPanelOpen((open) => !open)
        return
      }
      // Ctrl+\ toggles the right docked side panel
      if (mod && !event.shiftKey && event.key === '\\') {
        event.preventDefault()
        setRightPanelOpen((open) => !open)
        return
      }
      // Word-style canvas zoom shortcuts (Ctrl+= / Ctrl+- / Ctrl+0).
      // These drive the in-editor zoom only — never the browser zoom.
      if (mod && (event.key === '=' || event.key === '+')) {
        event.preventDefault()
        applyZoom(zoomLevelRef.current + ZOOM_STEP)
        return
      }
      if (mod && event.key === '-') {
        event.preventDefault()
        applyZoom(zoomLevelRef.current - ZOOM_STEP)
        return
      }
      if (mod && event.key === '0') {
        event.preventDefault()
        applyZoom(1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  /** Ctrl+MouseWheel zooms only the document canvas, like Word. */
  useEffect(() => {
    const container = editorCanvasRef.current
    if (!container) return
    function onWheel(event: WheelEvent): void {
      if (!event.ctrlKey) return
      event.preventDefault()
      const delta = event.deltaY > 0 ? -0.05 : 0.05
      applyZoom(zoomLevelRef.current + delta)
    }
    container.addEventListener('wheel', onWheel, { passive: false })
    return () => container.removeEventListener('wheel', onWheel)
    // applyZoom reads live values through refs, so an empty dep list is safe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /**
   * Change the canvas zoom while keeping the visible content centered.
   * Scaling the viewport-center point by the zoom ratio stops the reader from
   * being thrown to an unrelated part of the document.
   */
  function applyZoom(nextZoom: number): void {
    // A zoom the user picked (buttons, keys, wheel, Fit Width) is never overridden by the auto-fit below.
    userZoomedRef.current = true
    const clamped = clampZoom(nextZoom)
    const container = editorCanvasRef.current
    const current = zoomLevelRef.current
    if (!container || current <= 0 || clamped === current) {
      setZoomLevel(clamped)
      return
    }
    const contentCenterY = container.scrollTop + container.clientHeight / 2
    const ratio = clamped / current
    const newScrollTop = Math.max(0, contentCenterY * ratio - container.clientHeight / 2)
    setZoomLevel(clamped)
    requestAnimationFrame(() => {
      const el = editorCanvasRef.current
      if (el) el.scrollTop = newScrollTop
    })
  }

  /** Fit Width: zoom so the page spans roughly 90% of the visible canvas. */
  function handleFitWidth(): void {
    const container = editorCanvasRef.current
    if (!container) return
    const preset = PAGE_SIZES[pageSize]
    const pageWidthPx = orientation === 'landscape' ? preset.height : preset.width
    // The canvas container has 1rem of horizontal padding on each side.
    const available = container.clientWidth - 32
    applyZoom((available * 0.9) / pageWidthPx)
  }

  // Laptops and lab monitors (1366x768, 125% scaling leaves ~1093 CSS px): when the page does not
  // fit beside the panels, shrink it to fit, and grow it back (up to 100%) when room returns, e.g.
  // when a panel closes. Stops for good once the user picks a zoom.
  useEffect(() => {
    const container = editorCanvasRef.current
    if (!editor || !container || isNarrow) return
    const fit = (): void => {
      if (userZoomedRef.current) return
      const preset = PAGE_SIZES[pageSize]
      const pageWidthPx = orientation === 'landscape' ? preset.height : preset.width
      // 1rem canvas padding each side, plus a little air around the page.
      const fitting = clampZoom(Math.min(1, (container.clientWidth - 48) / pageWidthPx))
      if (Math.abs(fitting - zoomLevelRef.current) > 0.02) setZoomLevel(fitting)
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(container)
    return () => observer.disconnect()
  }, [editor, isNarrow, pageSize, orientation])

  // On a narrow screen, fit the page to the screen width once the canvas is up.
  useEffect(() => {
    if (!isNarrow || !editor) return
    const timer = window.setTimeout(handleFitWidth, 700)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNarrow, editor, pageSize, orientation])

  // Initialize offline sync for this document
  useOfflineSync(id)

  /** Keep the editor locked when this page is opened in read-only mode. */
  useEffect(() => {
    if (!editor || editor.isDestroyed) return
    editor.setEditable(!readOnly)
  }, [editor, readOnly])

  /** Restore a trashed document straight from the read-only page, then go home. */
  async function handleRestoreFromReadonly(): Promise<void> {
    if (!id) return
    if (!window.confirm('Restore this document? It will be moved back to your active documents.')) return
    try {
      await api.documents.restore(id)
      navigate('/dashboard', { replace: true })
    } catch (err) {
      console.error('Restore failed', err)
    }
  }

  /** Scroll the zoomed canvas so an editor position sits near the top (works at any zoom). */
  const scrollToDocPos = useCallback((pos: number, behavior: ScrollBehavior = 'smooth'): void => {
    if (!editor || editor.isDestroyed) return
    const container = editorCanvasRef.current
    if (!container) return
    requestAnimationFrame(() => {
      if (editor.isDestroyed) return
      const coords = editor.view.coordsAtPos(pos)
      const containerRect = container.getBoundingClientRect()
      const target = container.scrollTop + (coords.top - containerRect.top) / zoomLevelRef.current - 96
      container.scrollTo({ top: Math.max(0, target), behavior })
    })
  }, [editor])

  /** Select a scanner suggestion's block, outline it, and scroll it into view. */
  const jumpToScannerTarget = useCallback((suggestion: ScannerSuggestion): void => {
    if (!editor || editor.isDestroyed) return
    const pos = Math.min(suggestion.from + 1, editor.state.doc.content.size)
    editor.chain().focus().setTextSelection(pos).run()
    setSuggestionRange({ from: suggestion.from, to: suggestion.to })
    scrollToDocPos(pos)
  }, [editor, scrollToDocPos])

  /** Smooth-scroll the canvas so the given editor position sits near the top. */
  function scrollCanvasToPos(pos: number): void {
    if (!editor || editor.isDestroyed) return
    const container = editorCanvasRef.current
    if (!container) return
    requestAnimationFrame(() => {
      if (!editor || editor.isDestroyed) return
      const coords = editor.view.coordsAtPos(pos)
      const containerRect = container.getBoundingClientRect()
      const targetScrollTop =
        container.scrollTop + (coords.top - containerRect.top) / zoomLevel - 80
      container.scrollTo({ top: Math.max(0, targetScrollTop), behavior: 'smooth' })
    })
  }

  /**
   * Outline entry click: one-tap jump to the heading plus a spotlight flash.
   * The flash is a React-rendered overlay keyed to the heading's rect captured
   * *before* the selection transaction — ProseMirror re-renders the heading
   * DOM on that transaction, which used to wipe a DOM-attached CSS class and
   * caused the old two-click behaviour.
   */
  function handleOutlineHeadingClick(entry: TOCEntry, occurrence = 0): void {
    if (!editor || editor.isDestroyed) return
    const pos = findHeadingPosition(editor, entry.text, entry.level, occurrence)
    if (pos == null) return
    flashBlockAt(pos)
    editor.chain().focus().setTextSelection(pos + 1).run()
    scrollCanvasToPos(pos + 1)
  }

  /**
   * Spotlight the block containing a document position: a brief React-managed
   * flash over it (the text stays readable; nothing pops up). Used by outline
   * jumps and by opening a suggestion card in the side panel.
   */
  function flashBlockAt(pos: number): void {
    if (!editor || editor.isDestroyed) return
    const container = editorCanvasRef.current
    const size = editor.state.doc.content.size
    const $pos = editor.state.doc.resolve(Math.max(0, Math.min(pos, size)))
    const blockPos = $pos.depth >= 1 ? $pos.before(1) : pos
    const node = editor.view.nodeDOM(blockPos)
    const target = node instanceof HTMLElement ? node : node?.parentElement ?? null
    if (!target || !container) return
    const rect = target.getBoundingClientRect()
    const containerRect = container.getBoundingClientRect()
    setFlashCoords({
      top: (rect.top - containerRect.top) / zoomLevel + container.scrollTop,
      left: (rect.left - containerRect.left) / zoomLevel,
      width: rect.width / zoomLevel,
      height: rect.height / zoomLevel,
    })
    setFlashKey(Date.now())
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current)
    flashTimerRef.current = window.setTimeout(() => setFlashCoords(null), 1700)
  }

  // Drop any pending flash timer when the page unmounts.
  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current)
    }
  }, [])

  // Sync the scanner's active suggestion into the document overlay highlight.
  // The overlay is always drawn for the active suggestion; the action popup
  // only opens when the user clicks the highlighted text.
  // An open suggestion keeps pointing at its own blocks while the document changes (an earlier
  // accept, typing, a collaborator's edit): its ranges move with each edit until it is answered.
  useEffect(() => {
    if (!editor) return
    const onTransaction = ({ transaction }: { transaction: Transaction }): void => {
      if (!transaction.docChanged) return
      const map = (r: { from: number; to: number }): { from: number; to: number } => ({
        from: transaction.mapping.map(r.from, 1),
        to: transaction.mapping.map(r.to, -1),
      })
      const same = (a: { from: number; to: number }, b: { from: number; to: number }): boolean => a.from === b.from && a.to === b.to
      // Unchanged objects when nothing moved, so React bails out (see setSuggestionRange).
      setFormatPrompt((prompt) => {
        if (!prompt || (!prompt.range && !prompt.groupMembers)) return prompt
        const range = prompt.range ? map(prompt.range) : undefined
        const members = prompt.groupMembers?.map((member) => ({ ...member, ...map(member) })).filter((m) => m.to > m.from)
        const moved =
          (prompt.range && range && !same(prompt.range, range)) ||
          (prompt.groupMembers && members && (members.length !== prompt.groupMembers.length || members.some((m, i) => !same(m, prompt.groupMembers![i]))))
        return moved ? { ...prompt, range, groupMembers: members } : prompt
      })
      setSuggestionRangeState((range) => {
        if (!range) return range
        const next = map(range)
        return same(next, range) ? range : next
      })
    }
    editor.on('transaction', onTransaction)
    return () => {
      editor.off('transaction', onTransaction)
    }
  }, [editor])

  // A chip (group / inconsistency prompt) owns the range while it is open —
  // a scanner rescan must not steal the range out from under its Accept All.
  useEffect(() => {
    if (formatPrompt) return
    if (!scannerActive) {
      setSuggestionRange(null)
      return
    }
    setSuggestionRange({ from: scannerActive.from, to: scannerActive.to })
  }, [scannerActive, formatPrompt])

  useEffect(() => {
    if (!id) return
    const docId = id
    // Opening (or switching to) a document: nothing may be saved until the
    // server copy below has been applied, and a response for a document we
    // already navigated away from must never be applied to the new one.
    documentLoadedRef.current = false
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current)
    setLoadError(null)
    let cancelled = false
    async function loadDocument(): Promise<void> {
      try {
        // Wake the grammar service while the document loads so the first check isn't a cold start.
        void api.warmServices()
        // Paint from the IndexedDB cache first so the editor is instant on reload.
        const cached = await getCachedDocumentRead(docId)
        if (cancelled) return
        // A cached document split into tabs holds the whole body, not one tab: never paint it.
        const cachedTabbed = Boolean(cached?.tabs?.length) || Boolean(cached?.content?.includes('data-tab-break'))
        if (cached && latestContentRef.current === '' && !cachedTabbed) {
          applyLoadedDocument(cached)
        }

        const doc = await api.documents.get(docId, shareToken)
        if (cancelled) return
        // A document split into tabs opens one tab: the one in the URL, else the first.
        const tabs = doc.tabs ?? []
        let shown: DocumentRecord = doc
        let tabId: string | null = null
        if (tabs.length > 0) {
          const wanted = new URLSearchParams(window.location.search).get('tab')
          tabId = tabs.some((tab) => tab.tab_id === wanted) ? (wanted as string) : tabs[0].tab_id
          const tab = await api.documents.tabs.get(docId, tabId, shareToken)
          if (cancelled) return
          shown = { ...doc, content: tab.content, content_json: tab.content_json }
        }
        contentTabRef.current = tabId
        setDocTabs(tabs)
        setActiveTabId(tabId)
        setTabInUrl(tabId)
        applyLoadedDocument(shown)
        loadedHadTextRef.current = hasBodyText(shown.content)
        userInputSinceLoadRef.current = false
        userActedSinceLoadRef.current = false
        documentLoadedRef.current = true
        setLoadedDocId(docId)
        // Opening a document puts it first in "Recent" and restarts its 7 days.
        void api.documents.markOpened(docId)
        // Edits that never reached the server are offered back, never applied silently.
        const draftKey = tabDraftKey(docId, tabId)
        const draft = readLocalDraft(draftKey)
        if (draft && draft.content !== (shown.content ?? '') && new Date(draft.savedAt).getTime() > new Date(doc.updated_at).getTime()) {
          setRecoveredDraft(draft)
        } else if (draft) {
          clearLocalDraft(draftKey)
        }
        // Share-link visitors who are not the owner get a read-only session —
        // unless the link grants edit permission and is not expired.
        const linkExpired = Boolean(
          doc.share_expires_at && new Date(doc.share_expires_at).getTime() <= Date.now(),
        )
        if (shareToken && doc.user_id !== user?.id && (doc.share_permission !== 'edit' || linkExpired)) {
          setViewOnly(true)
        }
        // A non-owner the server will not let save (a professor reviewing a class submission)
        // gets a read-only session too, instead of an editor whose saves would be refused.
        if (doc.can_edit === false && doc.user_id !== user?.id) {
          setViewOnly(true)
        }
        void cacheDocumentRead(doc)
      } catch (error) {
        console.error(error)
        // The document never loaded, so saving is disabled; say so instead of
        // letting edits to an empty editor look saved.
        if (!cancelled) {
          setSaveStatus('error')
          setLoadedDocId(docId)
          const status = (error as { status?: number } | null)?.status
          if (status === 403 || status === 404) {
            // Someone else's document (not shared with this user) or one that no longer exists:
            // say so, and keep the empty editor locked instead of offering it for typing.
            setViewOnly(true)
            setLoadError(status === 403
              ? 'It belongs to someone else and has not been shared with you. Ask its owner to share it.'
              : 'It does not exist or was permanently deleted.')
          }
        }
      }
    }
    loadDocument()
    return () => {
      cancelled = true
    }
  }, [id, reloadKey])

  /* ── Supabase Realtime: live doc sync + collaborator presence ───────── */
  useEffect(() => {
    if (!id || !user?.id) return
    const docId = id
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Anonymous').trim()
    const color = avatarColor(user.id)

    const channel = supabase.channel(`document:${docId}`, {
      config: {
        broadcast: { self: false },
        presence: { key: user.id },
      },
    })
    docChannelRef.current = channel

    // Live content sync: a peer announces each save and this page fetches the saved document (see
    // lib/docSync), applying it without triggering a local autosave or echoing a notice back.
    let lastApplied: string | null = null
    channel.on('broadcast', { event: 'doc_sync' }, ({ payload }: { payload: unknown }) => {
      if (readOnly || !isDocSyncNotice(payload)) return
      // A collaborator saved: an open History panel refreshes too, without a page reload.
      announceDocumentSaved(docId)
      // Someone split, merged, added, moved or removed tabs: load the document again.
      if (payload.tabs_changed) {
        void reloadDocument(true)
        return
      }
      if (!isNewer(payload.updated_at, lastApplied)) return
      void fetchAnnouncedDocument(payload, () => api.documents.get(docId, shareToken))
        .then(async (doc) => {
          // A slower fetch for an earlier notice must not replace a newer state already applied.
          if (!doc || !isNewer(doc.updated_at, lastApplied)) return
          lastApplied = doc.updated_at
          // A document split into tabs: only a save of the tab open here changes this editor.
          const openTab = contentTabRef.current
          if (openTab) {
            if (collabModeRef.current !== 'collab' && payload.tab_id === openTab) {
              const tab = await api.documents.tabs.get(docId, openTab, shareToken)
              if (contentTabRef.current === openTab && latestContentRef.current !== tab.content) {
                latestContentRef.current = tab.content
                latestJsonRef.current = tab.content_json ?? null
                setContentJson(tab.content_json ?? null)
                setContent(tab.content)
              }
            }
          } else if (doc.content?.includes('data-tab-break')) {
            // It was split into tabs elsewhere: open it as a tabbed document.
            void reloadDocument(true)
            return
          }
          // In a live session the body already arrives through the shared document; replacing it
          // with a save (which may be seconds old) would undo others' newest typing. Only the
          // title and header/footer, which are not part of the shared body, are taken from here.
          if (!openTab && collabModeRef.current !== 'collab' && latestContentRef.current !== doc.content) {
            latestContentRef.current = doc.content
            latestJsonRef.current = doc.content_json ?? null
            setContentJson(doc.content_json ?? null)
            setContent(doc.content)
          }
          if (doc.title) {
            latestTitleRef.current = doc.title
            setTitle(doc.title)
          }
          latestHeaderRef.current = doc.header_content ?? ''
          latestFooterRef.current = doc.footer_content ?? ''
          setHeaderContent(doc.header_content ?? '')
          setFooterContent(doc.footer_content ?? '')
        })
        .catch((error: unknown) => console.warn('Live sync: could not fetch the saved document', error))
    })

    const refreshPresence = (): void => {
      const seen: RemotePresence[] = []
      for (const list of Object.values(channel.presenceState())) {
        const first = list[0] as unknown as RemotePresence | undefined
        if (first?.user_id) seen.push(first)
      }
      setRemotePresence(new Map(seen.map((entry) => [entry.user_id, entry])))
    }

    channel
      .on('presence', { event: 'sync' }, refreshPresence)
      .on('presence', { event: 'join' }, refreshPresence)
      .on('presence', { event: 'leave' }, refreshPresence)
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            user_id: user.id,
            display_name: displayName,
            color,
            updated_at: Date.now(),
          })
        }
      })

    return () => {
      docChannelRef.current = null
      supabase.removeChannel(channel)
      setRemotePresence(new Map())
    }
  }, [id, user?.id, readOnly, user?.displayName, user?.email, shareToken])

  /** Apply a loaded document record to all editor state. */
  function applyLoadedDocument(doc: DocumentRecord): void {
    const nextTitle = doc.title || 'Untitled Document'
    const nextContent = doc.content || ''
    const nextHeader = doc.header_content || ''
    const nextFooter = doc.footer_content || ''
    setTitle(nextTitle)
    setContentJson(doc.content_json ?? null)
    setContent(nextContent)
    latestHeaderRef.current = nextHeader
    latestFooterRef.current = nextFooter
    setHeaderContent(nextHeader)
    setFooterContent(nextFooter)
    setShowHeader(doc.show_header ?? false)
    setShowFooter(doc.show_footer ?? false)
    setHeaderNumberFormat(doc.header_number_format ?? 'none')
    setFooterNumberFormat(doc.footer_number_format ?? 'none')
    latestHeaderSettingsRef.current = {
      showHeader: doc.show_header ?? false,
      showFooter: doc.show_footer ?? false,
      headerNumberFormat: doc.header_number_format ?? 'none',
      footerNumberFormat: doc.footer_number_format ?? 'none',
    }
    const nextPageSize = doc.page_size ?? 'short'
    const nextMargins = doc.margins ?? { top: 1, bottom: 1, left: 1, right: 1 }
    const nextOrientation = doc.orientation ?? 'portrait'
    setPageSize(nextPageSize)
    setMargins(nextMargins)
    setOrientation(nextOrientation)
    latestPageSetupRef.current = {
      pageSize: nextPageSize,
      margins: nextMargins,
      orientation: nextOrientation,
    }
    latestTitleRef.current = nextTitle
    latestContentRef.current = nextContent
    latestJsonRef.current = doc.content_json ?? null
    setSaveStatus('saved')
    resetCompositionBaseline(updateWordCount(nextContent))
    setIsIsolated(doc.is_isolated ?? false)
    setFormattingPreset(doc.formatting_preset ?? null)
    setGenre(doc.genre ?? 'general')
    setGenreSource(doc.genre_source ?? 'auto')
    setCaptionConfig(doc.caption_config ?? null)
    setDocOwnerId(doc.user_id ?? null)
    setPageLayout(doc.page_layout ?? null)
    // An imported document keeps the placement chosen for its own header/footer lines.
    setHeaderPlacement(doc.page_layout?.placement?.header ?? 'split')
    setFooterPlacement(doc.page_layout?.placement?.footer ?? 'split')
    setMissingDocFonts(fontNoticeDismissed(doc.id) ? [] : missingFonts(fontFamiliesIn(nextContent)))
    if (doc.citation_data) {
      setCitationStyle(doc.citation_data.style)
      setReferences(doc.citation_data.references)
      savedCitationsRef.current = JSON.stringify(doc.citation_data)
    } else {
      // No server copy yet: the first edit (or a browser-held copy) will be saved as one. Until the
      // author picks a style, the document's preset decides it (a UCLM manuscript cites in APA).
      const presetStyle = citationStyleForPreset(doc.formatting_preset) ?? 'ieee'
      if (!browserCitationStyle(doc.id)) setCitationStyle(presetStyle)
      savedCitationsRef.current = JSON.stringify({ style: presetStyle, references: [] })
    }
  }

  useEffect(() => {
    latestTitleRef.current = title
  }, [title])

  useEffect(() => {
    latestContentRef.current = content
  }, [content])

  useEffect(() => {
    latestFormatHistoryRef.current = formatHistory
  }, [formatHistory])

  /** Update the word count and return the plain-text length in characters. */
  function updateWordCount(html: string): number {
    const text = getPlainText(html)
    setWordCount(text ? text.split(' ').filter((w) => w.length > 0).length : 0)
    return text.length
  }

  function getPlainText(html: string): string {
    return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  }

  /**
   * Build a compact, bounded document context for the AI assistant so large
   * documents never flood the provider context window. Includes the opening
   * excerpt, a heading outline, and a note telling the user they can fetch a
   * specific page via `/mcp getDocumentContent`.
   */
  function buildAiDocumentContext(html: string): string {
    const plainText = getPlainText(html)
    const words = plainText.match(/\b[\w']+\b/g) ?? []
    // Every section the document has (real headings plus bold structural lines
    // such as APPROVAL SHEET or DEDICATION), so the assistant knows what exists
    // even when the text excerpt below is cut short.
    // Bold paragraphs that work as section titles ("Statement of the Problem") are listed
    // too, so the assistant can find and format them by name in long documents.
    const toc = extractTOCFromHTML(html).map((entry) => entry.text)
    const seen = new Set(toc.map((text) => text.toLowerCase()))
    const outline = [...toc, ...headingLikeLines(html).filter((text) => !seen.has(text.toLowerCase()) && Boolean(seen.add(text.toLowerCase())))]

    const excerpt = plainText.slice(0, 2500)
    const outlineBlock =
      outline.length > 0
        ? `\n\nDocument outline:\n- ${outline.slice(0, 120).join('\n- ')}`
        : ''
    const truncatedNote =
      plainText.length > 2500
        ? '\n\n[Content truncated. Ask the user to run: /mcp getDocumentContent documentId=YOUR_ID page=1]'
        : ''
    return `${excerpt}${outlineBlock}\n\nWord count: ${words.length}${truncatedNote}`
  }

  function formatSuggestionLabel(format: string): string {
    const labels: Record<string, string> = {
      bold: 'Bold',
      italic: 'Italic',
      underline: 'Underline',
      heading1: 'Chapter heading',
      heading2: 'Section heading',
      heading3: 'Subsection heading',
      h1: 'Chapter heading',
      h2: 'Section heading',
      h3: 'Subsection heading',
      blockquote: 'Blockquote',
      unordered_list: 'Bullet List',
      ordered_list: 'Numbered List',
      orderedList: 'Numbered List',
      bulletList: 'Bullet List',
      title: 'Title',
      paragraph: 'Paragraph',
    }

    return labels[format] ?? format
  }

  function isFormatAlreadyActive(format: string): boolean {
    if (!editor) return false
    switch (format) {
      case 'bold': return editor.isActive('bold')
      case 'italic': return editor.isActive('italic')
      case 'underline': return editor.isActive('underline')
      case 'strikethrough': return editor.isActive('strike')
      case 'heading1': case 'h1': return editor.isActive('heading', { level: 1 })
      case 'heading2': case 'h2': return editor.isActive('heading', { level: 2 })
      case 'heading3': case 'h3': return editor.isActive('heading', { level: 3 })
      case 'title': return editor.isActive('heading', { level: 1 }) && editor.getAttributes('heading').docRole === 'title'
      case 'unordered_list': case 'ul': return editor.isActive('bulletList')
      case 'ordered_list': case 'ol': return editor.isActive('orderedList')
      case 'blockquote': return editor.isActive('blockquote')
      default: return false
    }
  }

  /** Read `{"fontSize":"14pt"}` style attributes as a whole number in points. */
  function extractFontSizePt(raw: unknown): number | null {
    if (typeof raw !== 'string') return null
    const ptMatch = raw.match(/([\d.]+)pt/)
    if (ptMatch) return Math.round(parseFloat(ptMatch[1]))
    const pxMatch = raw.match(/([\d.]+)px/)
    if (pxMatch) return Math.round((parseFloat(pxMatch[1]) * 72) / 96)
    return null
  }

  /** Resolve alignment from either the extension's textAlign attr or the inline
   *  style attr that CustomParagraph preserves through save/load. */
  function resolveTextAlign(editorValue: Editor): string | undefined {
    const candidates: unknown[] = [
      editorValue.getAttributes('paragraph').textAlign,
      editorValue.getAttributes('heading').textAlign,
      editorValue.getAttributes('paragraph').style,
      editorValue.getAttributes('heading').style,
    ]
    for (const raw of candidates) {
      if (typeof raw !== 'string' || raw.length === 0) continue
      const direct = raw.trim()
      if (['left', 'center', 'right', 'justify'].includes(direct)) return direct
      const styleMatch = raw.match(/text-align:\s*([a-z]+)/i)
      if (styleMatch) return styleMatch[1].toLowerCase()
    }
    return undefined
  }

  /** Snapshot the text + mark state at the format-apply site for behavior learning. */
  function captureFormatPayload(formatType: string): BehaviorEventPayload | undefined {
    if (!editor || editor.isDestroyed) return undefined
    const { from, to } = editor.state.selection
    let text: string
    if (from !== to) {
      text = editor.state.doc.textBetween(from, to).trim()
    } else {
      const $pos = editor.state.doc.resolve(from)
      text = $pos.parent.textContent.trim()
    }
    if (text.length < 3) return undefined
    return {
      text,
      format: formatType,
      bold: editor.isActive('bold'),
      italic: editor.isActive('italic'),
      underline: editor.isActive('underline'),
      fontSize: extractFontSizePt(editor.getAttributes('textStyle').fontSize),
      textAlign: resolveTextAlign(editor),
    }
  }

  /** Behavior payload for a format that came from accepting a suggestion (not learned from). */
  function suggestionPayload(formatType: string): BehaviorEventPayload | undefined {
    const captured = captureFormatPayload(formatType)
    return captured ? { ...captured, fromSuggestion: true } : undefined
  }

  /** Human label for a learned format (e.g. "Bold + 14pt + Center"). */
  function buildLearnedLabel(result: TierCheckResponse): string {
    const parts: string[] = []
    if (result.bold) parts.push('Bold')
    if (result.italic) parts.push('Italic')
    if (result.underline) parts.push('Underline')
    if (typeof result.fontSize === 'number' && result.fontSize > 0) {
      parts.push(`${result.fontSize}pt`)
    }
    if (result.textAlign && result.textAlign !== 'left') {
      parts.push(result.textAlign.charAt(0).toUpperCase() + result.textAlign.slice(1))
    }
    if (parts.length === 0) {
      return formatSuggestionLabel(result.format ?? 'paragraph')
    }
    return parts.join(' + ')
  }

  /** Build a suggestion card for a learned cross-document format match. */
  function buildLearnedSuggestion(result: TierCheckResponse): Suggestion {
    const label = buildLearnedLabel(result)
    const confidencePercent = confidenceToPercent(result.confidence ?? 0)
    return {
      format: result.format ?? 'paragraph',
      confidence: confidencePercent,
      reason: `You formatted matching text as ${label} in another document`,
      label,
      bold: result.bold,
      italic: result.italic,
      underline: result.underline,
      fontSize: result.fontSize ?? undefined,
      textAlign: result.textAlign,
      suggestionSource: 'learned',
    }
  }

  /**
   * Reproduce a learned suggestion's full format (marks, size, block style, block
   * type, alignment) on the selection or an explicit range, plus any extra ranges
   * (the other blocks of a merged card). Everything goes into ONE transaction, so
   * one undo reverts the whole card.
   */
  function applyLearnedFormat(
    s: Pick<Suggestion, 'format' | 'bold' | 'italic' | 'underline' | 'fontSize' | 'textAlign' | 'blockStyle'>,
    range?: { from: number; to: number },
    extraRanges: Array<{ from: number; to: number }> = []
  ): { from: number; to: number } | null {
    if (!editor || editor.isDestroyed || !editor.isEditable) return null

    // A caret (no selection) expands to the whole block so the fix applies without
    // highlighting text first, matching the chatbot's block-level apply. An explicit
    // range (scanner card or group member) is used verbatim.
    const { from: selFrom, to: selTo } = editor.state.selection
    let from = range?.from ?? selFrom
    let to = range?.to ?? selTo
    if (!range && from === to) {
      const $pos = editor.state.doc.resolve(from)
      from = $pos.before()
      to = $pos.after()
    }

    const size = editor.state.doc.content.size
    const ranges = [{ from, to }, ...extraRanges].filter((r) => r.from >= 0 && r.to <= size && r.from < r.to)
    const spec: LearnedFormatSpec = {
      format: s.format,
      bold: s.bold,
      italic: s.italic,
      underline: s.underline,
      fontSize: s.fontSize,
      textAlign: s.textAlign,
      blockStyle: s.blockStyle,
    }
    const quote = s.format === 'blockquote'
    const tr = editor.state.tr
    for (const r of ranges) addLearnedFormatSteps(tr, quote ? { ...spec, format: 'paragraph' } : spec, r)
    if (tr.docChanged) editor.view.dispatch(tr)
    // A quote wraps its blocks, which shifts positions, so it goes last and bottom-up.
    if (quote) {
      for (const r of [...ranges].sort((a, b) => b.from - a.from)) {
        editor.chain().setTextSelection(r).setBlockquote().run()
      }
    }
    return { from, to }
  }

  function applyPromptFormat(format: string): void {
    if (!editor || !editor.isEditable) return
    if (isFormatAlreadyActive(format)) return

    // A heading the model predicted takes the active preset's look (the preset governs style).
    const presetRole = findAcademicPreset(formattingPreset) ? structuralRole(format) : null
    if (presetRole) {
      applyStyleCommand(editor, presetRole, undefined, undefined, formattingPreset)
      return
    }
    switch (format) {
      case 'bold':          editor.chain().focus().setBold().run(); break
      case 'italic':        editor.chain().focus().setItalic().run(); break
      case 'underline':     editor.chain().focus().setUnderline().run(); break
      case 'strikethrough': editor.chain().focus().setStrike().run(); break
      case 'heading1': case 'h1': editor.chain().focus().setHeading({ level: 1 }).run(); break
      case 'heading2': case 'h2': editor.chain().focus().setHeading({ level: 2 }).run(); break
      case 'heading3': case 'h3': editor.chain().focus().setHeading({ level: 3 }).run(); break
      case 'title': applyStyleCommand(editor, 'title', undefined, undefined, formattingPreset); break
      case 'unordered_list': case 'ul': if (!editor.isActive('bulletList')) editor.chain().focus().toggleBulletList().run(); break
      case 'ordered_list': case 'ol': case 'orderedList': if (!editor.isActive('orderedList')) editor.chain().focus().toggleOrderedList().run(); break
      case 'bulletList': if (!editor.isActive('bulletList')) editor.chain().focus().toggleBulletList().run(); break
      case 'blockquote':    editor.chain().focus().setBlockquote().run(); break
      default: break
    }
  }

  /**
   * Length of the markdown marker ("## ", "> ", "- ", "1. ") the author typed at
   * the start of the block that begins at `from`, when it belongs to `format`.
   */
  function markdownMarkerLength(format: string, from: number): number {
    if (!editor || editor.isDestroyed) return 0
    const $pos = editor.state.doc.resolve(Math.min(from + 1, editor.state.doc.content.size))
    const patterns: Record<string, RegExp> = {
      heading1: /^#\s+/, heading2: /^##\s+/, heading3: /^###\s+/,
      blockquote: /^>\s+/, bulletList: /^[-*]\s+/, orderedList: /^\d+[.)]\s+/,
    }
    const match = patterns[format]?.exec($pos.parent.textContent)
    return match ? match[0].length : 0
  }

  /** Apply one prompt format directly over an explicit document range. */
  function applyFormatToRange(format: string, from: number, to: number): void {
    if (!editor || !editor.isEditable) return
    if (format === REMOVE_BLANK_LINES) {
      // Only ever deletes empty lines: if the document changed since the scan and the range now
      // holds any text or other content, nothing is removed.
      const { doc } = editor.state
      if (from < 0 || to > doc.content.size || from >= to) return
      let onlyBlank = true
      doc.nodesBetween(from, to, (node, pos) => {
        if (pos < from || pos + node.nodeSize > to) {
          onlyBlank = false
          return false
        }
        if (!isBlankParagraph(node)) onlyBlank = false
        return false
      })
      if (onlyBlank) editor.chain().deleteRange({ from, to }).run()
      return
    }
    if (format === UNWRAP_FIGURE || format === CENTER_FIGURE) {
      // Recomputed from the block now at `from`: nothing happens if it is no longer that figure.
      const tr = format === UNWRAP_FIGURE ? unwrapFigure(editor.state, from) : centerFigure(editor.state, from)
      if (tr) editor.view.dispatch(tr)
      return
    }
    if (format === FIX_CAPTION_NUMBER) {
      editor.commands.fixCaptionNumber(from)
      return
    }
    if (format === 'title') {
      applyStyleCommand(editor, 'title', from, to, formattingPreset)
      return
    }
    // A predicted heading takes the active preset's look, not a bare heading.
    const rangeRole = findAcademicPreset(formattingPreset) ? structuralRole(format) : null
    if (rangeRole && !markdownMarkerLength(format, from)) {
      applyStyleCommand(editor, rangeRole, from, to, formattingPreset)
      return
    }
    // A markdown marker the author typed is replaced by the real format.
    const marker = markdownMarkerLength(format, from)
    if (marker > 0) {
      editor.chain().deleteRange({ from: from + 1, to: from + 1 + marker }).run()
      to -= marker
    }
    if (format === 'orderedList' || format === 'ordered_list' || format === 'ol') {
      editor.chain().focus().setTextSelection(from + 1).toggleOrderedList().run()
      return
    }
    if (format === 'bulletList' || format === 'unordered_list' || format === 'ul') {
      editor.chain().focus().setTextSelection(from + 1).toggleBulletList().run()
      return
    }
    // Inside the block's text, not on its edges: from the edges a heading conversion dropped the
    // block's own attributes (alignment) and chained block commands could silently do nothing.
    const chain = editor.chain().focus().setTextSelection(textRangeInside(editor.state.doc, from, to))
    switch (format) {
      case 'bold':          chain.setBold().run(); break
      case 'italic':        chain.setItalic().run(); break
      case 'underline':     chain.setUnderline().run(); break
      case 'strikethrough': chain.setStrike().run(); break
      case 'heading1': case 'h1': chain.setHeading({ level: 1 }).run(); break
      case 'heading2': case 'h2': chain.setHeading({ level: 2 }).run(); break
      case 'heading3': case 'h3': chain.setHeading({ level: 3 }).run(); break
      case 'blockquote':    chain.setBlockquote().run(); break
      default: break
    }
  }

  /** Alternatives offered by the chip's "change to" cycling. */
  const SUGGESTION_ALTERNATIVES: Record<string, string[]> = {
    heading1: ['heading1', 'heading2', 'heading3', 'bold', 'paragraph'],
    heading2: ['heading2', 'heading1', 'heading3', 'paragraph'],
    heading3: ['heading3', 'heading2', 'heading1', 'paragraph'],
    bold: ['bold', 'italic', 'underline', 'paragraph'],
    italic: ['italic', 'bold', 'underline', 'paragraph'],
    underline: ['underline', 'bold', 'italic', 'paragraph'],
    blockquote: ['blockquote', 'paragraph'],
    unordered_list: ['unordered_list', 'ordered_list', 'paragraph'],
    ordered_list: ['ordered_list', 'unordered_list', 'paragraph'],
  }

  /** Cycle the chip's current format to the next/previous alternative. */
  function cycleSuggestionFormat(direction: 1 | -1): void {
    if (!formatPrompt) return
    // Learned formats reproduce a stored combination — don't let arrow-cycling
    // replace the primary format and drop the captured attributes.
    if (formatPrompt.suggestionSource === 'learned') return
    const list = SUGGESTION_ALTERNATIVES[formatPrompt.format] ?? [formatPrompt.format]
    const idx = list.indexOf(formatPrompt.format)
    if (idx < 0) return
    const next = list[(idx + direction + list.length) % list.length]
    setFormatPrompt({ format: next, confidence: formatPrompt.confidence })
  }

  // Drive the pulsing suggestion outline. It is emitted as a ProseMirror node
  // decoration so the wrapper sits in the document DOM around the target
  // block, which keeps it in sync with the content on every transaction and
  // out of the z-index competition with the floating suggestion chip.
  useEffect(() => {
    if (!editor || editor.isDestroyed || !editor.commands.setSuggestionHighlight) return
    const active =
      showFormatOverlays && !readOnly && (scannerActive || pendingLearnedFormat)
        ? suggestionRange
        : null
    editor.commands.setSuggestionHighlight(active ? { ...active } : null)
  }, [editor, suggestionRange, scannerActive, pendingLearnedFormat, readOnly, showFormatOverlays])

  // While the suggestion popup is open, draw the suggested look on the page as a
  // preview (decorations only, so the document and its undo history stay untouched).
  const previewStyle = formatPrompt ? suggestionPreviewStyle(formatPrompt) : null
  useEffect(() => {
    if (!editor || editor.isDestroyed || !editor.commands.setSuggestionPreview) return
    const show = showFormatOverlays && !readOnly && formatPrompt && suggestionRange && previewStyle && previewMode === 'after'
    editor.commands.setSuggestionPreview(
      show && suggestionRange && previewStyle ? { ...suggestionRange, ...previewStyle } : null
    )
  }, [editor, formatPrompt, suggestionRange, previewMode, previewStyle?.inlineStyle, previewStyle?.blockStyle, showFormatOverlays, readOnly])

  // Each newly opened popup starts on "After".
  useEffect(() => {
    setPreviewMode('after')
  }, [formatPrompt?.format, formatPrompt?.label])

  // Turning the overlay master switch off clears any live suggestion state so
  // no chip, outline, or pending highlight lingers.
  useEffect(() => {
    if (showFormatOverlays) return
    setFormatPrompt(null)
    setSuggestionRange(null)
    setPendingLearnedFormat(null)
  }, [showFormatOverlays])

  // Keyboard: Ctrl/Cmd+Enter accepts, Esc rejects, Alt+ArrowUp/Down cycles "change to".
  useEffect(() => {
    function onSuggestionKey(event: KeyboardEvent): void {
      if (!formatPrompt || !suggestionRange) return
      const el = document.activeElement as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return
      if (event.key === 'Escape') {
        event.preventDefault()
        handlePromptReject()
        return
      }
      // Plain Enter must keep making new lines; accepting needs Ctrl/Cmd.
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault()
        handlePromptAccept(formatPrompt)
        return
      }
      if (event.altKey && event.key === 'ArrowDown') {
        event.preventDefault()
        cycleSuggestionFormat(1)
        return
      }
      if (event.altKey && event.key === 'ArrowUp') {
        event.preventDefault()
        cycleSuggestionFormat(-1)
      }
    }
    window.addEventListener('keydown', onSuggestionKey)
    return () => window.removeEventListener('keydown', onSuggestionKey)
  }, [formatPrompt, suggestionRange])

  function scheduleAutoFormatPrediction(nextContent: string): void {
    // Content changes caused by a grammar/spelling replacement are skipped so
    // the corrected paragraph never triggers an automatic format apply.
    if (suppressAutoFormatRef.current) {
      suppressAutoFormatRef.current = false
      if (autoFormatTimer.current) {
        clearTimeout(autoFormatTimer.current)
        autoFormatTimer.current = null
      }
      return
    }

    if (autoFormatTimer.current) {
      clearTimeout(autoFormatTimer.current)
    }

    autoFormatTimer.current = setTimeout(() => {
      void runAutoFormatPrediction(nextContent)
    }, AUTO_FORMAT_DELAY)
  }

  async function runAutoFormatPrediction(nextContent: string): Promise<void> {
    if (!editor || !editor.isEditable) return
    const plainText = getPlainText(nextContent).slice(0, 50000)

    // Extract the active paragraph / line / selection text for context-aware prediction
    let activeText = ''
    if (editor && !editor.isDestroyed) {
      const { from, to } = editor.state.selection
      if (from !== to) {
        activeText = editor.state.doc.textBetween(from, to).trim()
      } else {
        const $pos = editor.state.doc.resolve(from)
        activeText = $pos.parent.textContent.trim()
      }
    }
    if (!activeText) {
      const lines = plainText
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.length > 0)
      activeText = lines[lines.length - 1] ?? ''
    }

    if (activeText.length < 3) {
      // DO NOT clear whole-document scanner suggestions when the caret moves over regular text!
      // Scanner suggestions belong to the document, not just the active caret!
      setPendingLearnedFormat(null)
      return
    }

    try {
      const response = await api.formatting.tierCheck(activeText, id ?? '')
      // A genre base-preset fallback is only a suggestion: it goes through the ML suggestion
      // path, never the auto-apply path used for the document's own preset and bindings.
      const result = response.tier === 'genre_preset' ? { ...response, tier: 'ml' as const } : response

      // A guessed heading style waits until the document uses heading styles: until then the writer
      // formats lines by hand, and their own habits (the learned tier) are what gets suggested.
      if (
        result.tier === 'ml' &&
        isHeadingStyleFormat(result.format) &&
        editor && !editor.isDestroyed &&
        !documentUsesHeadingStyles(editor.state.doc)
      ) {
        setSuggestions([])
        setShowSuggestions(false)
        setPendingLearnedFormat(null)
        return
      }

      if (result.format && isFormatAlreadyActive(result.format)) {
        setSuggestions([])
        setShowSuggestions(false)
        return
      }

      // Never propose what the block already is (a numbered line inside a numbered
      // list, a heading that is already that heading) or a title far from the top.
      if (result.format && editor && !editor.isDestroyed) {
        const caret = editor.state.selection.from
        const satisfied = isFormatSatisfied(describeBlock(editor.state.doc, caret), result.format)
        const strayTitle = result.format === 'title' && !isTitleCandidate(editor.state.doc, caret)
        if (satisfied || strayTitle) {
          setSuggestions([])
          setShowSuggestions(false)
          setPendingLearnedFormat(null)
          return
        }
        // The document's own habits come first: what the user usually does elsewhere
        // never overrides a style this document has clearly settled on.
        if (result.tier === 'learned' || result.tier === 'ml') {
          const profile = buildStyleProfile(editor.state.doc)
          const proposed = {
            ...(result.bold !== undefined ? { bold: result.bold } : {}),
            ...(result.italic !== undefined ? { italic: result.italic } : {}),
            ...(typeof result.fontSize === 'number' ? { fontSize: result.fontSize } : {}),
            ...(result.textAlign ? { textAlign: result.textAlign } : {}),
          }
          if (documentStyleOverrides(profile, editor.state.doc, caret, proposed)) {
            setSuggestions([])
            setShowSuggestions(false)
            setPendingLearnedFormat(null)
            return
          }
        }
      }

      // With formatting suggestions turned off, learned and ML tiers stay silent.
      if (!formattingSuggestionsRef.current && (result.tier === 'learned' || result.tier === 'ml')) {
        setSuggestions([])
        setShowSuggestions(false)
        setPendingLearnedFormat(null)
        return
      }

      // A suggestion the user already rejected for this exact text stays quiet.
      if (result.format && (result.tier === 'learned' || result.tier === 'ml')) {
        const quietUntil = suppressedAutoFormatsRef.current[suppressionKey(result.format, activeText)]
        if (quietUntil && quietUntil > Date.now()) {
          setSuggestions([])
          setShowSuggestions(false)
          setPendingLearnedFormat(null)
          return
        }
      }

      // Tier 1/2 — preset rule or custom binding: apply immediately.
      if (result.tier === 'binding' || result.tier === 'preset') {
        if (result.format) {
          applyPromptFormat(result.format)
          handleFormat(result.format, suggestionPayload(result.format))
        }
        setSuggestions([])
        setShowSuggestions(false)
        return
      }

      // Learned tier — a text→format match from the user's own behavior in
      // another document. Surfaces as an inline chip + highlight (never auto-applies).
      if (result.tier === 'learned') {
        if (!result.format || result.confidence === undefined) {
          setSuggestions([])
          setShowSuggestions(false)
          return
        }

        const headingFamily = ['heading1', 'heading2', 'heading3', 'h1', 'h2', 'h3', 'blockquote'].includes(result.format)
        const inList = editor?.isActive('bulletList') || editor?.isActive('orderedList') || editor?.isActive('listItem')
        if (headingFamily && inList) {
          setSuggestions([])
          setShowSuggestions(false)
          return
        }
        if (result.confidence < AUTO_FORMAT_CONFIDENCE_THRESHOLD) {
          setSuggestions([])
          setShowSuggestions(false)
          return
        }

        if (result.format !== 'paragraph' && result.format !== 'body_text') {
          // Highlight the matched block and pop the inline chip at the caret.
          const { from: selFrom, to: selTo } = editor.state.selection
          let rangeFrom: number
          let rangeTo: number
          if (selFrom !== selTo) {
            rangeFrom = selFrom
            rangeTo = selTo
          } else {
            const $pos = editor.state.doc.resolve(selFrom)
            rangeFrom = $pos.before()
            rangeTo = $pos.after()
          }
          setSuggestionRange({ from: rangeFrom, to: rangeTo })
          // Highlight the matched block first; the chip pops only on click.
          setPendingLearnedFormat({
            format: result.format,
            confidence: confidenceToPercent(result.confidence),
            label: buildLearnedLabel(result),
            bold: result.bold,
            italic: result.italic,
            underline: result.underline,
            fontSize: result.fontSize ?? undefined,
            textAlign: result.textAlign,
            suggestionSource: 'learned',
          })
          setSuggestions([buildLearnedSuggestion(result)])
          setShowSuggestions(true)
          return
        }
        setSuggestions([])
        setShowSuggestions(false)
        return
      }

      // Tier 3 — ML prediction with confidence score.
      if (result.tier !== 'ml' || !result.format || result.confidence === undefined) {
        setSuggestions([])
        setShowSuggestions(false)
        return
      }

      const predictedFormat = result.format
      const confidence = result.confidence

      // Regular body text / paragraphs don't need a formatting suggestion prompt
      if (predictedFormat === 'paragraph' || predictedFormat === 'body_text') {
        setSuggestions([])
        setShowSuggestions(false)
        return
      }

      // Suppress heading suggestions on questionnaire / option lines and lists
      const isQuestionLine = /[?？]\s*$/.test(activeText) || /^[a-dA-D][.)]\s/.test(activeText)
      const isHeadingFamily = ['heading1', 'heading2', 'heading3', 'h1', 'h2', 'h3'].includes(predictedFormat)
      const inList = editor?.isActive('bulletList') || editor?.isActive('orderedList') || editor?.isActive('listItem')
      if (isHeadingFamily && (isQuestionLine || inList)) {
        setSuggestions([])
        setShowSuggestions(false)
        return
      }

      // A paragraph that already shows its own number, letter or bullet is a list the
      // author wrote by hand: offering to turn it into a list is wrong.
      const isListFormat = ['ordered_list', 'orderedList', 'ol', 'unordered_list', 'bulletList', 'ul'].includes(predictedFormat)
      const typedMarker = /^\s*(\d+[.)]|[a-z][.)]|[ivx]+[.)]|[-*•])\s*\S/i.test(activeText)
      if (isListFormat && (inList || typedMarker)) {
        setSuggestions([])
        setShowSuggestions(false)
        return
      }

      if (confidence < AUTO_FORMAT_CONFIDENCE_THRESHOLD) {
        setSuggestions([])
        setShowSuggestions(false)
        return
      }

      // Scan candidate lines across the document to populate the Suggestions drawer.
      // The inline highlight + accept/reject chip are driven by the auto-format
      // scanner (useAutoFormatScanner), which sweeps the whole document on an
      // interval, so the prediction below only feeds the side drawer — the two
      // engines can no longer overwrite each other's UI state.
      const lines = plainText.split('\n').map((l) => l.trim()).filter((l) => l.length >= 4 && l.length <= 120)
      const candidateLines = lines.slice(0, 8)

      const newSuggestions: Suggestion[] = []
      if (predictedFormat !== 'paragraph' && predictedFormat !== 'body_text') {
        const confidencePercent = confidenceToPercent(confidence)
        newSuggestions.push({
          format: predictedFormat,
          confidence: confidencePercent,
          reason: `Predicted ${formatSuggestionLabel(predictedFormat)} for current section based on academic layout patterns.`,
        })
      }

      // Check additional lines if present for the suggestions drawer
      for (const line of candidateLines) {
        if (line === plainText.trim()) continue
        if (/^(chapter|\d+\.|\d+\.\d+|[ivx]+\.)/i.test(line)) {
          const isH2 = /^\d+\.\d+\s+/i.test(line)
          const isH3 = /^\d+\.\d+\.\d+\s+/i.test(line)
          const fmt = isH3 ? 'heading3' : isH2 ? 'heading2' : 'heading1'
          if (!newSuggestions.some((s) => s.format === fmt)) {
            newSuggestions.push({
              format: fmt,
              confidence: 95,
              reason: `Detected "${line.slice(0, 30)}..." as an academic ${formatSuggestionLabel(fmt)}.`,
            })
          }
        }
      }

      if (newSuggestions.length > 0) {
        setSuggestions(newSuggestions)
        setShowSuggestions(true)
      } else {
        setSuggestions([])
        setShowSuggestions(false)
      }
    } catch (error) {
      console.error('Auto-format prediction failed', error)
    }
  }



  function scheduleSave(): void {
    if (readOnly || !documentLoadedRef.current) return
    pendingSaveRef.current = true
    saveRetryCountRef.current = 0
    setSaveStatus('unsaved')
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current)
    autosaveTimer.current = setTimeout(() => {
      void saveDocument()
    }, AUTOSAVE_DELAY)
  }

  async function saveDocument(): Promise<void> {
    // Never write before the server copy was applied (see documentLoadedRef).
    if (!id || !documentLoadedRef.current) return

    if (savingRef.current) {
      pendingSaveRef.current = true
      return
    }

    const nextTitle = latestTitleRef.current
    // The editor hands its content over a few times a second while typing; a save takes the
    // newest, straight from the editor when it has moved on since.
    const live = liveEditorRef.current
    if (live && !live.isDestroyed) {
      const liveHtml = live.getHTML()
      if (liveHtml !== latestContentRef.current) {
        latestContentRef.current = liveHtml
        latestJsonRef.current = live.getJSON()
      }
    }
    // Read the latest content from the cache kept fresh by every page edit
    const nextContent = latestContentRef.current
    const nextJson = latestJsonRef.current
    if (loadedHadTextRef.current && !userInputSinceLoadRef.current && !hasBodyText(nextContent)) {
      console.error('Not saving: the editor came out empty for a body that has text, with no typing since it loaded.')
      return
    }
    const nextFormatHistory = latestFormatHistoryRef.current

    savingRef.current = true
    pendingSaveRef.current = false
    setSaveStatus('saving')

    // The tab whose text the refs hold (null for a document without tabs).
    const savingTab = contentTabRef.current
    try {
      const documentFields = {
        title: nextTitle,
        header_content: latestHeaderRef.current,
        footer_content: latestFooterRef.current,
        show_header: latestHeaderSettingsRef.current.showHeader,
        show_footer: latestHeaderSettingsRef.current.showFooter,
        header_number_format: latestHeaderSettingsRef.current.headerNumberFormat,
        footer_number_format: latestHeaderSettingsRef.current.footerNumberFormat,
        page_size: latestPageSetupRef.current.pageSize,
        margins: latestPageSetupRef.current.margins,
        orientation: latestPageSetupRef.current.orientation,
        formatting_history: nextFormatHistory,
      }
      let savedAt: string | undefined
      if (savingTab) {
        // A document split into tabs saves the open tab's text, then the document-wide settings.
        const pages = livePageCount()
        // What the other tabs need to know about this one: its headings and captions with their
        // pages (contents and lists across tabs) and its caption counts (numbering continues).
        const laidOut = live && !live.isDestroyed ? live : null
        const outline = laidOut ? documentOutline(laidOut).map(({ kind, level, text, page }) => ({ kind, level, text, page })) : null
        const previousCounts = docTabsRef.current?.find((tab) => tab.tab_id === savingTab)?.caption_counts ?? {}
        const captionCounts = laidOut ? { ...previousCounts, ...captionCountsOf(laidOut) } : null
        const savedTab = await api.documents.tabs.save(
          id,
          savingTab,
          {
            content: nextContent,
            content_json: nextJson,
            ...(pages > 0 ? { page_count: pages } : {}),
            ...(outline ? { outline } : {}),
            ...(captionCounts ? { caption_counts: captionCounts } : {}),
          },
          shareToken,
        )
        setDocTabs((current) => current?.map((tab) => (tab.tab_id === savingTab ? { ...tab, ...savedTab } : tab)) ?? current)
        savedAt = savedTab.updated_at
        // The title, header/footer and page setup go only when one of them changed since they were
        // last saved: each request costs seconds on a long document, and typing changes none of them.
        const fieldsKey = JSON.stringify(documentFields)
        if (fieldsKey !== savedDocumentFieldsRef.current) {
          savedAt = (await api.documents.update(id, documentFields, shareToken)).updated_at
          savedDocumentFieldsRef.current = fieldsKey
        }
      } else {
        savedAt = (await api.documents.update(id, { ...documentFields, content: nextContent, content_json: nextJson }, shareToken)).updated_at
      }
      // Edits made while this request was in flight are newer than nextContent: never put the older copy
      // back (it used to overwrite them in the editor), and say Saved only once nothing waits to be saved.
      saveRetryCountRef.current = 0
      setSaveStatus(pendingSaveRef.current ? 'unsaved' : 'saved')
      announceDocumentSaved(id)
      // Keep in sync with Drive: after a save, at most once every 5 minutes.
      if (driveSyncRef.current && Date.now() - lastDriveSaveRef.current > 5 * 60 * 1000) void saveToDrive(true)
      setStorageFull(false)
      if (!pendingSaveRef.current) clearLocalDraft(tabDraftKey(id, savingTab))
      if (id) void evictCachedDocument(id)

      // Announce the save to collaborators on the live channel; they fetch the saved document.
      const channel = docChannelRef.current
      if (channel && savedAt) {
        const notice: DocSyncNotice = { updated_at: savedAt, sender_id: user?.id ?? '', timestamp: Date.now(), ...(savingTab ? { tab_id: savingTab } : {}) }
        void channel.send({ type: 'broadcast', event: 'doc_sync', payload: notice }).catch(() => {})
      }
    } catch (error) {
      console.error('Autosave failed', error)
      // Keep the unsaved edits in this browser so a closed tab or a long outage loses nothing.
      writeLocalDraft(tabDraftKey(id, savingTab), { title: nextTitle, content: nextContent, content_json: nextJson })
      if ((error as { status?: number }).status === 413) {
        // Out of storage: retrying can't help. The draft above keeps the edits until space is freed.
        pendingSaveRef.current = false
        saveRetryCountRef.current = 0
        setStorageFull(true)
        setSaveStatus('error')
        return
      }
      // Give up after a few consecutive failures instead of retrying forever.
      saveRetryCountRef.current += 1
      if (saveRetryCountRef.current >= MAX_SAVE_RETRIES) {
        pendingSaveRef.current = false
        setSaveStatus('error')
      } else {
        pendingSaveRef.current = true
        setSaveStatus('unsaved')
      }
    } finally {
      savingRef.current = false

      if (pendingSaveRef.current) {
        if (autosaveTimer.current) clearTimeout(autosaveTimer.current)
        autosaveTimer.current = setTimeout(() => {
          void saveDocument()
        }, AUTOSAVE_DELAY)
      }
    }
  }

  // Closing the tab with a save still pending keeps those edits for the next visit.
  useEffect(() => {
    if (!id) return
    const keepPendingEdits = (): void => {
      if (!documentLoadedRef.current) return
      // The editor hands its content over a few times a second while typing (PagedEditor), so
      // the last keystrokes may be only in the editor: read it directly when it is newer.
      const live = liveEditorRef.current
      const liveHtml = live && !live.isDestroyed && live.isEditable ? live.getHTML() : null
      const unseen = liveHtml !== null && liveHtml !== latestContentRef.current
      if (unseen || pendingSaveRef.current || savingRef.current) {
        writeLocalDraft(tabDraftKey(id, contentTabRef.current), {
          title: latestTitleRef.current,
          content: unseen && liveHtml !== null ? liveHtml : latestContentRef.current,
          content_json: unseen && live ? live.getJSON() : latestJsonRef.current,
        })
      }
    }
    window.addEventListener('beforeunload', keepPendingEdits)
    return () => window.removeEventListener('beforeunload', keepPendingEdits)
  }, [id])

  /** Put recovered unsaved edits back into the document and save them. */
  function restoreRecoveredDraft(): void {
    if (!recoveredDraft || !id) return
    latestTitleRef.current = recoveredDraft.title || latestTitleRef.current
    if (recoveredDraft.title) setTitle(recoveredDraft.title)
    setContentJson(recoveredDraft.content_json ?? null)
    setContent(recoveredDraft.content)
    handleContentChange(recoveredDraft.content, recoveredDraft.content_json ?? null)
    setRecoveredDraft(null)
  }

  /** Forget recovered unsaved edits and keep the saved copy. */
  function discardRecoveredDraft(): void {
    if (id) clearLocalDraft(tabDraftKey(id, contentTabRef.current))
    setRecoveredDraft(null)
  }

  /* ── Document tabs ─────────────────────────────────────────────────────── */

  /** Pages the open editor lays out (one page-break zone per page). */
  function livePageCount(): number {
    const live = liveEditorRef.current
    if (!live || live.isDestroyed) return 0
    return live.view.dom.querySelectorAll('.rm-page-break').length
  }

  /**
   * Save now whatever is waiting (or, with `force`, the current text even when nothing is):
   * before switching tabs, splitting or merging, the server must hold exactly what is on screen.
   */
  async function flushSave(force: boolean): Promise<void> {
    if (autosaveTimer.current) {
      clearTimeout(autosaveTimer.current)
      autosaveTimer.current = null
    }
    for (let wait = 0; wait < 150 && savingRef.current; wait += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    if (readOnly) return
    if (force || pendingSaveRef.current) await saveDocument()
  }

  /** Load the document again (its tabs may have changed); `save` first sends what is waiting. */
  async function reloadDocument(save: boolean): Promise<void> {
    if (save) {
      await flushSave(false)
    } else {
      // A restored version replaced the text on the server: what was waiting must not overwrite it.
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current)
      pendingSaveRef.current = false
    }
    setReloadKey((key) => key + 1)
  }

  /** Tell the people in this document that its tabs changed (they load it again). */
  function announceTabsChanged(): void {
    const channel = docChannelRef.current
    if (!channel) return
    const notice: DocSyncNotice = { updated_at: new Date().toISOString(), sender_id: user?.id ?? '', timestamp: Date.now(), tabs_changed: true }
    void channel.send({ type: 'broadcast', event: 'doc_sync', payload: notice }).catch(() => {})
  }

  /** Open another tab: the open one is saved first, then the other's text is loaded. */
  async function switchTab(tabId: string): Promise<void> {
    if (!id || tabBusy || tabId === contentTabRef.current) return
    setTabBusy(true)
    // Typing into the closing tab while it saves and the next one loads would go nowhere: stop it,
    // and save everything typed up to now.
    const closing = liveEditorRef.current
    if (closing && !closing.isDestroyed) closing.setEditable(false)
    try {
      await flushSave(false)
      const tab = await api.documents.tabs.get(id, tabId, shareToken)
      // Nothing typed into the closing editor may be saved into the opening tab.
      documentLoadedRef.current = false
      contentTabRef.current = tabId
      latestContentRef.current = tab.content
      latestJsonRef.current = tab.content_json ?? null
      setContentJson(tab.content_json ?? null)
      setContent(tab.content)
      setActiveTabId(tabId)
      setTabInUrl(tabId)
      resetCompositionBaseline(updateWordCount(tab.content))
      setSaveStatus('saved')
      loadedHadTextRef.current = hasBodyText(tab.content)
      userInputSinceLoadRef.current = false
      userActedSinceLoadRef.current = false
      documentLoadedRef.current = true
      const draftKey = tabDraftKey(id, tabId)
      const draft = readLocalDraft(draftKey)
      if (draft && draft.content !== tab.content && new Date(draft.savedAt).getTime() > new Date(tab.updated_at).getTime()) {
        setRecoveredDraft(draft)
      } else {
        setRecoveredDraft(null)
        if (draft) clearLocalDraft(draftKey)
      }
      editorCanvasRef.current?.scrollTo({ top: 0 })
    } catch (error) {
      console.error('Could not open the tab', error)
      setTabError(error instanceof Error ? error.message : 'Could not open that tab.')
      // Still on the closing tab: let it be edited again.
      if (closing && !closing.isDestroyed && !readOnly) closing.setEditable(true)
    } finally {
      setTabBusy(false)
    }
  }

  /** Figures and tables in an editor's document (what a tab stores for the tabs after it). */
  function captionCountsOf(source: Editor): { figure: number; table: number } {
    const entries = findCaptions(source.state.doc)
    return {
      figure: entries.filter((entry) => entry.kind === 'figure').length,
      table: entries.filter((entry) => entry.kind === 'table').length,
    }
  }

  /**
   * At a split the whole document is still laid out in the editor: read each future tab's page
   * count, outline (pages counted within the tab) and caption counts, and the document's caption
   * numbering scheme, so every tab knows where it stands without being opened.
   */
  function splitFacts(
    source: Editor,
    chosen: ProposedTab[],
  ): Array<{ pageCount: number; outline: Array<{ kind: 'heading' | 'figure' | 'table'; level: number; text: string; page: number }>; captionCounts: Record<string, unknown> }> {
    const doc = source.state.doc
    const pageOf = pageFinder(source)
    const totalPages = Math.max(1, source.view.dom.querySelectorAll('.rm-page-break').length)
    const offsets: number[] = []
    let pos = 0
    for (let index = 0; index < doc.childCount; index += 1) {
      offsets.push(pos)
      pos += doc.child(index).nodeSize
    }
    offsets.push(pos)
    // A tab's first page is where its first real block is (a page break opening it sits on the page before).
    const firstPage = chosen.map((tab, order) => {
      let index = order === 0 ? 0 : tab.start
      while (index < doc.childCount - 1 && ['pageBreak', 'sectionMark'].includes(doc.child(index).type.name)) index += 1
      return order === 0 ? 1 : pageOf(offsets[index] + 1)
    })
    const ranges = chosen.map((tab, order) => ({
      from: order === 0 ? 0 : offsets[tab.start],
      to: order + 1 < chosen.length ? offsets[chosen[order + 1].start] : pos,
    }))
    const outline = documentOutline(source)
    const captions = findCaptions(doc)
    const schemes = {
      figure: captionScheme(captions.filter((entry) => entry.kind === 'figure')),
      table: captionScheme(captions.filter((entry) => entry.kind === 'table')),
    }
    return chosen.map((_tab, order) => {
      const { from, to } = ranges[order]
      const inside = <T extends { pos: number }>(item: T): boolean => item.pos >= from && item.pos < to
      const next = order + 1 < chosen.length ? firstPage[order + 1] : totalPages + 1
      return {
        pageCount: Math.max(1, next - firstPage[order]),
        outline: outline.filter(inside).map(({ kind, level, text, page }) => ({ kind, level, text, page: Math.max(1, page - firstPage[order] + 1) })),
        captionCounts: {
          figure: captions.filter((entry) => entry.kind === 'figure' && inside(entry)).length,
          table: captions.filter((entry) => entry.kind === 'table' && inside(entry)).length,
          schemes,
        },
      }
    })
  }

  // A heading picked in another tab's outline: scrolled to once that tab's editor is up.
  const pendingHeadingRef = useRef<{ text: string; level: number } | null>(null)
  useEffect(() => {
    const pending = pendingHeadingRef.current
    if (!pending || !editor || editor.isDestroyed) return
    const timer = window.setTimeout(() => {
      if (editor.isDestroyed) return
      const pos = findHeadingPosition(editor, pending.text, pending.level)
      if (pos === null) return
      pendingHeadingRef.current = null
      flashBlockAt(pos)
      editor.chain().focus().setTextSelection(pos + 1).run()
      scrollCanvasToPos(pos + 1)
    }, 600)
    return () => window.clearTimeout(timer)
  }, [editor])

  /** Show the whole document read-only, or go back to editing the open tab (saved first). */
  async function toggleWholeView(): Promise<void> {
    if (!wholeView) await flushSave(false)
    setWholeView((on) => !on)
    editorCanvasRef.current?.scrollTo({ top: 0 })
  }

  /** Rename, move or renumber a tab. */
  async function changeTab(tabId: string, changes: { title?: string; position?: number; numbering?: TabNumbering | null }): Promise<void> {
    if (!id) return
    setTabBusy(true)
    try {
      setDocTabs(await api.documents.tabs.update(id, tabId, changes))
      announceTabsChanged()
    } catch (error) {
      setTabError(error instanceof Error ? error.message : 'Could not change the tab.')
    } finally {
      setTabBusy(false)
    }
  }

  /** Add an empty tab after another one and open it. */
  async function addTabAfter(afterTabId: string): Promise<void> {
    if (!id) return
    setTabBusy(true)
    let created: DocumentTabSummary | null = null
    try {
      created = await api.documents.tabs.add(id, 'Untitled tab', afterTabId)
      setDocTabs(await api.documents.tabs.list(id, shareToken))
      announceTabsChanged()
    } catch (error) {
      setTabError(error instanceof Error ? error.message : 'Could not add a tab.')
    } finally {
      setTabBusy(false)
    }
    if (created) await switchTab(created.tab_id)
  }

  /** Delete a tab (the server keeps a version first). Deleting the open one opens its neighbour. */
  async function deleteTabById(tabId: string): Promise<void> {
    if (!id || !docTabs) return
    const index = docTabs.findIndex((tab) => tab.tab_id === tabId)
    const open = tabId === contentTabRef.current
    setTabBusy(true)
    try {
      if (open) {
        // Its unsaved text goes nowhere: the tab is about to be deleted.
        if (autosaveTimer.current) clearTimeout(autosaveTimer.current)
        pendingSaveRef.current = false
      }
      const remaining = await api.documents.tabs.remove(id, tabId)
      clearLocalDraft(tabDraftKey(id, tabId))
      announceTabsChanged()
      if (open) {
        setTabInUrl(remaining[Math.max(0, Math.min(index, remaining.length - 1))]?.tab_id ?? null)
        setReloadKey((key) => key + 1)
      } else {
        setDocTabs(remaining)
      }
    } catch (error) {
      setTabError(error instanceof Error ? error.message : 'Could not delete the tab.')
    } finally {
      setTabBusy(false)
    }
  }

  /** Put every tab back into one body (the text is unchanged). */
  async function mergeAllTabs(): Promise<void> {
    if (!id) return
    setTabBusy(true)
    try {
      await flushSave(false)
      await api.documents.tabs.merge(id)
      announceTabsChanged()
      setTabInUrl(null)
      setReloadKey((key) => key + 1)
    } catch (error) {
      setTabError(error instanceof Error ? error.message : 'Could not merge the tabs.')
    } finally {
      setTabBusy(false)
    }
  }

  // The split offer: proposed once the document is open, shown by itself once per long document.
  const SPLIT_PROMPT_MIN_WORDS = 4000
  const [splitProposal, setSplitProposal] = useState<ProposedTab[] | null>(null)
  const [splitOpen, setSplitOpen] = useState<boolean>(false)
  const [splitBusy, setSplitBusy] = useState<boolean>(false)
  const [splitError, setSplitError] = useState<string>('')
  const [tabError, setTabError] = useState<string>('')
  const splitWordCounts = useMemo(
    () => (splitOpen && splitProposal && editor && !editor.isDestroyed ? proposalWordCounts(editor.getJSON() as EditorJson, splitProposal) : []),
    [splitOpen, splitProposal, editor],
  )

  useEffect(() => {
    setSplitProposal(null)
    setSplitOpen(false)
    if (!editor || !id || readOnly || isTabbed || loadedDocId !== id || docTabs === null) return
    // After the document has settled in the editor (an import loads in one go).
    const timer = window.setTimeout(() => {
      if (editor.isDestroyed) return
      const proposal = proposeChapterSplit(editor.getJSON() as EditorJson)
      setSplitProposal(proposal)
      // Asks by itself only the owner, only once per document ("Not now" is remembered), and only for a
      // long document: splitting keeps a long manuscript fast, a fresh 350-word template does not need it.
      const words = editor.state.doc.textContent.split(/\s+/).filter(Boolean).length
      if (proposal && words >= SPLIT_PROMPT_MIN_WORDS && docOwnerId === user?.id && !splitPromptDismissed(id)) setSplitOpen(true)
    }, 1500)
    return () => window.clearTimeout(timer)
    // The proposal is read once per opened document; typing does not re-ask.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, id, readOnly, isTabbed, loadedDocId, docTabs === null])

  /** Open the split dialog from the left panel, with a fresh proposal from the current text. */
  function openSplitDialog(): void {
    if (!editor || editor.isDestroyed) return
    const proposal = proposeChapterSplit(editor.getJSON() as EditorJson)
    setSplitProposal(proposal)
    setSplitError('')
    if (proposal) setSplitOpen(true)
  }

  /** Split into the chosen tabs: save, place the markers, send them, then open the first tab. */
  async function splitIntoTabs(chosen: ProposedTab[]): Promise<void> {
    const live = liveEditorRef.current
    if (!id || !live || live.isDestroyed) return
    setSplitBusy(true)
    setSplitError('')
    try {
      // The server checks the split against the saved text, so save exactly what is on screen first.
      await flushSave(true)
      const json = live.getJSON() as EditorJson
      const facts = splitFacts(live, chosen)
      const marked = insertTabBreaks(json, chosen)
      const html = getHTMLFromFragment(live.schema.nodeFromJSON(marked).content, live.schema)
      const created = await api.documents.tabs.split(id, { content: html, content_json: marked })
      // Page numbers per tab. An imported Word document keeps its own: each tab takes the numbering
      // of the section that opens it (Chapter 1 restarting at 1, Roman front matter). Otherwise a
      // manuscript numbers its front matter in Roman numerals and Chapter 1 from 1.
      const nodes = (json.content ?? []) as Array<{ type?: string; attrs?: Record<string, unknown> }>
      const format = headerNumberFormat !== 'none' ? headerNumberFormat : footerNumberFormat
      let chapterSeen = false
      for (const [index, tab] of created.entries()) {
        const kind = chosen[index]?.kind ?? 'chapter'
        let numbering: TabNumbering | null
        if (pageLayout) {
          const opening = index === 0 ? null : nodes[chosen[index]?.start ?? -1]
          numbering = index === 0
            ? sectionTabNumbering(pageLayout.sections[0] ? { start: pageLayout.sections[0].number_start, format: pageLayout.sections[0].number_format } : null)
            : sectionTabNumbering(opening && (opening.type === 'pageBreak' || opening.type === 'sectionMark') ? readSectionProps(opening.attrs?.sectionProps)?.numbering : null)
        } else {
          numbering = splitNumbering(format, kind, kind === 'chapter' && !chapterSeen)
        }
        if (kind === 'chapter') chapterSeen = true
        const fact = facts[index]
        await api.documents.tabs.update(id, tab.tab_id, {
          ...(numbering ? { numbering } : {}),
          ...(fact ? { page_count: fact.pageCount, outline: fact.outline, caption_counts: fact.captionCounts } : {}),
        })
      }
      announceTabsChanged()
      setSplitOpen(false)
      setTabInUrl(created[0]?.tab_id ?? null)
      setReloadKey((key) => key + 1)
    } catch (error) {
      setSplitError(error instanceof Error ? error.message : 'The document could not be split.')
    } finally {
      setSplitBusy(false)
    }
  }

  /** More pages than any tab of a real manuscript has (a runaway layout once stored 3,385). */
  const MAX_PLAUSIBLE_TAB_PAGES = 1500
  // Report how many pages the open tab takes once it is laid out, so the tabs after it number
  // their pages from the right place (also when it was opened and not edited).
  useEffect(() => {
    if (!editor || !id || !activeTabId || readOnly) return
    // Right after a switch or a reload the editor can still hold, or still be paginating, the tab
    // that was open before: a half-laid-out 61-page tab was once filed as the front matter's
    // "33 p.". Only a count that held for two checks, from an editor whose words match the tab, counts.
    let previous = -1
    const timer = window.setInterval(() => {
      if (editor.isDestroyed || contentTabRef.current !== activeTabId) return
      const pages = editor.view.dom.querySelectorAll('.rm-page-break').length
      const steady = pages === previous
      previous = pages
      if (!steady) return
      const tab = docTabsRef.current?.find((candidate) => candidate.tab_id === activeTabId)
      // A layout that ran away (pages without end) is not a page count to keep.
      if (!tab || pages <= 0 || pages > MAX_PLAUSIBLE_TAB_PAGES) return
      // Caption counts too: the tabs after this one number their figures and tables from them, and a
      // tab that is only read (opening saves nothing) would otherwise keep the counts it was split with.
      const counts = captionCountsOf(editor)
      const stale = Number(tab.caption_counts?.figure) !== counts.figure || Number(tab.caption_counts?.table) !== counts.table
      if (tab.page_count === pages && !stale) return
      const words = editor.state.doc.textContent.split(/\s+/).filter(Boolean).length
      if (tab.word_count > 0 && Math.abs(words - tab.word_count) > Math.max(50, tab.word_count * 0.2)) return
      const captionCounts = { ...(tab.caption_counts ?? {}), ...counts }
      setDocTabs((current) => current?.map((candidate) => (candidate.tab_id === activeTabId ? { ...candidate, page_count: pages, caption_counts: captionCounts } : candidate)) ?? current)
      void api.documents.tabs.update(id, activeTabId, { page_count: pages, caption_counts: captionCounts }).catch(() => {})
    }, 4000)
    return () => window.clearInterval(timer)
  }, [editor, id, activeTabId, readOnly])

  /**
   * A tab laid out in the background (TabLayoutMeasurer): its pages, outline and caption counts,
   * kept with the tab so the tabs after it number from the right place before anyone opens it.
   */
  function recordTabFacts(tabId: string, facts: TabFacts): void {
    if (!id) return
    const previous = docTabsRef.current?.find((tab) => tab.tab_id === tabId)?.caption_counts ?? {}
    const captionCounts = { ...previous, ...facts.caption_counts }
    setDocTabs((current) =>
      current?.map((tab) => (tab.tab_id === tabId ? { ...tab, page_count: facts.page_count, outline: facts.outline, caption_counts: captionCounts } : tab)) ?? current,
    )
    void api.documents.tabs.update(id, tabId, { page_count: facts.page_count, outline: facts.outline, caption_counts: captionCounts }).catch(() => {})
  }

  // Downloads of a document split into tabs: which tabs to export is asked first.
  const [exportFormat, setExportFormat] = useState<ExportFormat | null>(null)
  const [exportBusy, setExportBusy] = useState<boolean>(false)
  const [exportError, setExportError] = useState<string>('')
  const [exportPresetTab, setExportPresetTab] = useState<string | null>(null)

  const [ieeeCopyOpen, setIeeeCopyOpen] = useState<boolean>(false)
  const [ieeeCopyBusy, setIeeeCopyBusy] = useState<boolean>(false)
  const [ieeeCopyError, setIeeeCopyError] = useState<string>('')

  /** Create a brand-new IEEE Conference copy of this document without modifying the original. */
  async function confirmConvertToIeeeCopy(copyTitle: string): Promise<void> {
    const live = liveEditorRef.current
    if (!live || live.isDestroyed) {
      setIeeeCopyError('The editor is not ready yet.')
      return
    }
    setIeeeCopyBusy(true)
    setIeeeCopyError('')
    try {
      // One IEEE conversion of the plan's weekly allowance (a 402 opens the plan chooser).
      await api.usage.consume('ieee_convert')
      let ieeeHtml: string | null = null
      if (isTabbed && docTabs && id) {
        const wholeHtml = await bodyForExport({ kind: 'whole' }, {
          documentId: id,
          shareToken,
          tabs: docTabs,
          openTabId: contentTabRef.current,
          liveHtml: live.getHTML(),
        })
        ieeeHtml = buildIeeeHtmlFromHtml(wholeHtml, live.schema)
      } else {
        ieeeHtml = buildIeeeHtmlFromDoc(live.state.doc, live.schema)
      }
      if (!ieeeHtml) {
        setIeeeCopyError('Add some content before creating an IEEE copy.')
        return
      }
      const ieeePreset = findAcademicPreset('ieee')
      const created = await api.documents.create(copyTitle, {
        formatting_preset: 'ieee',
        unique_title: true,
      })
      try {
        await api.documents.update(created.id, {
          content: ieeeHtml,
          ...(ieeePreset ? {
            page_size: ieeePreset.pageSize,
            orientation: ieeePreset.orientation,
            margins: ieeePreset.margins,
          } : {}),
          ...(references.length > 0 ? { citation_data: { style: 'ieee', references } } : {}),
        })
      } catch (updateErr) {
        await api.documents.delete(created.id).catch(() => {})
        throw updateErr
      }
      setIeeeCopyOpen(false)
      navigate(`/document/${created.id}`)
    } catch (err) {
      setIeeeCopyError(err instanceof Error ? err.message : 'Could not create the IEEE copy.')
    } finally {
      setIeeeCopyBusy(false)
    }
  }

  /** The toolbar's export menu: a tabbed document opens the tab chooser; any other exports as before. */
  function requestExport(format: ExportFormat): boolean {
    if (!isTabbed) return false
    setExportError('')
    setExportPresetTab(null)
    setExportFormat(format)
    return true
  }

  /** Export the chosen tabs in the chosen format. */
  async function runExport(choice: ExportChoice): Promise<void> {
    const format = exportFormat
    if (!format || !id || !docTabs) return
    const live = liveEditorRef.current
    const context = {
      documentId: id,
      shareToken,
      tabs: docTabs,
      openTabId: contentTabRef.current,
      liveHtml: live && !live.isDestroyed ? live.getHTML() : latestContentRef.current,
    }
    if (format === 'print' && choice.selection.kind === 'tab') {
      // Legacy print branch: the open tab is printed directly.
      setExportFormat(null)
      window.setTimeout(() => window.print(), 50)
      return
    }
    setExportBusy(true)
    setExportError('')
    try {
      const html = await bodyForExport(choice.selection, context)
      const name = exportTitle(title, choice.selection, context)
      // Part of the document keeps the page numbers it has in the whole (Chapter 3 from 41) unless
      // "number from 1" was ticked.
      const first = selectedTabs(choice.selection, context)[0]
      const documentFormat = headerNumberFormat !== 'none' ? headerNumberFormat : footerNumberFormat
      const bodyStart =
        choice.numberFromOne || choice.selection.kind === 'whole' || !first
          ? 1
          : resolveTabNumbering(docTabs, first.tab_id, defaultTabFormat(documentFormat))?.start ?? 1
      if (format === 'word') downloadDOCX(html, name)
      else if (format === 'ieeeWord') await exportIeeeDocx(html, name)
      else if (format === 'thesisWord') exportThesisWord(html, name, { bodyStart })
      else if (format === 'html') downloadHTML(html, name)
      else {
        exportDocumentPdf(html, name, {
          pageSize,
          margins,
          orientation,
          presetCss: activeAcademicPreset?.css,
        })
      }
      setExportFormat(null)
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'The download could not be prepared.')
    } finally {
      setExportBusy(false)
    }
  }

  // The open tab's caption numbering continues from the figures and tables of the tabs before it
  // (when the whole document numbers them in one sequence).
  const captionContext = useMemo<CaptionContext | null>(() => {
    if (!docTabs || docTabs.length === 0 || !activeTabId) return null
    const index = docTabs.findIndex((tab) => tab.tab_id === activeTabId)
    if (index < 0) return null
    const offsets = { figure: 0, table: 0 }
    for (const tab of docTabs.slice(0, index)) {
      offsets.figure += Number(tab.caption_counts?.figure) || 0
      offsets.table += Number(tab.caption_counts?.table) || 0
    }
    const stored = docTabs.find((tab) => tab.caption_counts?.schemes)?.caption_counts?.schemes as CaptionContext['schemes'] | undefined
    return { offsets, schemes: stored }
  }, [docTabs, activeTabId])
  useEffect(() => {
    if (editor && !editor.isDestroyed) editor.storage.captions.context = captionContext
  }, [editor, captionContext])

  /** The other tabs' entries for a table of contents or list of figures/tables (stored outlines). */
  function crossTabEntries(kind: 'toc' | 'lof' | 'lot'): CrossTabEntries | null {
    if (!docTabs || docTabs.length === 0 || !activeTabId) return null
    const index = docTabs.findIndex((tab) => tab.tab_id === activeTabId)
    if (index < 0) return null
    const documentFormat = headerNumberFormat !== 'none' ? headerNumberFormat : footerNumberFormat
    const format = defaultTabFormat(documentFormat)
    const wanted = kind === 'toc' ? 'heading' : kind === 'lof' ? 'figure' : 'table'
    const entriesOf = (tab: DocumentTabSummary) => {
      const numbering = resolveTabNumbering(docTabs, tab.tab_id, format)
      return (tab.outline ?? [])
        .filter((item) => (item.kind ?? 'heading') === wanted)
        .map((item) => ({ text: item.text, level: Math.max(1, item.level), pageLabel: tabPageLabel(numbering, item.page) }))
    }
    const own = resolveTabNumbering(docTabs, activeTabId, format)
    return {
      before: docTabs.slice(0, index).flatMap(entriesOf),
      after: docTabs.slice(index + 1).flatMap(entriesOf),
      pageLabel: (page: number) => tabPageLabel(own, page),
    }
  }

  /** The other tab whose headings name a chat target ("the Introduction" → "Chapter 1: Introduction"). */
  function locateInOtherTab(target: string): string | null {
    const wanted = target.toLowerCase().replace(/\s+/g, ' ').trim()
    if (!wanted || !docTabs) return null
    for (const tab of docTabs) {
      if (tab.tab_id === activeTabId) continue
      if (tab.title.toLowerCase().includes(wanted)) return tab.title
      const hit = (tab.outline ?? []).some((item) => (item.kind ?? 'heading') === 'heading' && item.text.toLowerCase().includes(wanted))
      if (hit) return tab.title
    }
    return null
  }

  // Words in the whole document: the open tab as typed, the others as last saved.
  const totalWordCount = isTabbed && docTabs
    ? docTabs.reduce((sum, tab) => sum + (tab.tab_id === activeTabId ? wordCount : tab.word_count || 0), 0)
    : wordCount

  // The open tab's page numbers, continued from the tabs before it.
  const activeTabNumbering = useMemo(() => {
    if (!docTabs || docTabs.length === 0 || !activeTabId) return null
    const documentFormat = headerNumberFormat !== 'none' ? headerNumberFormat : footerNumberFormat
    return resolveTabNumbering(docTabs, activeTabId, defaultTabFormat(documentFormat))
  }, [docTabs, activeTabId, headerNumberFormat, footerNumberFormat])

  /**
   * New content to save. `json` is the editor's JSON of it; content from anywhere else (an import,
   * a version saved before JSON) has none, and is then saved as HTML alone.
   */
  function handleContentChange(newContent: string, json: EditorJson | null = null): void {
    // The empty editor emits an update on mount; before the document has
    // loaded that is not an edit and must not touch the latest-content cache.
    if (!documentLoadedRef.current) return
    // Skip echoes: layout transactions can re-emit identical HTML, and
    // re-setting the same content would re-render this page (and with it
    // PagedEditor) on every transaction, restarting the update cycle.
    if (newContent === latestContentRef.current) return
    latestContentRef.current = newContent
    latestJsonRef.current = json
    setContent(newContent)
    const textLength = updateWordCount(newContent)
    // The editor settling what it just loaded is kept as the starting point, not saved as an edit.
    if (!userActedSinceLoadRef.current) return
    trackComposition(textLength)
    scheduleSave()
    scheduleAutoFormatPrediction(newContent)
  }

  /** Compose one behavior event for the timeline forensics engine. */
  function logCompositionEvent(action: 'type' | 'paste' | 'backspace', charCount: number): void {
    if (!id || charCount <= 0) return
    // The live cursor sits at the end of the edit, so its ProseMirror position
    // (and the document size) attribute this event to the right region.
    const selectionPos = editor && !editor.isDestroyed ? editor.state.selection.from : 0
    const docSize = editor && !editor.isDestroyed ? editor.state.doc.content.size : 0
    api.behavior
      .log({
        action,
        timestamp: new Date().toISOString(),
        documentId: id,
        char_count: charCount,
        position: selectionPos,
        doc_size: docSize,
        ...(contentTabRef.current ? { tab_id: contentTabRef.current } : {}),
      })
      .catch((error) => console.error('Composition telemetry log failed', error))
  }

  /** Log accumulated typing as one event (character volumes only, never text). */
  function flushTypedChars(): void {
    const state = compositionRef.current
    if (state.pendingTypedChars <= 0) return
    logCompositionEvent('type', state.pendingTypedChars)
    state.pendingTypedChars = 0
  }

  /**
   * Lightweight composition telemetry for timeline forensics: bulk insertions
   * become 'paste' events, accumulated typing becomes 'type' events, and bulk
   * deletions become 'backspace' events. Only character volumes are stored.
   */
  function trackComposition(nextTextLength: number): void {
    const state = compositionRef.current
    const delta = nextTextLength - state.lastTextLength
    state.lastTextLength = nextTextLength

    // Ignore the initial load and progressive hydration window.
    if (Date.now() < state.suppressUntil) return

    if (delta >= COMPOSITION_PASTE_MIN_CHARS) {
      flushTypedChars()
      logCompositionEvent('paste', delta)
      return
    }

    if (delta >= 1) {
      state.pendingTypedChars += delta
      if (!compositionFlushTimer.current) {
        compositionFlushTimer.current = setTimeout(() => {
          compositionFlushTimer.current = null
          flushTypedChars()
        }, COMPOSITION_TYPING_FLUSH_MS)
      }
      return
    }

    if (delta <= -COMPOSITION_DELETE_MIN_CHARS) {
      logCompositionEvent('backspace', -delta)
    }
  }

  /** Reset the composition baseline after a document load. */
  function resetCompositionBaseline(textLength: number): void {
    compositionRef.current.lastTextLength = textLength
    compositionRef.current.pendingTypedChars = 0
    compositionRef.current.suppressUntil = Date.now() + COMPOSITION_LOAD_SUPPRESS_MS
  }

  function handleTitleChange(event: ChangeEvent<HTMLInputElement>): void {
    const nextTitle = event.target.value
    latestTitleRef.current = nextTitle
    setTitle(nextTitle)
    scheduleSave()
  }

  /** Leaving the title field blank keeps the previous title, as the server does. */
  function handleTitleBlur(): void {
    if (title.trim()) return
    latestTitleRef.current = keptTitleRef.current
    setTitle(keptTitleRef.current)
  }

  /**
   * Editing the header or footer replaces what the import brought (art, per-section
   * headers, restarting page numbers): the text the user types takes over.
   */
  function dropPageLayout(): void {
    if (!pageLayout) return
    setPageLayout(null)
    if (id && !readOnly) {
      api.documents
        .update(id, { page_layout: null }, shareToken)
        .catch((error) => console.error('Clearing the imported page layout failed', error))
    }
  }

  function handleHeaderChange(value: string): void {
    dropPageLayout()
    latestHeaderRef.current = value
    setHeaderContent(value)
    scheduleSave()
  }

  function handleFooterChange(value: string): void {
    dropPageLayout()
    latestFooterRef.current = value
    setFooterContent(value)
    scheduleSave()
  }

  function handleShowHeaderChange(value: boolean): void {
    latestHeaderSettingsRef.current.showHeader = value
    setShowHeader(value)
    scheduleSave()
  }

  function handleShowFooterChange(value: boolean): void {
    latestHeaderSettingsRef.current.showFooter = value
    setShowFooter(value)
    scheduleSave()
  }

  /** Canvas double-click on a page header/footer: enable it, then focus Page Setup. */
  const handleHeaderFooterActivate = useCallback((target: 'header' | 'footer'): void => {
    if (target === 'header') handleShowHeaderChange(true)
    else handleShowFooterChange(true)
    setPageSetupFocusRequest(target)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Clears the Page Setup focus request once the toolbar has consumed it. */
  const handlePageSetupFocusHandled = useCallback((): void => {
    setPageSetupFocusRequest(null)
  }, [])

  function handleHeaderNumberFormatChange(value: PageNumberFormat): void {
    dropPageLayout()
    latestHeaderSettingsRef.current.headerNumberFormat = value
    setHeaderNumberFormat(value)
    scheduleSave()
  }

  function handleFooterNumberFormatChange(value: PageNumberFormat): void {
    dropPageLayout()
    latestHeaderSettingsRef.current.footerNumberFormat = value
    setFooterNumberFormat(value)
    scheduleSave()
  }

  /**
   * An imported document draws its header/footer from the file's own lines (page_layout), which the
   * plain placement setting never reached: the choice is stored with that layout and re-lays them.
   */
  function placeImportedZone(kind: 'header' | 'footer', value: HeaderFooterPlacement): void {
    if (!pageLayout) return
    const next = { ...pageLayout, placement: { ...pageLayout.placement, [kind]: value } }
    setPageLayout(next)
    if (id && !readOnly) {
      api.documents
        .update(id, { page_layout: next }, shareToken)
        .catch((error) => console.error('Saving the header/footer placement failed', error))
    }
  }

  function handleHeaderPlacementChange(value: HeaderFooterPlacement): void {
    setHeaderPlacement(value)
    placeImportedZone('header', value)
    scheduleSave()
  }

  function handleFooterPlacementChange(value: HeaderFooterPlacement): void {
    setFooterPlacement(value)
    placeImportedZone('footer', value)
    scheduleSave()
  }

  function handleHeaderMarginChange(value: number): void {
    setHeaderMarginIn(value)
    scheduleSave()
  }

  function handleFooterMarginChange(value: number): void {
    setFooterMarginIn(value)
    scheduleSave()
  }

  function handleDifferentFirstPageChange(value: boolean): void {
    dropPageLayout()
    setDifferentFirstPage(value)
    scheduleSave()
  }

  function handlePageSizeChange(value: PageSizeKey): void {
    latestPageSetupRef.current.pageSize = value
    setPageSize(value)
    evaluatePresetDrift()
    scheduleSave()
  }

  function handleMarginsChange(value: MarginValues): void {
    latestPageSetupRef.current.margins = value
    setMargins(value)
    evaluatePresetDrift()
    scheduleSave()
  }

  function handleOrientationChange(value: PageOrientation): void {
    latestPageSetupRef.current.orientation = value
    setOrientation(value)
    scheduleSave()
  }

  /**
   * Record one formatting/structural action.
   * Structured-object actions (tables, images, code blocks) arrive with their
   * own payload and carry no useful text snapshot, so that payload is used
   * as-is. Text-format actions still get the text + mark snapshot.
   */
  function handleFormat(formatType: string, payload?: BehaviorEventPayload): void {
    notePresetOverride(formatType)
    const nextContent = latestContentRef.current
    latestContentRef.current = nextContent
    setContent(nextContent)
    setFormatHistory((prev) => {
      const nextHistory = [...prev, formatType]
      latestFormatHistoryRef.current = nextHistory
      return nextHistory
    })
    if (id) {
      const event = createBehaviorEvent(
        formatType,
        id,
        undefined,
        payload ?? captureFormatPayload(formatType)
      )
      api.behavior.log(event).catch((err) => console.error('Behavior log failed', err))
    }
    // Keep suggestions alive so the drawer doesn't blink shut
    scheduleSave()
    updateWordCount(nextContent)
    // Trigger sibling propagation for ANY formatting action (bold, font size, alignment, heading)
    maybeSuggestSiblingPropagation(formatType)
  }

  /**
   * Apply a format over an explicit range without moving the user's caret.
   * The range apply temporarily shifts the selection; the original selection
   * is restored afterwards so focus and cursor position stay untouched.
   */
  function applyFormatToRangePreservingSelection(format: string, from: number, to: number): void {
    if (!editor || editor.isDestroyed) return
    const previous = editor.state.selection
    applyFormatToRange(format, from, to)
    editor.chain().setTextSelection({ from: previous.from, to: previous.to }).run()
  }

  /** Shared accept tail: feedback logging, scanner dismissal, chip cleanup. */
  function finishPromptAccept(applied: string, confidence: number | undefined): void {
    setAnnouncement(`Applied ${formatSuggestionLabel(applied)}.`)
    // Mark the card that was accepted (not the scanner's active index, which a rescan can move).
    const acceptedKey = formatPrompt?.scannerKey ?? scannerActive?.key
    if (acceptedKey) {
      acceptScannerSuggestion(acceptedKey)
    }

    if (id) {
      api.behavior
        .log({
          action: `auto_preview_accepted:${applied}`,
          timestamp: new Date().toISOString(),
          documentId: id,
        })
        .catch((error) => console.error('Auto-format acceptance log failed', error))

      // The block it was for, so the acceptance can train the user's own model (labelled `applied`).
      const block = editor && !editor.isDestroyed ? feedbackBlock(editor.state.doc, formatPrompt?.range ?? suggestionRange) : null
      api.ai
        .logFeedback({
          documentId: id,
          predictionType: 'format_prompt',
          predictedFormat: applied,
          confidence,
          accepted: true,
          ...(block ? { blockText: block.blockText } : {}),
        })
        .catch((error) => console.error('Format prompt acceptance feedback failed', error))
    }


    setFormatPrompt(null)
    setPendingLearnedFormat(null)
    setSuggestions([])
    setShowSuggestions(false)
  }

  function handlePromptAccept(format: string | FormatSuggestion): void {
    if (editor && !editor.isEditable) return
    if (!allowSuggestions(1)) return
    const applied = typeof format === 'string' ? format : format.format
    const confidence =
      typeof format === 'string' ? formatPrompt?.confidence : format.confidence

    const carriesStyle =
      typeof format === 'object' &&
      !format.formatGroup &&
      (format.bold || format.italic || format.underline || format.fontSize || format.textAlign)
    // With a preset active, a learned heading keeps its role but takes the preset's look: the
    // habit's own size or font (Arial 14pt in an IEEE paper) would break the template.
    const presetGoverns = Boolean(findAcademicPreset(formattingPreset)) && structuralRole(applied) !== null
    if (presetGoverns && typeof format === 'object' && (format.suggestionSource === 'learned' || carriesStyle)) {
      const learnedRange = format.range ?? (suggestionRange && scannerActive && suggestionRange.from === scannerActive.from ? suggestionRange : undefined)
      if (learnedRange) applyFormatToRangePreservingSelection(applied, learnedRange.from, learnedRange.to)
      else applyPromptFormat(applied)
    } else if (typeof format === 'object' && (format.suggestionSource === 'learned' || carriesStyle)) {
      // Keep the applied block highlighted after accept so the user sees
      // exactly which text received the learned format.
      // A scanner suggestion formats its own block. Without this the live selection
      // would be used, and any larger selection got the bold and the highlight too.
      const scannerRange =
        format.range ??
        (suggestionRange && scannerActive && suggestionRange.from === scannerActive.from ? suggestionRange : undefined)
      const appliedRange = applyLearnedFormat(format, scannerRange)
      if (appliedRange) {
        setSuggestionRange(appliedRange)
      }
    } else if (typeof format === 'object' && format.range) {
      // A panel card formats the block it was found on, wherever the caret is.
      applyFormatToRangePreservingSelection(applied, format.range.from, format.range.to)
    } else if (typeof format === 'object' && format.formatGroup && suggestionRange) {
      // Group chips apply over their range instead of the caret — the user's
      // cursor stays exactly where they left it (focus-preservation rule).
      applyFormatToRangePreservingSelection(applied, suggestionRange.from, suggestionRange.to)
    } else if (suggestionRange && scannerActive && suggestionRange.from === scannerActive.from) {
      // A scanner suggestion formats its own block, wherever the caret is.
      applyFormatToRangePreservingSelection(applied, suggestionRange.from, suggestionRange.to)
    } else {
      applyPromptFormat(applied)
    }
    handleFormat(applied, suggestionPayload(applied))
    finishPromptAccept(applied, confidence)
  }

  /**
   * Accept the current suggestion for every block in its format group.
   * Members apply bottom-up by range, then the highlighted first member; the
   * user's caret is restored afterwards so bulk formatting never steals focus.
   */
  function handleAcceptAllScannerSuggestions(items: ScannerSuggestion[]): void {
    if (!editor || !editor.isEditable || items.length === 0) return
    const previous = editor.state.selection
    const targets: Array<{ s: ScannerSuggestion; from: number; to: number }> = []
    const seenRanges = new Set<string>()
    for (const s of items) {
      const blocks = [{ from: s.from, to: s.to }, ...(s.groupMembers ?? [])]
      for (const block of blocks) {
        const rangeKey = `${block.from}:${block.to}`
        if (seenRanges.has(rangeKey)) continue
        seenRanges.add(rangeKey)
        targets.push({ s, from: block.from, to: block.to })
      }
    }
    targets.sort((a, b) => b.from - a.from)
    if (!allowSuggestions(targets.length)) return

    for (const { s, from, to } of targets) {
      const presetGoverns = Boolean(findAcademicPreset(formattingPreset)) && structuralRole(s.format) !== null
      const c = s.captures
      const carriesStyle = Boolean(c && (c.bold || c.italic || c.underline || c.fontSize || c.textAlign || c.blockStyle))
      if (!presetGoverns && (s.suggestionSource === 'learned' || carriesStyle)) {
        applyLearnedFormat(
          {
            format: s.format,
            bold: c?.bold,
            italic: c?.italic,
            underline: c?.underline,
            fontSize: c?.fontSize,
            textAlign: c?.textAlign,
            blockStyle: c?.blockStyle,
          },
          { from, to },
        )
      } else {
        applyFormatToRange(s.format, from, to)
      }
    }

    const maxPos = editor.state.doc.content.size
    editor.chain().setTextSelection({
      from: Math.min(previous.from, maxPos),
      to: Math.min(previous.to, maxPos),
    }).run()

    const acceptedKeys = new Set<string>()
    for (const s of items) {
      acceptedKeys.add(s.key)
      acceptScannerSuggestion(s.key)
      for (const mk of s.memberKeys ?? []) {
        acceptedKeys.add(mk)
        acceptScannerSuggestion(mk)
      }
    }
    if (formatPrompt?.scannerKey && acceptedKeys.has(formatPrompt.scannerKey)) setFormatPrompt(null)
    setExpandedSuggestionKey(null)
    setAnnouncement(`Applied all ${items.length} formatting suggestions.`)
    scheduleSave()
  }

  function handlePromptAcceptAll(): void {
    if (!editor || !editor.isEditable) return
    const prompt = formatPrompt
    if (!prompt) return
    const format = prompt.format
    const confidence = prompt.confidence
    const members = prompt.groupMembers ?? []
    if (members.length === 0) return
    if (!allowSuggestions(members.length + 1)) return
    const isLearned = prompt.suggestionSource === 'learned'

    const previous = editor.state.selection
    if (isLearned) {
      // The card's block and every member in ONE transaction: one Ctrl+Z undoes the card.
      const own = prompt.range ?? suggestionRange
      const primary = own ?? members[0]
      const rest = own ? members : members.slice(1)
      applyLearnedFormat(prompt, primary, rest)
    } else {
      const ordered = [...members].sort((a, b) => b.from - a.from)
      for (const member of ordered) applyFormatToRange(format, member.from, member.to)
      const own = prompt.range ?? suggestionRange
      if (own) applyFormatToRange(format, own.from, own.to)
    }
    // Focus-safe: restore the caret the user had before the bulk apply.
    editor.chain().setTextSelection({ from: previous.from, to: previous.to }).run()

    handleFormat(format, suggestionPayload(format))

    if (id) {
      api.behavior
        .log({
          action: `auto_preview_accepted_all:${format}:${members.length + 1}`,
          timestamp: new Date().toISOString(),
          documentId: id,
        })
        .catch((error) => console.error('Auto-format group acceptance log failed', error))
    }

    finishPromptAccept(format, confidence)
  }

  function rejectAutoSuggestion(format: string): void {
    const rejectedText =
      editor && !editor.isDestroyed && suggestionRange
        ? editor.state.doc.textBetween(suggestionRange.from, suggestionRange.to, ' ')
        : ''
    suppressedAutoFormatsRef.current[suppressionKey(format, rejectedText)] =
      Date.now() + AUTO_FORMAT_SUPPRESSION_MS

    if (id) {
      api.behavior
        .log({
          action: `auto_preview_rejected:${format}`,
          timestamp: new Date().toISOString(),
          documentId: id,
        })
        .catch((error) => console.error('Auto-format rejected log failed', error))

      // The block and the format it keeps: that kept format is the label the user's model learns.
      const block = editor && !editor.isDestroyed ? feedbackBlock(editor.state.doc, suggestionRange) : null
      api.ai
        .logFeedback({
          documentId: id,
          predictionType: 'format_prompt',
          predictedFormat: format,
          confidence: formatPrompt?.confidence,
          accepted: false,
          ...(block ? { blockText: block.blockText, ...(block.keptFormat ? { keptFormat: block.keptFormat } : {}) } : {}),
        })
        .catch((error) => console.error('Format prompt rejection feedback failed', error))
    }

  }

  function handlePromptReject(): void {
    setAnnouncement('Suggestion dismissed.')
    const rejectedFormat = formatPrompt?.format ?? suggestions[0]?.format

    if (rejectedFormat) {
      rejectAutoSuggestion(rejectedFormat)
    }

    // Dismiss the active scanner suggestion
    const rejectedKey = formatPrompt?.scannerKey ?? scannerActive?.key
    if (rejectedKey) {
      rejectScannerSuggestion(rejectedKey)
    }

    setFormatPrompt(null)
    setPendingLearnedFormat(null)
    setSuggestions([])
    setShowSuggestions(false)
  }

  // Which page each grammar issue is on, measured after the layout settles.
  const [grammarPages, setGrammarPages] = useState<Map<GrammarIssue, number>>(new Map())
  useEffect(() => {
    if (!editor || editor.isDestroyed || grammarIssues.length === 0) {
      // Keep the existing empty map: this effect re-runs on every keystroke (content), and a new
      // Map each time re-rendered the page per keystroke until React hit its update-depth limit.
      setGrammarPages((prev) => (prev.size === 0 ? prev : new Map()))
      return
    }
    const timer = window.setTimeout(() => {
      if (editor.isDestroyed) return
      const pages = new Map<GrammarIssue, number>()
      // The page zones are measured once for every issue (the suggestion scope needs them all).
      const pageOf = pageFinder(editor)
      for (const issue of grammarIssues) {
        const range = locateIssue(issue)
        if (range) pages.set(issue, pageOf(range.from))
      }
      setGrammarPages(pages)
    }, 800)
    return () => window.clearTimeout(timer)
    // locateIssue only reads the editor, which is already a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, grammarIssues, content])

  // Professor feedback for this submission. Share-link and anonymous views have
  // none to show, and anyone who is not the owner or the reviewing professor gets 403.
  useEffect(() => {
    if (!professorFeaturesEnabled || !id || !user?.id || shareToken) {
      setFeedback(null)
      return
    }
    let cancelled = false
    const load = (): void => {
      api.documents
        .getFeedback(id)
        .then((result) => { if (!cancelled) setFeedback(result) })
        .catch(() => { if (!cancelled) setFeedback(null) })
    }
    load()
    const onFocus = (): void => { if (document.visibilityState === 'visible') load() }
    window.addEventListener('focus', onFocus)
    return () => {
      cancelled = true
      window.removeEventListener('focus', onFocus)
    }
  }, [id, user?.id, shareToken])

  /** Panel card opened on a formatting suggestion: jump to it, spotlight it, and load it for review. */
  function openScannerInDocument(suggestion: ScannerSuggestion): void {
    if (!editor || editor.isDestroyed || readOnly) return
    selectScannerSuggestion(suggestion.key)
    jumpToScannerTarget(suggestion)
    flashBlockAt(suggestion.from + 1)
    // The card owns its block's range from now on. The effect that follows the scanner's active
    // suggestion skips while a prompt is open, and it opens in this same update, so without this
    // the range stayed on the previous card's block: Accept then formatted that block (or, when
    // it no longer matched, the block under the caret) and never this card's own.
    setSuggestionRange({ from: suggestion.from, to: suggestion.to })
    setFormatPrompt({
      format: suggestion.format,
      confidence: suggestion.confidence,
      formatGroup: suggestion.formatGroup,
      groupMembers: suggestion.groupMembers,
      label: suggestion.label,
      detail: suggestion.detail,
      suggestionSource: suggestion.suggestionSource,
      ...(suggestion.captures ?? {}),
      range: { from: suggestion.from, to: suggestion.to },
      scannerKey: suggestion.key,
    })
  }

  /** Panel click on a learned/ML suggestion: open its popup on the block under the caret. */
  function openMlInDocument(suggestion: Suggestion): void {
    if (!editor || editor.isDestroyed || readOnly) return
    const $pos = editor.state.doc.resolve(editor.state.selection.from)
    const range = $pos.depth >= 1 ? { from: $pos.before(), to: $pos.after() } : null
    if (range) setSuggestionRange(range)
    setFormatPrompt({ ...suggestion })
    scrollToDocPos(range?.from ?? editor.state.selection.from)
    flashBlockAt((range?.from ?? editor.state.selection.from) + 1)
  }

  /**
   * After a reference is removed, rewrite the [n] markers in the text to the new IEEE
   * numbers. Markers of the removed source become [?] so the author sees what to fix.
   * Edits run last to first so earlier positions stay valid.
   */
  function remapCitationMarkers(mapping: CitationNumberMap): void {
    if (!editor || editor.isDestroyed || !editor.isEditable) return
    const edits: Array<{ from: number; to: number; text: string }> = []
    editor.state.doc.descendants((node, pos) => {
      if (!node.isText || !node.text) return true
      for (const match of node.text.matchAll(/\[(\d+)\]/g)) {
        const old = Number(match[1])
        if (!mapping.has(old)) continue
        const next = mapping.get(old)
        edits.push({ from: pos + (match.index ?? 0), to: pos + (match.index ?? 0) + match[0].length, text: next == null ? '[?]' : `[${next}]` })
      }
      return true
    })
    if (edits.length === 0) return
    const tr = editor.state.tr
    for (const edit of edits.sort((a, b) => b.from - a.from)) tr.insertText(edit.text, edit.from, edit.to)
    editor.view.dispatch(tr)
  }

  /** Put bibliography entries in the document: under its own References heading, or a generated block. */
  function insertBibliography(entries: string[]): void {
    if (!editor || !editor.isEditable) return
    // Fill the document's own References heading when it has one, instead of adding a second title.
    const heading = referencesHeadingEnd(editor)
    if (heading && !editor.getHTML().includes('data-generated="refs"')) {
      const range = heading.placeholder ?? { from: heading.at, to: heading.at }
      editor.chain().focus().insertContentAt(range, buildReferenceNodes(entries, false)).run()
      return
    }
    insertOrUpdateGenerated(editor, 'refs', buildReferenceNodes(entries, !heading))
  }

  /**
   * The style the assistant cites in. Until the first source is added it follows the
   * preset (IEEE documents number, APA ones use author-date); after that, the document's own.
   */
  const assistantCitationStyle: CitationStyle = (() => {
    if (references.length > 0) return citationStyle
    const base = basePresetKey(formattingPreset)
    if (base === 'ieee') return 'ieee'
    if (base === 'apa_7th') return 'apa'
    return citationStyle
  })()

  /**
   * Cite papers the user ticked in the assistant: add them to the references (reusing ones already
   * there), put the in-text marker after the sentence or selection, and refresh the bibliography
   * when the document already has one (numbered for IEEE, alphabetical for APA).
   */
  function addCitationsFromAssistant(papers: AIGroundedPaper[], at: TextRange | null): void {
    if (!editor || editor.isDestroyed || !editor.isEditable) return
    const style = assistantCitationStyle
    const usedIds = new Set(references.map((ref) => ref.id))
    const incoming: CitationReference[] = papers.map((paper) => {
      const key = generateCitationKey(paper)
      let id = key
      for (let suffix = 2; usedIds.has(id); suffix += 1) id = `${key}${suffix}`
      usedIds.add(id)
      // Only the bibliographic fields are kept; the search's abstract and counts are not saved.
      return {
        id,
        type: paper.type,
        authors: paper.authors,
        title: paper.title,
        year: paper.year,
        venue: paper.venue,
        volume: paper.volume,
        issue: paper.issue,
        pages: paper.pages,
        doi: paper.doi,
        url: paper.url,
        publisher: paper.publisher,
      }
    })
    const { references: next, marker } = citeReferences(references, incoming, style)
    if (!marker) return

    // "...in transformers." becomes "...in transformers [3]." — the marker goes before closing punctuation.
    const { doc } = editor.state
    let pos = Math.min(at ? at.to : editor.state.selection.to, doc.content.size)
    if (/[.,;:]/.test(doc.textBetween(Math.max(0, pos - 1), pos))) pos -= 1
    const spaced = /\s/.test(doc.textBetween(Math.max(0, pos - 1), pos)) || pos === 0 ? marker : ` ${marker}`
    editor.chain().focus().insertContentAt(pos, spaced).run()

    if (style !== citationStyle) setCitationStyle(style)
    setReferences(next)
    // Update a generated bibliography, or fill an empty References section. A list the author typed
    // under the heading is left alone; the Citation Assistant's "Insert in document" is there for that.
    const heading = referencesHeadingEnd(editor)
    const afterHeading = heading ? editor.state.doc.nodeAt(heading.at) : null
    const emptySection = Boolean(heading && (heading.placeholder || !afterHeading || afterHeading.type.name === 'heading' || afterHeading.textContent.trim() === ''))
    if (emptySection || editor.getHTML().includes('data-generated="refs"')) {
      insertBibliography(orderForBibliography(next, style).map((ref, index) => formatBibliographyEntry(ref, style, index + 1)))
    }
  }

  /** Which group of the scanner's fixes a suggestion belongs to, for the assistant's "fix" automation. */
  function fixGroupOf(format: string): Exclude<AISuggestionGroup, 'all'> | null {
    if (format === UNWRAP_FIGURE || format === CENTER_FIGURE) return 'figures'
    if (format === FIX_CAPTION_NUMBER) return 'captions'
    if (format === REMOVE_BLANK_LINES) return 'blankLines'
    if (/^heading[123]$/.test(format) || format === 'title') return 'headings'
    return null
  }

  /** The scanner's open fixes of one group (all of them for 'all'). */
  function pendingFixesFor(only: AISuggestionGroup): ScannerSuggestion[] {
    if (readOnly) return []
    return scannerSuggestions.filter((suggestion) => only === 'all' || fixGroupOf(suggestion.format) === only)
  }

  /**
   * Apply the scanner's fixes with these keys, each over its own block and the blocks merged into
   * its card, from the end of the document backwards so earlier positions stay valid.
   */
  function applyFixesFromAssistant(keys: string[]): number {
    if (!editor || editor.isDestroyed || !editor.isEditable) return 0
    const chosen = scannerSuggestions.filter((suggestion) => keys.includes(suggestion.key))
    const places = chosen.flatMap((suggestion) =>
      [{ from: suggestion.from, to: suggestion.to }, ...(suggestion.groupMembers ?? [])].map((range) => ({ suggestion, range }))
    )
    places.sort((a, b) => b.range.from - a.range.from)
    if (!allowSuggestions(places.length)) return 0
    const previous = editor.state.selection
    for (const { suggestion, range } of places) {
      const captures = suggestion.captures
      if (captures && suggestion.suggestionSource === 'learned') {
        applyLearnedFormat(
          {
            format: suggestion.format,
            bold: captures.bold,
            italic: captures.italic,
            underline: captures.underline,
            fontSize: captures.fontSize,
            textAlign: captures.textAlign,
            blockStyle: captures.blockStyle,
          },
          range
        )
      } else {
        applyFormatToRange(suggestion.format, range.from, range.to)
      }
    }
    const size = editor.state.doc.content.size
    editor.chain().setTextSelection({ from: Math.min(previous.from, size), to: Math.min(previous.to, size) }).run()
    for (const suggestion of chosen) acceptScannerSuggestion(suggestion.key)
    return chosen.length
  }

  /** Page setup changes from the assistant, through the same handlers as the Page setup dialog. */
  function applyPageSetupFromAssistant(change: { pageSize?: PageSizeKey; orientation?: PageOrientation; margins?: MarginValues }): void {
    if (readOnly) return
    if (change.pageSize) handlePageSizeChange(change.pageSize)
    if (change.orientation) handleOrientationChange(change.orientation)
    if (change.margins) handleMarginsChange(change.margins)
  }

  /**
   * Before the assistant changes the document: save what is on screen, then keep it as a named
   * History version ("Before the assistant: Page setup (…)"). Only the owner keeps a history.
   */
  async function checkpointBeforeAssistant(description: string): Promise<void> {
    if (!id || readOnly) return
    await flushSave(false)
    await api.documents.checkpoint(id, `Before the assistant: ${description.charAt(0).toUpperCase()}${description.slice(1)}`.slice(0, 200), isTabbed ? contentTabRef.current : null, shareToken)
  }

  /** Write the reference list from the cited sources; false when there are none. */
  function insertBibliographyFromAssistant(): boolean {
    if (readOnly || references.length === 0) return false
    insertBibliography(orderForBibliography(references, citationStyle).map((ref, index) => formatBibliographyEntry(ref, citationStyle, index + 1)))
    return true
  }

  // The selection toolbar's "Find citations": open the assistant and ask it about the selection.
  useEffect(
    () =>
      onFindCitationsRequest(() => {
        setRightPanelOpen(true)
        setSidePanelTab('assistant')
        setAssistantPrompt('Find citations for the selected text')
      }),
    []
  )

  // The ribbon's "Auto caption": open the assistant on the caption card.
  useEffect(
    () =>
      onAutoCaptionRequest(() => {
        setRightPanelOpen(true)
        setSidePanelTab('assistant')
        setAssistantAutoCaption(true)
      }),
    []
  )

  /** Panel card opened on a grammar/spelling issue: select the words, scroll to them and spotlight the line. */
  function openGrammarInDocument(issue: GrammarIssue): void {
    const range = locateIssue(issue)
    if (!range || !editor || editor.isDestroyed) return
    editor.chain().setTextSelection(range).run()
    scrollToDocPos(range.from)
    flashBlockAt(range.from)
  }

  function handleGrammarApply(issue: GrammarIssue, suggestion?: string): void {
    setAnnouncement(`Fixed ${issue.original}.`)
    if (!editor || !editor.isEditable) return

    function preserveReplacementCase(originalText: string, replacementSuggestion: string): string {
      if (!originalText || !replacementSuggestion) return replacementSuggestion
      if (originalText === originalText.toUpperCase()) return replacementSuggestion.toUpperCase()
      if (originalText[0] === originalText[0].toUpperCase())
        return replacementSuggestion[0].toUpperCase() + replacementSuggestion.slice(1)
      return replacementSuggestion
    }

    const replacementSuggestion = suggestion ?? issue.suggestion

    // Apply grammar fix via TipTap's transaction system
    const { state, dispatch } = editor.view
    const { doc, tr } = state
    const needle = issue.original.toLowerCase()
    let applied = false

    doc.descendants((node, pos) => {
      if (applied || node.type.name !== 'text') return
      const text = node.text ?? ''
      const idx = text.toLowerCase().indexOf(needle)
      if (idx !== -1) {
        const matchedText = text.substring(idx, idx + issue.original.length)
        const replacement = preserveReplacementCase(matchedText, replacementSuggestion)
        tr.replaceWith(pos + idx, pos + idx + issue.original.length, state.schema.text(replacement, node.marks))
        applied = true
      }
    })

    if (applied) {
      suppressAutoFormatRef.current = true
      dispatch(tr)
    }
    setGrammarIssues((prev) => prev.filter((i) => i !== issue))
  }

  function handleGrammarDismiss(issue: GrammarIssue): void {
    setAnnouncement(`Ignored ${issue.original}.`)
    setGrammarIssues((prev) => prev.filter((i) => i !== issue))
    setActiveGrammarIssue((active) => (active === issue ? null : active))
  }

  /** Apply a ribbon style tile at the current selection (click-to-apply). */
  function handleApplyRibbonStyle(format: string): void {
    if (!editor || !editor.isEditable) return
    applyStyleCommand(editor, format, undefined, undefined, formattingPreset)
    handleFormat(format)
    maybeSuggestSiblingPropagation(format)
  }

  /** Ribbon formats a sibling-propagation prompt is allowed to co-apply. */
  const GROUP_PROMPT_FORMATS = new Set(['h1', 'h2', 'h3', 'title', 'blockquote'])

  /** Human names for blueprint groups used in the group-format prompt label. */
  const BLUEPRINT_GROUP_LABELS: Record<string, string> = {
    author_block: 'Author Block',
  }

  /** Canonical ribbon format per propagatable structural role. */
  const ROLE_CANONICAL_FORMAT: Record<string, string> = {
    title: 'title',
    byline: 'byline',
    heading_1: 'h1',
    heading_2: 'h2',
    heading_3: 'h3',
  }

  /** Display names used in the propagation chip copy. */
  const ROLE_PROPAGATION_LABELS: Record<string, string> = {
    title: 'Title',
    byline: 'Author / Byline',
    heading_1: 'Chapter heading',
    heading_2: 'Section heading',
    heading_3: 'Subsection heading',
  }

  /** True when the node already carries the given ribbon format. */
  function isNodeStyledAs(node: ProseMirrorNode, format: string): boolean {
    if (format === 'title') return node.attrs.docRole === 'title'
    if (format === 'blockquote') return node.type.name === 'blockquote'
    return node.type.name === 'heading' && node.attrs.level === Number(format.slice(1))
  }

  /**
   * After the user formats one block, offer to format its siblings the same
   * way: blueprint guide groups first, then structural clusters (same-role
   * headings in any document — imported sabotage files have no guide attrs).
   *
   * STRICT focus rule: the user's caret/selection is never moved. The chip
   * targets the first sibling by range only; accepting applies by range too.
   */
  function maybeSuggestSiblingPropagation(format: string): void {
    if (!editor || editor.isDestroyed || readOnly) return
    if (!GROUP_PROMPT_FORMATS.has(format)) return

    const { doc, selection } = editor.state
    const $from = selection.$from
    const blockStart = $from.depth >= 1 ? $from.before($from.depth) : selection.from
    const activeBlock = doc.nodeAt(blockStart)
    if (!activeBlock) return

    // Blueprint guide groups (documents created from a preset blueprint).
    const guideGroup = activeBlock.attrs.guideGroup
    if (typeof guideGroup === 'string' && guideGroup.length > 0) {
      const groupMembers: Array<{ from: number; to: number; preview: string }> = []
      doc.descendants((node, pos) => {
        if (node.attrs.guideGroup !== guideGroup) return true
        if (pos === blockStart || isNodeStyledAs(node, format)) return true
        groupMembers.push({
          from: pos,
          to: pos + node.nodeSize,
          preview: node.textContent.trim().slice(0, 60),
        })
        return true
      })
      if (groupMembers.length === 0) return
      const first = groupMembers[0]
      setSuggestionRange({ from: first.from, to: first.to })
      setFormatPrompt({
        format,
        confidence: 88,
        label: `Format the remaining ${BLUEPRINT_GROUP_LABELS[guideGroup] ?? 'group'} elements to match?`,
        formatGroup: `blueprint-${guideGroup}`,
        groupMembers: groupMembers.slice(1),
      })
      setExpandedSuggestionKey('active')
      return
    }

    // Structural clusters: same-role siblings in any document.
    const role = classifyStructuralRole(activeBlock.textContent.trim())
    if (ROLE_CANONICAL_FORMAT[role] !== format) return

    const members: Array<{ from: number; to: number; preview: string }> = []
    doc.descendants((node, pos) => {
      if (node.type.name !== 'paragraph' && node.type.name !== 'heading') return true
      if (pos === blockStart) return true
      const text = node.textContent.trim()
      if (!text || text.length > 150) return true
      if (classifyStructuralRole(text) !== role) return true
      if (isNodeStyledAs(node, format)) return true
      members.push({ from: pos, to: pos + node.nodeSize, preview: text.slice(0, 60) })
      return true
    })
    if (members.length === 0) return

    const first = members[0]
    setSuggestionRange({ from: first.from, to: first.to })
    setFormatPrompt({
      format,
      confidence: 88,
      label: `Apply this formatting to all other ${ROLE_PROPAGATION_LABELS[role]}s? (${members.length} remaining)`,
      formatGroup: `cluster-${role}`,
      groupMembers: members.slice(1),
    })
    setExpandedSuggestionKey('active')
  }

  /** Resolve the active preset (if the doc uses one of the academic presets). */
  const activeAcademicPreset = findAcademicPreset(formattingPreset)

  ctrlPrintRef.current = () => {
    const live = liveEditorRef.current
    const activeHtml = live && !live.isDestroyed ? live.getHTML() : latestContentRef.current
    if (isTabbed && docTabs && id && wholeView) {
      void bodyForExport(
        { kind: 'whole' },
        {
          documentId: id,
          shareToken,
          tabs: docTabs,
          openTabId: contentTabRef.current,
          liveHtml: activeHtml,
        }
      ).then((wholeHtml) => {
        exportDocumentPdf(wholeHtml, title, {
          pageSize,
          margins,
          orientation,
          presetCss: activeAcademicPreset?.css,
        })
      })
      return
    }
    exportDocumentPdf(activeHtml, title, {
      pageSize,
      margins,
      orientation,
      presetCss: activeAcademicPreset?.css,
    })
  }

  /* ── Blueprint drift → "save as my own version" (section 9) ────────────────
   *
   * A document that keeps a standard preset but has its page setup hand-tuned
   * is no longer that standard. Rather than silently leaving it mismatched, or
   * editing the shared standard in place, offer to fork it into a new personal
   * version — "APA 7th Edition (Custom v2)" — that only this user sees.
   */

  /** True once the user has dismissed the prompt for the current document. */
  const forkPromptDismissed = useRef(false)
  const [forkPromptOpen, setForkPromptOpen] = useState(false)
  // What drifted from the preset, for the prompt: the page setup, or the headings' look.
  const [forkDriftReason, setForkDriftReason] = useState('Your page setup')
  // Manual restyles of headings and the title in this preset document (reset when the preset changes).
  const headingOverrides = useRef(0)
  useEffect(() => {
    headingOverrides.current = 0
  }, [formattingPreset])

  /**
   * Count a ribbon restyle of a heading or the title against the preset's look; after
   * OVERRIDE_FORK_THRESHOLD of them, offer to save the document's look as the user's own version.
   */
  function notePresetOverride(action: string): void {
    if (!editor || editor.isDestroyed || readOnly || forkPromptDismissed.current) return
    if (!isTypographyOverride(action) || !ACADEMIC_PRESETS.some((preset) => preset.key === formattingPreset)) return
    const block = editor.state.selection.$from.parent
    if (block.type.name !== 'heading' && block.attrs.docRole !== 'title') return
    headingOverrides.current += 1
    if (headingOverrides.current >= OVERRIDE_FORK_THRESHOLD) {
      setForkDriftReason('Your heading formatting')
      setForkPromptOpen(true)
    }
  }
  const [forkBusy, setForkBusy] = useState(false)
  const [forkError, setForkError] = useState('')

  /* ── Two-column paper → offer the IEEE view ─────────────────────────────────
   *
   * An imported file set in two columns shows as one column in the editor. Offer the IEEE two-column
   * preview once per document; "Not now" is remembered in this browser.
   */
  const [twoColumnPromptOpen, setTwoColumnPromptOpen] = useState(false)
  const [twoColumnPreviewHtml, setTwoColumnPreviewHtml] = useState<string | null>(null)
  const twoColumnKey = id ? `intellidocs.twoColumnPrompt.${id}` : null

  useEffect(() => {
    if (!pageLayout?.two_column || readOnly || !twoColumnKey) {
      setTwoColumnPromptOpen(false)
      return
    }
    let dismissed = false
    try {
      dismissed = window.localStorage.getItem(twoColumnKey) === 'dismissed'
    } catch {
      // Storage can be blocked; the prompt then simply shows again next time.
    }
    setTwoColumnPromptOpen(!dismissed)
  }, [pageLayout?.two_column, readOnly, twoColumnKey])

  /**
   * A document with no format chosen that reads like a thesis, IEEE or APA paper gets one offer to use that
   * format for suggestions. Only the format key is set; the imported page layout is left alone.
   */
  const [typeOffer, setTypeOffer] = useState<{ presetKey: string; typeLabel: string } | null>(null)
  const typeOfferKey = id ? `intellidocs.docTypePrompt.${id}` : null
  const typeCheckedRef = useRef<string | null>(null)

  useEffect(() => {
    if (!editor || editor.isDestroyed || !id || !typeOfferKey || readOnly || isHydrating || formattingPreset) return
    if (typeCheckedRef.current === id) return
    const text = editor.getText().trim()
    if (text.length < 200) return
    typeCheckedRef.current = id
    try {
      if (window.localStorage.getItem(typeOfferKey) === 'dismissed') return
    } catch {
      // Storage can be blocked; the offer then shows again next time.
    }
    let cancelled = false
    api.formatting
      .inferStructure(text.slice(0, 3000))
      .then((result) => {
        if (!cancelled && result.presetKey && ACADEMIC_PRESETS.some((p) => p.key === result.presetKey) && canUsePreset(user?.role, result.presetKey)) {
          setTypeOffer({ presetKey: result.presetKey, typeLabel: result.typeLabel })
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [editor, id, typeOfferKey, readOnly, isHydrating, formattingPreset, user?.role])

  const isDocOwner = !!docOwnerId && user?.id === docOwnerId
  const genreSignalKeyRef = useRef<string | null>(null)
  // The document a genre reply belongs to; a reply for a document the user has left is dropped.
  const genreDocIdRef = useRef(id)
  useEffect(() => {
    genreDocIdRef.current = id
    genreSignalKeyRef.current = null
  }, [id])

  // Genre auto-detection: on load and after preset or page-setup changes, the owner's editor sends
  // the document's structure to the classifier. A manual override is never auto-replaced.
  useEffect(() => {
    if (!editor || editor.isDestroyed || !id || readOnly || isHydrating || !isDocOwner || genreSource !== 'auto') return
    const timer = window.setTimeout(() => {
      if (editor.isDestroyed) return
      const signals = buildGenreSignals({
        doc: editor.state.doc,
        root: editor.view.dom,
        margins,
        formattingPreset,
        twoColumnLayout: pageLayout?.two_column === true,
      })
      const key = JSON.stringify(signals)
      if (genreSignalKeyRef.current === key) return
      genreSignalKeyRef.current = key
      api.documents
        .detectGenre(id, signals)
        .then((result) => {
          if (genreDocIdRef.current !== id) return
          setGenre(result.genre)
          setGenreSource(result.genreSource)
        })
        .catch(() => undefined)
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [editor, id, readOnly, isHydrating, isDocOwner, genreSource, margins, formattingPreset, pageLayout])

  /** Manually set the document's genre, or (null) hand it back to auto-detection. */
  function handleGenreChange(next: DocumentGenre | null): void {
    if (!id) return
    const previous = { genre, genreSource }
    if (next) {
      setGenre(next)
      setGenreSource('manual')
    } else {
      setGenreSource('auto')
      genreSignalKeyRef.current = null
    }
    api.documents
      .setGenre(id, next)
      .then((result) => {
        if (genreDocIdRef.current !== id) return
        setGenre(result.genre)
        setGenreSource(result.genreSource)
      })
      .catch((err) => {
        console.error('Genre update failed', err)
        if (genreDocIdRef.current !== id) return
        setGenre(previous.genre)
        setGenreSource(previous.genreSource)
      })
  }

  /** Hide the document-type offer and remember that for this document. */
  function dismissTypeOffer(): void {
    setTypeOffer(null)
    try {
      if (typeOfferKey) window.localStorage.setItem(typeOfferKey, 'dismissed')
    } catch {
      // Not remembered; harmless.
    }
  }

  /** Adopt the detected format for suggestions without touching the page geometry. */
  async function acceptTypeOffer(): Promise<void> {
    if (!typeOffer) return
    const { presetKey } = typeOffer
    setFormattingPreset(presetKey)
    dismissTypeOffer()
    if (id) {
      try {
        await api.formatting.setDocumentPreset(id, presetKey)
      } catch (err) {
        console.error('Failed to persist the detected preset', err)
      }
    }
  }

  /** Hide the prompt and remember that for this document. */
  function dismissTwoColumnPrompt(): void {
    setTwoColumnPromptOpen(false)
    try {
      if (twoColumnKey) window.localStorage.setItem(twoColumnKey, 'dismissed')
    } catch {
      // Not remembered; harmless.
    }
  }

  // A freshly loaded document may already differ from its preset; re-arm the
  // check whenever the bound preset key changes.
  useEffect(() => {
    forkPromptDismissed.current = false
    setForkPromptOpen(false)
    setForkError('')
  }, [formattingPreset])

  /**
   * Compare the live page setup against the active standard blueprint and offer
   * to fork when they differ. No-ops when no standard preset is bound, when the
   * document is only viewing, or when the user already dismissed the prompt.
   */
  function evaluatePresetDrift(): void {
    const preset = ACADEMIC_PRESETS.find((p) => p.key === formattingPreset)
    if (!preset || readOnly || forkPromptDismissed.current) return

    const setup = latestPageSetupRef.current
    const drifted = hasDriftedFromPreset(preset, {
      pageSize: setup.pageSize,
      margins: setup.margins,
    })

    if (drifted) setForkDriftReason('Your page setup')
    setForkPromptOpen(drifted || headingOverrides.current >= OVERRIDE_FORK_THRESHOLD)
  }

  /**
   * Fork the active standard blueprint into a new personal version and rebind
   * the document to it. The version number is assigned server-side, so repeated
   * forks of one blueprint yield v2, v3, v4 rather than colliding.
   */
  async function handleForkPreset(): Promise<void> {
    const baseKey = formattingPreset
    if (!baseKey || !id) return

    setForkBusy(true)
    setForkError('')
    try {
      // The new version is read from this document (its headings and page setup), so what is on
      // screen must be saved first.
      await flushSave(false)
      const fork = await api.formatting.createUserPreset({ baseKey, documentId: id })
      setFormattingPreset(fork.key)
      forkPromptDismissed.current = true
      setForkPromptOpen(false)
      scheduleSave()
    } catch (err) {
      setForkError(err instanceof Error ? err.message : 'Could not save your version')
    } finally {
      setForkBusy(false)
    }
  }

  /** Dismiss the prompt and stay on the standard preset. */
  function handleDismissForkPrompt(): void {
    forkPromptDismissed.current = true
    setForkPromptOpen(false)
    setForkError('')
  }

  /** Hide the preset toast after a while; hovering it keeps it open (see onMouseEnter/Leave). */
  function schedulePresetToastHide(): void {
    if (presetToastTimer.current !== null) window.clearTimeout(presetToastTimer.current)
    presetToastTimer.current = window.setTimeout(() => setPresetToast(null), 12000)
  }

  function holdPresetToast(): void {
    if (presetToastTimer.current !== null) window.clearTimeout(presetToastTimer.current)
    presetToastTimer.current = null
  }

  /** "Apply to existing paragraphs": reformat the body into the preset's font, size, spacing and indent (one undo step). */
  function applyPresetToExistingText(presetKey: string): void {
    const preset = findAcademicPreset(presetKey)
    if (!preset || !editor || editor.isDestroyed || !editor.isEditable) return
    const changed = applyPresetToBody(editor, {
      fontFamily: presetFontFamily(preset),
      fontSize: preset.baseFontSize,
      lineHeight: preset.lineHeight,
      firstLineIndent: preset.firstLineIndent,
      margins: {
        top: preset.margins.top * 96,
        right: preset.margins.right * 96,
        bottom: preset.margins.bottom * 96,
        left: preset.margins.left * 96,
      },
    })
    setPresetToast((toast) =>
      toast
        ? {
            ...toast,
            result: changed > 0
              ? `Reformatted ${changed} paragraph${changed === 1 ? '' : 's'}. Press Ctrl+Z to undo.`
              : 'There are no body paragraphs to reformat yet.',
          }
        : toast
    )
    schedulePresetToastHide()
  }

  /** One-click academic preset: page geometry + scoped typography + persisted preset key. */
  async function handleApplyAcademicPreset(key: string): Promise<void> {
    const preset = findAcademicPreset(key)
    if (!preset) return
    if (!canUsePreset(user?.role, key)) {
      setPresetLocked(true)
      return
    }
    // The save reads the page setup from this ref: without it the preset's margins and page size
    // were shown but never saved, and a reload brought the old ones back.
    latestPageSetupRef.current = { pageSize: preset.pageSize, margins: { ...preset.margins }, orientation: preset.orientation }
    setPageSize(preset.pageSize)
    setMargins({ ...preset.margins })
    setOrientation(preset.orientation)
    setFormattingPreset(key)
    // Say what changed, and offer to reformat text that keeps its own (e.g. imported) styling.
    setPresetToast({ presetKey: key, summary: describePresetChanges(preset), result: null })
    schedulePresetToastHide()
    // Switching preset restyles the captions and the citation style (IEEE numbers, UCLM and APA author-date).
    if (editor && !editor.isDestroyed) editor.commands.setCaptionLabelStyle(captionConfig ?? captionsForPreset(key))
    const presetCitations = citationStyleForPreset(key)
    if (presetCitations) setCitationStyle(presetCitations)
    if (id) {
      try {
        await api.formatting.setDocumentPreset(id, key)
      } catch (err) {
        console.error('Failed to persist academic preset', err)
      }
    }
    // Persist the preset's page geometry and log a snapshot with the format state.
    scheduleSave()
  }

  /**
   * Grammar underline click — open the anchored fix popover on the clicked occurrence. The click's
   * box only says where the user clicked; the popover is anchored to the text's document position,
   * so it follows the text through scrolling, zoom and reflow.
   */
  const handleGrammarClick = useCallback(
    (issue: GrammarIssue): void => {
      // Review happens in the side panel: open this issue's card there.
      const index = grammarIssues.indexOf(issue)
      if (index === -1) return
      setRightPanelOpen(true)
      setSidePanelTab('suggestions')
      setExpandedSuggestionKey(grammarCardKey(grammarIssues, issue))
    },
    [grammarIssues]
  )


  /**
   * Find where a grammar/spelling issue sits: the whole phrase inside one text
   * block, else the longest leading run of its words (an issue can span blocks
   * because the checker reads the document as one stream of text).
   */
  function locateIssue(issue: GrammarIssue): { from: number; to: number } | null {
    if (!editor || editor.isDestroyed) return null
    const words = issue.original.trim().split(/\s+/)
    for (let count = words.length; count >= 1; count -= 1) {
      const needle = words.slice(0, count).join(' ').toLowerCase()
      if (needle.length < 2) continue
      let found: { from: number; to: number } | null = null
      editor.state.doc.descendants((node, pos) => {
        if (found) return false
        if (!node.isTextblock) return true
        const index = node.textContent.toLowerCase().indexOf(needle)
        if (index >= 0) found = { from: pos + 1 + index, to: pos + 1 + index + needle.length }
        return false
      })
      if (found) return found
    }
    return null
  }


  // Which suggestions are shown (lib/suggestionScope): the caret's page, ±5 pages around it, or all.
  const [suggestionScope, setSuggestionScopeState] = useState<SuggestionScope>(readSuggestionScope)
  const setSuggestionScope = useCallback((scope: SuggestionScope): void => {
    setSuggestionScopeState(scope)
    storeSuggestionScope(scope)
  }, [])
  // The page the caret is on, measured at most every 300 ms as it moves or the text changes.
  const [caretPage, setCaretPage] = useState<number | null>(null)
  useEffect(() => {
    if (!editor || editor.isDestroyed) return
    let timer = 0
    const measure = (): void => {
      timer = 0
      if (editor.isDestroyed) return
      try {
        const page = pageNumberAt(editor, editor.state.selection.anchor)
        setCaretPage((current) => (current === page ? current : page))
      } catch {
        /* the layout is not ready: keep the last page */
      }
    }
    const schedule = (): void => {
      if (!timer) timer = window.setTimeout(measure, 300)
    }
    editor.on('selectionUpdate', schedule)
    editor.on('update', schedule)
    schedule()
    return () => {
      editor.off('selectionUpdate', schedule)
      editor.off('update', schedule)
      if (timer) window.clearTimeout(timer)
    }
  }, [editor])
  // Only the issues in scope are underlined: a long document's hundreds of underlines were what
  // made typing lag. The list keeps every issue (the side panel filters what it shows).
  // With checks turned off nothing is underlined, even if a check already under way answers late.
  const scopedGrammarIssues = useMemo(
    () => (!prefs.grammarSuggestions ? []
      : suggestionScope === 'all' ? grammarIssues : grammarIssues.filter((issue) => inSuggestionScope(suggestionScope, grammarPages.get(issue), caretPage))),
    [grammarIssues, grammarPages, caretPage, suggestionScope, prefs.grammarSuggestions],
  )

  // Push grammar issues into the editor's wavy-underline decorations whenever they change.
  useEffect(() => {
    if (!editor || !editor.commands.setGrammarIssues) return
    editor.commands.setGrammarIssues(scopedGrammarIssues)
  }, [editor, scopedGrammarIssues])

  // Open the click-anchored popover when the user clicks a wavy underline.
  // Grammar-underline clicks are forwarded from every page editor by the
  // paginated view.

  // Close the popover when its issue is removed from the active set.
  useEffect(() => {
    if (!activeGrammarIssue) return
    if (!grammarIssues.includes(activeGrammarIssue)) setActiveGrammarIssue(null)
  }, [grammarIssues, activeGrammarIssue])

  useEffect(() => {
  return () => {
    if (autosaveTimer.current) {
      clearTimeout(autosaveTimer.current)
    }

    if (autoFormatTimer.current) {
      clearTimeout(autoFormatTimer.current)
    }
  }
}, [])

  // const getEditorText = useCallback(() => editorRef.current?.innerText || '', [])
  /** Focus the editor via TipTap's native focus command. */
  function focusEditor(): void {
    editor?.chain().focus().run()
  }

  /**
   * The side panel's review cards: the open formatting suggestion (formatPrompt)
   * and Accept / Dismiss for it and for grammar issues. A card closes once acted on.
   */
  const suggestionReview: SuggestionReview = {
    expandedKey: expandedSuggestionKey,
    onExpand: setExpandedSuggestionKey,
    activeFormatting:
      formatPrompt && !readOnly
        ? {
            key: expandedSuggestionKey && !expandedSuggestionKey.startsWith('g-') ? expandedSuggestionKey : 'active',
            label: formatPrompt.label ?? formatSuggestionLabel(formatPrompt.format),
            reason: describeSuggestionReason(formatPrompt) || null,
            confidence: typeof formatPrompt.confidence === 'number' ? formatPrompt.confidence : null,
            similarCount: formatPrompt.groupMembers?.length ?? 0,
          }
        : null,
    onAcceptFormatting: () => {
      // A merged card (several blocks needing the same fix) is accepted as a whole.
      if (formatPrompt?.groupMembers && formatPrompt.groupMembers.length > 0) handlePromptAcceptAll()
      else if (formatPrompt) handlePromptAccept(formatPrompt)
      setExpandedSuggestionKey(null)
    },
    onAcceptAllFormatting: () => {
      handlePromptAcceptAll()
      setExpandedSuggestionKey(null)
    },
    onAcceptAllFormattingQueue: (items) => {
      handleAcceptAllScannerSuggestions(items)
    },
    onDismissFormatting: () => {
      handlePromptReject()
      setExpandedSuggestionKey(null)
    },
    onAcceptGrammar: (issue, suggestion) => {
      handleGrammarApply(issue, suggestion)
      setExpandedSuggestionKey(null)
    },
    onDismissGrammar: (issue) => {
      handleGrammarDismiss(issue)
      setExpandedSuggestionKey(null)
    },
  }

  return (
    // clip, not hidden: a hidden box can still be scrolled (focusing a control past its edge shifted the
    // whole editor sideways and left it there).
    <div className="doc-page-shell" style={{ display: 'flex', flexDirection: 'column', height: '100vh', width: '100%', overflow: 'clip', backgroundColor: 'var(--background)' }}>

      {/* ── Header ─────────────────────────────────────────── */}
      <header className="no-print sticky top-0 z-40 bg-card/80 backdrop-blur-md border-b border-border/80 flex-shrink-0 transition-all">
        {/* Main nav row */}
        <div className="flex items-center justify-between h-14 px-4 sm:px-6 gap-3">
          {/* Left: logo (home link) + title + save/sync status */}
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <Link
              to="/dashboard"
              title="IntelliDocs home"
              aria-label="IntelliDocs home"
              className="flex items-center justify-center shrink-0 rounded-lg transition-opacity hover:opacity-80"
            >
              <LogoMark size={28} />
            </Link>

            <input
              value={title}
              onChange={handleTitleChange}
              onBlur={handleTitleBlur}
              readOnly={readOnly}
              placeholder="Untitled Document"
              aria-label="Document title"
              size={Math.max(16, title.length + 1)}
              className="min-w-0 max-w-full text-[15px] font-medium text-foreground bg-transparent hover:bg-secondary/40 focus:bg-background border border-transparent focus:border-border rounded-md px-2 py-1 transition-all outline-none tracking-tight truncate"
            />

            {/* Subtle cloud save status */}
            <span
              role="status"
              title={storageFull ? 'Your storage is full. Delete documents or empty the Trash to keep saving; your edits are kept on this device.' : undefined}
              className={`inline-flex items-center gap-1.5 shrink-0 text-xs whitespace-nowrap ${
                saveStatus === 'error' ? 'text-rose-600 dark:text-rose-400' : 'text-muted-foreground'
              }`}
            >
              {saveStatus === 'saving' ? (
                <RefreshCw className="size-3.5 animate-spin" strokeWidth={1.75} />
              ) : saveStatus === 'error' ? (
                <CloudOff className="size-3.5" strokeWidth={1.75} />
              ) : (
                <Cloud className="size-3.5" strokeWidth={1.75} />
              )}
              <span className="hidden md:inline">
                {saveStatus === 'saving' ? 'Saving…' : saveStatus === 'unsaved' ? 'Unsaved changes' : saveStatus === 'error' ? (storageFull ? 'Storage full' : 'Save failed') : 'Saved to cloud'}
              </span>
            </span>

            {/* Sync status: only visible while syncing or offline */}
            <OfflineIndicator />
          </div>

          {/* Right: actions, panel toggles, share, account */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Live collaborator avatars */}
            {remotePresence.size > 0 && (
              <div className="flex items-center -space-x-1.5 mr-1">
                {Array.from(remotePresence.values())
                  .sort((a, b) => (a.user_id === user?.id ? -1 : b.user_id === user?.id ? 1 : 0))
                  .slice(0, 4)
                  .map((entry) => {
                    const isSelf = entry.user_id === user?.id
                    const isOwner = entry.user_id === docOwnerId
                    const label = `${entry.display_name}${isSelf ? ' (You)' : isOwner ? ' (Owner)' : ' (Collaborator)'} — Editing now`
                    return (
                      <button
                        key={entry.user_id}
                        type="button"
                        title={label}
                        className="size-6 rounded-full border-2 border-card text-white text-[10px] font-bold flex items-center justify-center shadow-xs cursor-default"
                        style={{ backgroundColor: entry.color }}
                      >
                        {avatarInitials(entry.display_name)}
                      </button>
                    )
                  })}
                {remotePresence.size > 4 && (
                  <span className="text-[11px] font-bold text-muted-foreground pl-1">
                    +{remotePresence.size - 4}
                  </span>
                )}
              </div>
            )}

            {/* Isolation Toggle */}
            <button
              type="button"
              onClick={() => {
                if (!id) return
                const next = !isIsolated
                setIsIsolated(next)
                api.documents.toggleIsolation(id, next).catch((err) => {
                  console.error('Toggle isolation failed', err)
                  setIsIsolated(!next)
                })
              }}
              title={isIsolated ? 'Document is isolated — behavioral data is NOT being collected. Click to resume learning.' : 'Document is NOT isolated — behavioral data is being collected. Click to isolate.'}
              className={`inline-flex items-center justify-center size-8 rounded-lg border transition-colors ${
                isIsolated
                  ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                  : 'bg-transparent text-muted-foreground border-transparent hover:bg-secondary hover:text-foreground'
              }`}
            >
              {isIsolated ? <ShieldOff className="size-4" strokeWidth={1.75} /> : <Shield className="size-4" strokeWidth={1.75} />}
            </button>

            {/* Originality check opens its own view-only page */}
            {id && !readOnly && (
              <Link
                to={`/document/${id}/originality`}
                title={
                  originalityJob.job?.status === 'running'
                    ? 'Originality check running in the background — click to view progress'
                    : originalityJob.job?.status === 'completed'
                      ? `Originality check ready (${originalityJob.job.result?.overlap_percent ?? 0}% match) — click to view report`
                      : 'Check originality against online and scholarly sources'
                }
                aria-label="Check originality against online and scholarly sources"
                className={`relative inline-flex items-center justify-center size-8 rounded-lg border transition-colors ${
                  originalityJob.job?.status === 'running'
                    ? 'bg-primary/10 text-primary border-primary/20'
                    : 'border-transparent bg-transparent text-muted-foreground hover:bg-secondary hover:text-foreground'
                }`}
              >
                {originalityJob.job?.status === 'running' ? (
                  <Loader2 className="size-4 animate-spin" strokeWidth={1.75} />
                ) : (
                  <ShieldCheck className="size-4" strokeWidth={1.75} />
                )}
                {originalityJob.job?.status === 'completed' && !originalityJob.dismissed && (
                  <span
                    aria-hidden="true"
                    className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-emerald-500"
                  />
                )}
              </Link>
            )}

            {/* Left panel (Outline) toggle */}
            <button
              type="button"
              onClick={() => setLeftPanelOpen((open) => !open)}
              title={leftPanelOpen ? 'Hide outline (Ctrl+Shift+\\)' : 'Show outline (Ctrl+Shift+\\)'}
              aria-label={leftPanelOpen ? 'Hide outline' : 'Show outline'}
              aria-pressed={leftPanelOpen}
              className={`flex items-center justify-center size-8 rounded-lg border transition-colors ${
                leftPanelOpen
                  ? 'bg-secondary text-foreground border-border'
                  : 'bg-transparent text-muted-foreground border-transparent hover:bg-secondary hover:text-foreground'
              }`}
            >
              {leftPanelOpen ? <PanelLeftClose className="size-4" strokeWidth={1.75} /> : <PanelLeft className="size-4" strokeWidth={1.75} />}
            </button>

            {/* Assistant toggle */}
            <button
              type="button"
              onClick={() => setRightPanelOpen((open) => !open)}
              title="Toggle assistant panel (Ctrl+\\)"
              aria-label={rightPanelOpen ? 'Hide assistant panel' : 'Show assistant panel'}
              aria-pressed={rightPanelOpen}
              className={`flex items-center justify-center size-8 rounded-lg border transition-colors ${
                rightPanelOpen
                  ? 'bg-secondary text-foreground border-border'
                  : 'bg-transparent text-muted-foreground border-transparent hover:bg-secondary hover:text-foreground'
              }`}
            >
              {rightPanelOpen ? <PanelRightClose className="size-4" strokeWidth={1.75} /> : <PanelRight className="size-4" strokeWidth={1.75} />}
            </button>

            {/* Share action */}
            {!readOnly && docOwnerId && user?.id === docOwnerId && (
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                title="Share this document"
                className="btn-primary h-9 px-4 rounded-full text-sm gap-1.5 shadow-sm ml-1"
              >
                <Share2 className="size-3.5" />
                <span>Share</span>
              </button>
            )}

            <UserMenu />
          </div>
        </div>

        {/* Toolbar row — overflow visible with z-index so popovers float above canvas */}
        {!readOnly && (
          <div style={{ borderTop: '1px solid var(--border)', position: 'relative', zIndex: 100 }}>
            <TiptapToolbar
              editor={editor ?? null}
              documentTitle={title}
              onFormatApplied={handleFormat}
              pageSize={pageSize}
              onPageSizeChange={handlePageSizeChange}
              margins={margins}
              onMarginsChange={handleMarginsChange}
              orientation={orientation}
              onOrientationChange={handleOrientationChange}
              onImportComplete={(importedHtml, importedTitle, layout) => {
                if (importedTitle) setTitle(importedTitle)
                if (layout) {
                  latestPageSetupRef.current = {
                    pageSize: layout.pageSize ?? latestPageSetupRef.current.pageSize,
                    margins: layout.margins ?? latestPageSetupRef.current.margins,
                    orientation: layout.orientation ?? latestPageSetupRef.current.orientation,
                  }
                  setPageSize(latestPageSetupRef.current.pageSize)
                  setMargins(latestPageSetupRef.current.margins)
                  setOrientation(latestPageSetupRef.current.orientation)
                  if (layout.headerContent !== undefined) {
                    latestHeaderRef.current = layout.headerContent
                    setHeaderContent(layout.headerContent)
                  }
                  if (layout.footerContent !== undefined) {
                    latestFooterRef.current = layout.footerContent
                    setFooterContent(layout.footerContent)
                  }
                }
                // An import is HTML only: drop the saved JSON so the editor loads this HTML.
                setContentJson(null)
                handleContentChange(importedHtml)
              }}
              headerContent={headerContent}
              footerContent={footerContent}
              onHeaderChange={handleHeaderChange}
              onFooterChange={handleFooterChange}
              showHeader={showHeader}
              showFooter={showFooter}
              onShowHeaderChange={handleShowHeaderChange}
              onShowFooterChange={handleShowFooterChange}
              headerNumberFormat={headerNumberFormat}
              footerNumberFormat={footerNumberFormat}
              onHeaderNumberFormatChange={handleHeaderNumberFormatChange}
              onFooterNumberFormatChange={handleFooterNumberFormatChange}
              headerPlacement={headerPlacement}
              footerPlacement={footerPlacement}
              onHeaderPlacementChange={handleHeaderPlacementChange}
              onFooterPlacementChange={handleFooterPlacementChange}
              headerMarginIn={headerMarginIn}
              footerMarginIn={footerMarginIn}
              onHeaderMarginChange={handleHeaderMarginChange}
              onFooterMarginChange={handleFooterMarginChange}
              differentFirstPage={differentFirstPage}
              onDifferentFirstPageChange={handleDifferentFirstPageChange}
              onApplyStyle={handleApplyRibbonStyle}
              onApplyPreset={(key) => { void handleApplyAcademicPreset(key) }}
              activePreset={formattingPreset}
              genreBadge={<GenreBadge genre={genre} source={genreSource} canEdit={isDocOwner} onChange={handleGenreChange} />}
              spreadPreview={spreadPreview}
              onSpreadPreviewChange={setSpreadPreview}
              showGridlines={showGridlines}
              onShowGridlinesChange={setShowGridlines}
              pageSetupFocusRequest={pageSetupFocusRequest}
              onPageSetupFocusHandled={handlePageSetupFocusHandled}
              onOpenCaptionSettings={readOnly ? undefined : () => { setCaptionError(''); setCaptionDialogOpen(true) }}
              onOpenPersonalization={() => setProfileModalOpen(true)}
              onExportRequest={requestExport}
              driveActions={readOnly || shareToken ? undefined : { onSave: () => { void saveToDrive() }, syncEnabled: driveSync, onToggleSync: toggleDriveSync, locked: driveLocked }}
              onConvertToIeeeCopy={readOnly ? undefined : () => { setIeeeCopyError(''); setIeeeCopyOpen(true) }}
              wholeBodyActionsBlocked={isTabbed ? 'This document is split into tabs. Merge the tabs first (left panel) to import a file over it or restructure it.' : null}
              onBlockedAction={setTabError}
            />
          </div>
        )}
      </header>

      {/* Read-only banner — shown for trash documents or share-link visitors */}
      {readOnly && (
        <div
          className="no-print"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.75rem',
            padding: '0.5rem 1rem',
            borderBottom: '1px solid var(--border)',
            backgroundColor: 'var(--secondary)',
            fontSize: '0.8125rem',
            color: 'var(--foreground)',
            flexShrink: 0,
          }}
        >
          <Shield style={{ width: '14px', height: '14px' }} />
          {viewOnly ? (
            <span>
              {shareToken
                ? 'View only — you are seeing this document through a share link.'
                : 'View only — you can read this document, but only its owner can edit it.'}
            </span>
          ) : (
            <>
              <span>View only — this document is in trash. Restore it to edit again.</span>
              <button
                type="button"
                onClick={() => { void handleRestoreFromReadonly() }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  height: '28px',
                  padding: '0 0.75rem',
                  borderRadius: '0.5rem',
                  border: 'none',
                  backgroundColor: 'var(--primary)',
                  color: 'var(--primary-foreground)',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                Restore document
              </button>
            </>
          )}
        </div>
      )}

      {/* ── Body ──────────────────────────────────────────── */}
      <div className={`workspace-grid ${leftPanelOpen ? 'has-left-panel' : ''}`}>

        {/* Left panel — Outline Navigator */}
        <aside
          className={`no-print left-panel transition-all duration-200 ease-in-out ${leftPanelCollapsed ? 'collapsed' : ''}`}
          style={{
            zIndex: 30,
            width: leftPanelOpen ? undefined : 0,
            minWidth: leftPanelOpen ? undefined : 0,
            maxWidth: leftPanelOpen ? undefined : 0,
            opacity: leftPanelOpen ? 1 : 0,
            transform: leftPanelOpen ? 'translateX(0)' : 'translateX(-1rem)',
            borderRight: leftPanelOpen ? undefined : 'none',
            pointerEvents: leftPanelOpen ? 'auto' : 'none',
            transition:
              'width 200ms ease-in-out, min-width 200ms ease-in-out, max-width 200ms ease-in-out, opacity 200ms ease-in-out, transform 200ms ease-in-out',
          }}
        >
          {isTabbed && docTabs && (
            <TabSidebar
              tabs={docTabs}
              activeTabId={activeTabId}
              busy={tabBusy}
              readOnly={readOnly}
              onOpen={(tabId) => void switchTab(tabId)}
              onRename={(tabId, title) => void changeTab(tabId, { title })}
              onMove={(tabId, position) => void changeTab(tabId, { position })}
              onSetNumbering={(tabId, numbering) => void changeTab(tabId, { numbering })}
              onAdd={(afterTabId) => void addTabAfter(afterTabId)}
              onDelete={(tabId) => void deleteTabById(tabId)}
              onMergeAll={() => void mergeAllTabs()}
              wholeView={wholeView}
              onToggleWholeView={() => void toggleWholeView()}
              onOpenHeading={(tabId, text, level) => {
                pendingHeadingRef.current = { text, level }
                setWholeView(false)
                void switchTab(tabId)
              }}
              onDownload={(tabId) => {
                setExportError('')
                setExportPresetTab(tabId)
                setExportFormat('word')
              }}
            />
          )}
          {!isTabbed && splitProposal && !readOnly && (
            <div style={{ borderBottom: '1px solid var(--border)', padding: '0.5rem 0.75rem' }}>
              <button
                type="button"
                onClick={openSplitDialog}
                className="w-full rounded-md border border-border px-2 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                Split into chapter tabs
              </button>
            </div>
          )}
          <OutlineNavigator
            content={settledContent}
            editor={editor}
            activeHeadingId={activeHeadingId}
            onActiveHeadingChange={setActiveHeadingId}
            onHeadingClick={handleOutlineHeadingClick}
            collapsed={leftPanelCollapsed}
            onCollapseChange={setLeftPanelCollapsed}
            onClose={() => setLeftPanelOpen(false)}
            maxDepth={3}
          />
        </aside>

        {/* Editor area — clean TipTap paper sheet */}
        <main style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <div
            ref={editorCanvasRef}
            className={`doc-editor-canvas${prefs.showStyleGuides ? ' guide-boundary' : ''}`}
            style={{
              position: 'relative',
              flex: 1,
              overflowY: 'auto',
              // The paginator re-lays out the pages above the caret on every edit. With scroll
              // anchoring on, Chrome shifts the view to follow that reflow: one keystroke could
              // move the page thousands of pixels, often to the end of the document.
              overflowAnchor: 'none',
              backgroundColor: 'var(--canvas-bg)',
              padding: '2rem 1rem',
              ['--agentic-pulse-color' as string]: highlightColorCss(prefs),
            }}
            onDragOver={(e) => {
              e.preventDefault()
            }}
            onDrop={(e) => {
              e.preventDefault()
              const styleFormat = e.dataTransfer.getData('application/x-intellidocs-style')
              const presetKey = e.dataTransfer.getData('application/x-intellidocs-preset')
              if (styleFormat) {
                handleApplyRibbonStyle(styleFormat)
              } else if (presetKey) {
                void handleApplyAcademicPreset(presetKey)
              }
            }}
          >
            {/* Outline-jump spotlight: React-managed, so ProseMirror view
                updates can never remove the flash mid-animation. */}
            {flashCoords && (
              <div
                key={flashKey}
                aria-hidden="true"
                className="heading-flash-overlay"
                style={{
                  position: 'absolute',
                  top: `${flashCoords.top}px`,
                  left: `${flashCoords.left}px`,
                  width: `${flashCoords.width}px`,
                  height: `${flashCoords.height}px`,
                }}
              />
            )}
            {/* Quick-open Outline Tab when outline is hidden */}
            {!leftPanelOpen && (
              <button
                type="button"
                className="no-print"
                onClick={() => setLeftPanelOpen(true)}
                title="Show outline (Ctrl+Shift+\\)"
                aria-label="Show outline"
                style={{
                  position: 'sticky',
                  top: '0.25rem',
                  left: '0.25rem',
                  float: 'left',
                  zIndex: 20,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.375rem',
                  padding: '0.375rem 0.625rem',
                  borderRadius: '0.375rem',
                  border: '1px solid var(--border)',
                  backgroundColor: 'var(--card)',
                  color: 'var(--foreground)',
                  boxShadow: '0 2px 6px rgba(0, 0, 0, 0.08)',
                  cursor: 'pointer',
                  fontSize: '0.75rem',
                  fontWeight: 500,
                  transition: 'background-color 150ms, box-shadow 150ms',
                }}
              >
                <PanelLeft style={{ width: '14px', height: '14px', color: 'var(--primary)' }} />
                <span>Outline</span>
              </button>
            )}
            {activeAcademicPreset && <style>{activeAcademicPreset.css}</style>}
            {wholeView && isTabbed && docTabs && id ? (
              <WholeDocumentView
                documentId={id}
                shareToken={shareToken}
                tabs={docTabs}
                defaultFormat={defaultTabFormat(headerNumberFormat !== 'none' ? headerNumberFormat : footerNumberFormat)}
                pageSize={pageSize}
                margins={margins}
                orientation={orientation}
                headerFooterConfig={headerFooterConfig}
                pageLayout={pageLayout}
                underlineStyle={prefs.underlineStyle}
                onEditTab={(tabId) => {
                  setWholeView(false)
                  if (tabId !== contentTabRef.current) void switchTab(tabId)
                }}
              />
            ) : !editorReady ? (
              <div role="status" className="flex items-center justify-center gap-2 py-24 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Opening document…
              </div>
            ) : (
            <PagedEditor
              // A fresh editor per document and per mode: collaboration binds the editor to one shared document.
              key={`${id}:${activeTabId ?? 'body'}:${collab.mode}`}
              collaboration={editorCollaboration}
              content={content}
              contentJson={contentJson}
              onContentChange={handleContentChange}
              onActiveEditorChange={setEditor}
              onGrammarClick={handleGrammarClick}
              grammarIssues={scopedGrammarIssues}
              underlineStyle={prefs.underlineStyle}
              pageSize={pageSize}
              margins={margins}
              orientation={orientation}
              headerFooterConfig={headerFooterConfig}
              pageLayout={pageLayout}
              spreadPreview={spreadPreview}
              zoomLevel={zoomLevel}
              showGridlines={showGridlines}
              onHydrationChange={setIsHydrating}
              onHeaderFooterActivate={handleHeaderFooterActivate}
              onFormatApplied={handleFormat}
              tabNumbering={activeTabNumbering}
            />
            )}

            {/* Word-style canvas zoom control, pinned bottom-right of the canvas */}
            <DocumentZoomWidget
              zoomLevel={zoomLevel}
              onZoomChange={applyZoom}
              onFitWidth={handleFitWidth}
            />

          </div>


          {/* Academic word & page target progress widget (plan point 25) */}
          {!readOnly && (
            <WordProgress
              wordCount={totalWordCount}
              documentId={id}
              wordsPerPage={pageSize === 'a4' ? 300 : 275}
            />
          )}

          {isTabbed && !readOnly && id && docTabs && (
            <TabLayoutMeasurer
              documentId={id}
              shareToken={shareToken}
              tabs={docTabs}
              activeTabId={activeTabId}
              pageSize={pageSize}
              margins={margins}
              orientation={orientation}
              headerFooterConfig={headerFooterConfig}
              pageLayout={pageLayout}
              underlineStyle={prefs.underlineStyle}
              onMeasured={recordTabFacts}
            />
          )}
          <CaptionSettingsDialog
            open={captionDialogOpen}
            config={effectiveCaptions}
            custom={captionConfig !== null}
            presetName={findAcademicPreset(formattingPreset)?.name ?? 'standard'}
            busy={captionBusy}
            error={captionError}
            onSave={(next) => void saveCaptionSettings(next)}
            onUsePreset={() => void saveCaptionSettings(null)}
            onClose={() => setCaptionDialogOpen(false)}
          />
          <ExportTabsDialog
            format={exportFormat}
            tabs={docTabs ?? []}
            openTabId={activeTabId}
            busy={exportBusy}
            error={exportError}
            presetTabId={exportPresetTab}
            onFormatChange={setExportFormat}
            onExport={(choice) => void runExport(choice)}
            onClose={() => setExportFormat(null)}
          />
          <IeeeConvertCopyDialog
            open={ieeeCopyOpen}
            defaultTitle={/\(ieee\)$/i.test(title.trim()) ? title.trim() : `${title.trim() || 'Untitled Document'} (IEEE)`}
            busy={ieeeCopyBusy}
            error={ieeeCopyError}
            onOpenChange={setIeeeCopyOpen}
            onConfirm={(copyTitle) => void confirmConvertToIeeeCopy(copyTitle)}
          />
          <SplitTabsDialog
            open={splitOpen && Boolean(splitProposal)}
            proposal={splitProposal ?? []}
            wordCounts={splitWordCounts}
            busy={splitBusy}
            error={splitError}
            onSplit={(chosen) => void splitIntoTabs(chosen)}
            onDismiss={() => {
              if (id) dismissSplitPrompt(id)
              setSplitOpen(false)
            }}
          />
          {tabError && (
            <div
              role="alert"
              style={{
                position: 'fixed',
                bottom: '1.5rem',
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 45,
                padding: '0.5rem 0.875rem',
                borderRadius: '0.5rem',
                border: '1px solid var(--border)',
                background: 'var(--card)',
                color: 'var(--foreground)',
                fontSize: '0.8125rem',
                boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
                display: 'flex',
                gap: '0.75rem',
                alignItems: 'center',
              }}
            >
              {tabError}
              <button type="button" onClick={() => setTabError('')} style={{ border: 'none', background: 'transparent', color: 'var(--primary)', cursor: 'pointer', fontWeight: 600 }}>
                Dismiss
              </button>
            </div>
          )}

          {id && !readOnly && originalityJob.job && !originalityJob.dismissed && (
            <div
              role="status"
              aria-live="polite"
              className="fixed bottom-12 right-6 z-40 flex items-center gap-3 rounded-lg border border-border bg-card px-3.5 py-2 text-xs text-foreground shadow-lg"
            >
              {originalityJob.job.status === 'running' ? (
                <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" />
              ) : (
                <ShieldCheck className="size-3.5 shrink-0 text-primary" />
              )}
              <span>
                {originalityJob.job.status === 'running'
                  ? `Checking originality (${originalityJob.job.scopeLabel}) in the background…`
                  : originalityJob.job.status === 'completed'
                    ? `Originality check ready (${originalityJob.job.result?.overlap_percent ?? 0}% match)`
                    : 'Originality check failed'}
              </span>
              <Link
                to={`/document/${id}/originality`}
                className="font-semibold text-primary no-underline hover:underline"
              >
                {originalityJob.job.status === 'completed' ? 'View report' : originalityJob.job.status === 'failed' ? 'Retry' : 'Open'}
              </Link>
              <button
                type="button"
                aria-label="Dismiss originality status"
                onClick={originalityJob.dismissNotice}
                className="border-0 bg-transparent p-0 text-muted-foreground cursor-pointer hover:text-foreground"
              >
                ×
              </button>
            </div>
          )}

          {/* The document could not be opened (not shared with this user, or deleted) */}
          {loadError && (
            <div
              role="alertdialog"
              aria-label="Document cannot be opened"
              style={{ position: 'fixed', inset: 0, zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'color-mix(in srgb, var(--background) 85%, transparent)' }}
            >
              <div style={{ width: 'min(26rem, calc(100vw - 2rem))', padding: '1.5rem', borderRadius: '0.75rem', border: '1px solid var(--border)', backgroundColor: 'var(--card)', boxShadow: '0 10px 30px rgba(0, 0, 0, 0.12)', textAlign: 'center' }}>
                <h2 style={{ margin: 0, fontSize: '1.0625rem', fontWeight: 700, color: 'var(--foreground)' }}>This document can't be opened</h2>
                <p style={{ margin: '0.5rem 0 1.125rem', fontSize: '0.875rem', lineHeight: 1.5, color: 'var(--muted-foreground)' }}>{loadError}</p>
                <button type="button" className="btn-primary" onClick={() => navigate('/dashboard')}>Back to my documents</button>
              </div>
            </div>
          )}

          {/* Unsaved edits from an earlier session */}
          {recoveredDraft && !readOnly && (
            <div
              role="status"
              style={{
                position: 'fixed',
                bottom: '7.5rem',
                left: '50%',
                transform: 'translateX(-50%)',
                width: 'min(32rem, calc(100vw - 2rem))',
                zIndex: 41,
                padding: '0.75rem 0.875rem',
                borderRadius: '0.625rem',
                border: '1px solid var(--border)',
                borderLeft: '3px solid var(--primary)',
                backgroundColor: 'var(--card)',
                boxShadow: '0 6px 18px rgba(0, 0, 0, 0.12)',
              }}
            >
              <p style={{ margin: 0, fontSize: '0.8125rem', fontWeight: 600, color: 'var(--foreground)' }}>
                We found unsaved changes from {new Date(recoveredDraft.savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
              </p>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.75rem', lineHeight: 1.45, color: 'var(--muted-foreground)' }}>
                They never reached the server. Restore them, or keep the saved version.
              </p>
              <div style={{ display: 'flex', gap: '0.375rem', marginTop: '0.625rem' }}>
                <button
                  type="button"
                  onClick={restoreRecoveredDraft}
                  style={{ height: '1.875rem', padding: '0 0.75rem', borderRadius: '0.4375rem', border: 'none', background: 'var(--primary)', color: 'var(--primary-foreground)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  Restore my changes
                </button>
                <button
                  type="button"
                  onClick={discardRecoveredDraft}
                  style={{ height: '1.875rem', padding: '0 0.75rem', borderRadius: '0.4375rem', border: '1px solid var(--border)', background: 'transparent', color: 'var(--foreground)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  Keep saved version
                </button>
              </div>
            </div>
          )}

          {/* A thesis preset was picked by an account without student verification */}
          {presetLocked && (
            <div
              role="status"
              style={{
                position: 'fixed',
                bottom: '7.5rem',
                left: '50%',
                transform: 'translateX(-50%)',
                width: 'min(30rem, calc(100vw - 2rem))',
                zIndex: 42,
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.625rem 0.875rem',
                borderRadius: '0.625rem',
                border: '1px solid var(--border)',
                borderLeft: '3px solid var(--primary)',
                backgroundColor: 'var(--card)',
                boxShadow: '0 6px 18px rgba(0, 0, 0, 0.12)',
              }}
            >
              <p style={{ margin: 0, flex: 1, fontSize: '0.8125rem', color: 'var(--foreground)' }}>
                Thesis presets are part of verified student access.{' '}
                <Link to="/settings?section=applications" style={{ color: 'var(--primary)', fontWeight: 600 }}>Apply for verification</Link>
              </p>
              <button
                type="button"
                onClick={() => setPresetLocked(false)}
                aria-label="Dismiss"
                style={{ height: '1.75rem', padding: '0 0.625rem', borderRadius: '0.4375rem', border: '1px solid var(--border)', background: 'transparent', color: 'var(--foreground)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}
              >
                Dismiss
              </button>
            </div>
          )}

          {driveNotice && (
            <div role="status" data-testid="drive-notice" className="fixed bottom-6 left-1/2 z-[120] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-lg border border-border bg-card px-4 py-2.5 text-sm shadow-lg">
              <span>{driveNotice.text}</span>
              {driveNotice.link && (
                <a href={driveNotice.link} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">Open</a>
              )}
            </div>
          )}

          {/* What a preset just set up, with the option to reformat the existing text */}
          {presetToast && (
            <div
              role="status"
              onMouseEnter={holdPresetToast}
              onMouseLeave={schedulePresetToastHide}
              style={{
                position: 'fixed',
                bottom: '7.5rem',
                left: '50%',
                transform: 'translateX(-50%)',
                width: 'min(36rem, calc(100vw - 2rem))',
                zIndex: 42,
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
                padding: '0.75rem 0.875rem',
                borderRadius: '0.625rem',
                border: '1px solid var(--border)',
                borderLeft: '3px solid var(--primary)',
                backgroundColor: 'var(--card)',
                boxShadow: '0 6px 18px rgba(0, 0, 0, 0.12)',
              }}
            >
              <p style={{ margin: 0, fontSize: '0.8125rem', lineHeight: 1.45, color: 'var(--foreground)' }}>{presetToast.summary}</p>
              {presetToast.result && (
                <p style={{ margin: 0, fontSize: '0.75rem', fontWeight: 600, color: 'var(--primary)' }}>{presetToast.result}</p>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                {!presetToast.result && !readOnly && (
                  <button
                    type="button"
                    onClick={() => applyPresetToExistingText(presetToast.presetKey)}
                    style={{ height: '1.875rem', padding: '0 0.75rem', borderRadius: '0.4375rem', border: 'none', background: 'var(--primary)', color: 'var(--primary-foreground)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}
                  >
                    Apply to existing paragraphs
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => { holdPresetToast(); setPresetToast(null) }}
                  aria-label="Dismiss"
                  style={{ height: '1.875rem', padding: '0 0.625rem', borderRadius: '0.4375rem', border: '1px solid var(--border)', background: 'transparent', color: 'var(--foreground)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  {presetToast.result ? 'Done' : 'Dismiss'}
                </button>
              </div>
            </div>
          )}

          {/* The document names fonts this computer does not have */}
          {missingDocFonts.length > 0 && (
            <div
              role="status"
              style={{
                position: 'fixed',
                bottom: '3.25rem',
                left: '50%',
                transform: 'translateX(-50%)',
                width: 'min(34rem, calc(100vw - 2rem))',
                zIndex: 41,
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.75rem',
                padding: '0.625rem 0.875rem',
                borderRadius: '0.625rem',
                border: '1px solid var(--border)',
                borderLeft: '3px solid var(--primary)',
                backgroundColor: 'var(--card)',
                boxShadow: '0 6px 18px rgba(0, 0, 0, 0.12)',
              }}
            >
              <p style={{ margin: 0, flex: 1, fontSize: '0.75rem', lineHeight: 1.45, color: 'var(--foreground)' }}>
                This document uses {missingDocFonts.slice(0, 3).join(', ')}
                {missingDocFonts.length > 3 ? ` and ${missingDocFonts.length - 3} more` : ''}, which {missingDocFonts.length === 1 ? "isn't" : "aren't"} on this
                computer. A similar font is shown, so line breaks and page breaks may differ from the original.
              </p>
              <button
                type="button"
                onClick={() => {
                  dismissFontNotice(id)
                  setMissingDocFonts([])
                }}
                style={{ height: '1.625rem', padding: '0 0.625rem', borderRadius: '0.4375rem', border: '1px solid var(--border)', background: 'transparent', color: 'var(--foreground)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Page setup drifted from the standard blueprint — offer a fork */}
          {forkPromptOpen && activeAcademicPreset && (
            <div
              style={{
                position: 'fixed',
                bottom: '7.5rem',
                left: '50%',
                transform: 'translateX(-50%)',
                width: 'min(32rem, calc(100vw - 2rem))',
                zIndex: 40,
              }}
            >
              <PresetForkPrompt
                baseName={activeAcademicPreset.name}
                driftedOn={forkDriftReason}
                onFork={handleForkPreset}
                onDismiss={handleDismissForkPrompt}
                busy={forkBusy}
                error={forkError}
              />
            </div>
          )}

          {/* An imported two-column paper — offer the IEEE two-column preview */}
          {twoColumnPromptOpen && (
            <div
              style={{
                position: 'fixed',
                bottom: '7.5rem',
                left: '50%',
                transform: 'translateX(-50%)',
                width: 'min(32rem, calc(100vw - 2rem))',
                zIndex: 40,
              }}
            >
              <TwoColumnPrompt
                onPreview={() => {
                  setTwoColumnPreviewHtml(editor?.getHTML() ?? content)
                  dismissTwoColumnPrompt()
                }}
                onDismiss={dismissTwoColumnPrompt}
              />
            </div>
          )}
          {/* An opened file that reads like a known paper type — offer its format for suggestions */}
          {typeOffer && !twoColumnPromptOpen && (
            <div
              style={{
                position: 'fixed',
                bottom: '7.5rem',
                left: '50%',
                transform: 'translateX(-50%)',
                width: 'min(32rem, calc(100vw - 2rem))',
                zIndex: 40,
              }}
            >
              <DocumentTypePrompt
                typeLabel={typeOffer.typeLabel}
                presetName={ACADEMIC_PRESETS.find((p) => p.key === typeOffer.presetKey)?.name ?? typeOffer.typeLabel}
                onApply={() => void acceptTypeOffer()}
                onDismiss={dismissTypeOffer}
              />
            </div>
          )}
          {twoColumnPreviewHtml !== null && (
            <IeeePrintPreview html={twoColumnPreviewHtml} onClose={() => setTwoColumnPreviewHtml(null)} />
          )}

        </main>

        {/* Right panel — docked editor assistant with suggestions queue */}
        <EditorSidePanel
          open={rightPanelOpen}
          compact={isNarrow}
          activeTab={sidePanelTab}
          feedback={feedback}
          onToggle={() => setRightPanelOpen((open) => !open)}
          onTabChange={setSidePanelTab}
          editor={editor}
          documentId={id}
          documentTitle={title}
          documentContent={chatContent}
          currentHtml={content}
          historyTabId={activeTabId}
          shareToken={shareToken}
          findPages={findChangePages}
          loadCurrentHtml={isTabbed && id && docTabs ? () => {
            const live = liveEditorRef.current
            return bodyForExport({ kind: 'whole' }, {
              documentId: id,
              shareToken,
              tabs: docTabs,
              openTabId: contentTabRef.current,
              liveHtml: live && !live.isDestroyed ? live.getHTML() : latestContentRef.current,
            })
          } : undefined}
          locateInOtherTab={isTabbed ? locateInOtherTab : undefined}
          writingAssist={{
            activePreset: formattingPreset,
            citationStyleLabel: CITATION_STYLE_LABELS[assistantCitationStyle].split(/\s{2,}/).join(' '),
            onAddCitations: addCitationsFromAssistant,
            pendingPrompt: assistantPrompt,
            onPendingPromptConsumed: () => setAssistantPrompt(null),
            pendingAutoCaption: assistantAutoCaption,
            onPendingAutoCaptionConsumed: () => setAssistantAutoCaption(false),
          }}
          automations={{
            pageSetup: { pageSize, orientation, margins },
            applyPageSetup: applyPageSetupFromAssistant,
            pendingFixes: (only) =>
              pendingFixesFor(only).map((suggestion) => ({ key: suggestion.key, label: suggestion.label ?? formatSuggestionLabel(suggestion.format) })),
            applyFixes: applyFixesFromAssistant,
            references: () => ({ count: references.length, styleLabel: CITATION_STYLE_LABELS[citationStyle].split(/\s{2,}/).join(' ') }),
            insertBibliography: insertBibliographyFromAssistant,
            checkpoint: checkpointBeforeAssistant,
          }}
          scannerSuggestions={scannerSuggestions}
          activeScannerKey={scannerActive?.key ?? null}
          mlSuggestions={showSuggestions ? suggestions : []}
          grammarIssues={grammarIssues}
          grammarLoading={grammarCheck.loading}
          grammarError={grammarCheck.error}
          grammarCheckedAt={grammarCheck.lastCheckedAt}
          grammarPages={grammarPages}
          suggestionScope={suggestionScope}
          onSuggestionScopeChange={setSuggestionScope}
          currentPage={caretPage}
          onCheckGrammar={() => void grammarCheck.runCheck()}
          onOpenScanner={openScannerInDocument}
          onOpenMl={openMlInDocument}
          onOpenGrammar={openGrammarInDocument}
          review={suggestionReview}
          formattingEnabled={prefs.formattingSuggestions}
          grammarEnabled={prefs.grammarSuggestions}
          onFormattingEnabledChange={(value) => setEditorPreferences({ formattingSuggestions: value })}
          onGrammarEnabledChange={(value) => setEditorPreferences({ grammarSuggestions: value })}
          onFocusEditor={focusEditor}
          onOpenHelp={() => setHelpOpen(true)}
          readOnly={readOnly}
          onApplyPreset={readOnly ? undefined : (key) => { void handleApplyAcademicPreset(key) }}
          onInsertFromVersion={(html) => {
            const live = liveEditorRef.current
            if (!live || live.isDestroyed || !live.isEditable) return
            live.chain().focus().insertContent(html).run()
          }}
          onVersionRestored={(version) => {
            // The server already rebuilt the tabs of a restored version (or removed them, for one
            // taken before a split): load the document again rather than pushing one body in.
            if (isTabbed || version.content.includes('data-tab-break')) {
              void reloadDocument(false)
              return
            }
            // Push the restored snapshot back into both the editor and the
            // page state so the canvas reflects the restored history point.
            const snapshot = readFormatSnapshot(version.editor_prefs)
            latestTitleRef.current = version.title
            setTitle(version.title)
            setContentJson(version.content_json ?? null)
            setContent(version.content)
            handleContentChange(version.content, version.content_json ?? null)
            if (version.page_size) {
              latestPageSetupRef.current.pageSize = version.page_size
              setPageSize(version.page_size)
            }
            if (version.margins) {
              latestPageSetupRef.current.margins = version.margins
              setMargins(version.margins)
            }
            if (version.orientation) {
              latestPageSetupRef.current.orientation = version.orientation
              setOrientation(version.orientation)
            }
            latestHeaderRef.current = snapshot.header_content
            latestFooterRef.current = snapshot.footer_content
            setHeaderContent(snapshot.header_content)
            setFooterContent(snapshot.footer_content)
            latestHeaderSettingsRef.current = {
              showHeader: snapshot.show_header,
              showFooter: snapshot.show_footer,
              headerNumberFormat: snapshot.header_number_format,
              footerNumberFormat: snapshot.footer_number_format,
            }
            setShowHeader(snapshot.show_header)
            setShowFooter(snapshot.show_footer)
            setHeaderNumberFormat(snapshot.header_number_format)
            setFooterNumberFormat(snapshot.footer_number_format)
            latestFormatHistoryRef.current = snapshot.formatting_history
            setFormatHistory(snapshot.formatting_history)
            setFormattingPreset(snapshot.formatting_preset)
          }}
          toolsSection={
            <>
              <DocumentPartsPanel editor={editor} readOnly={readOnly} crossTab={isTabbed ? crossTabEntries : undefined} />


              <CitationAssistant
                editor={editor}
                citationStyle={citationStyle}
                onStyleChange={setCitationStyle}
                references={references}
                onReferencesChange={setReferences}
                onCitationNumbersChanged={remapCitationMarkers}
                onInsertBibliography={insertBibliography}
                onInsertCitation={(citationText: string) => {
                  if (editor) {
                    editor.chain().focus().insertContent(citationText).run()
                  }
                }}
              />
            </>
          }
        />
      </div>

      <HelpSheet open={helpOpen} onClose={() => setHelpOpen(false)} />
      <div role="status" aria-live="polite" className="sr-only">{announcement}</div>

      {shareOpen && id && (
        <ShareModal documentId={id} onClose={() => setShareOpen(false)} />
      )}

      <PersonalizationProfileModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
      />
    </div>
  )
}
