// Do not remove
// For some reason it give an error without the the line below
// ???
/// <reference types="vite/client" />

import type { JSONContent } from '@tiptap/core'
import { getDeviceToken } from '@/lib/deviceToken'
import type { WeeklyKind } from '@/lib/planFeatures'
import type { PageLayoutData } from '@/lib/pageLayout'
import type { GenreSignals } from '@/lib/genreSignals'
import { supabase } from '../lib/supabase'
import type { GrammarBlock } from '@/lib/grammarBlocks'
import { generateCitationKey, type CitationData, type CitationReference } from '@/lib/citationFormats'
import type { ComplianceReport } from '../components/ThesisChecklist'
import type { CouncilMatchVerdict } from '../components/editor/plagiarismTypes'
import {
  AdminApplicant,
  AdminDocumentRecord,
  AdminUserRecord,
  RoleName,
  SystemReport,
  VerifyApplicantBody,
  ReportTimeseries,
} from '../types/admin'
import type { ClassRubric, ClassRubricInfo, RubricScores, StoredRubric } from '@/lib/rubric'
import type { CaptionConfig } from '@/components/editor/captionNumbering'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000'

interface User {
  id: string
  email: string
  displayName?: string | null
  firstName?: string | null
  lastName?: string | null
  /** Link to the profile photo, or null when none is set. */
  avatarUrl?: string | null
  role?: RoleName
  verificationStatus?: 'pending' | 'approved' | 'rejected'
  requestedRole?: RoleName | null
  plan?: Plan
}

/** Subscription plan; paid plans are a mock checkout and last 30 days. */
export type Plan = 'free' | 'basic' | 'pro'

/** The signed-in user's mock subscription. */
export interface SubscriptionStatus {
  plan: Plan
  startedAt: string | null
  /** When the paid plan ends and the account returns to Free (null on Free). */
  expiresAt: string | null
  daysLeft: number
}

/** The plan, its limits and this week's usage (GET /billing/usage). */
export interface UsageSummary {
  plan: Plan
  expiresAt: string | null
  daysLeft: number
  weekStartsAt: string
  resetsAt: string
  weekly: Array<{ kind: WeeklyKind; used: number; limit: number | null }>
  documents: { used: number; limit: number | null }
  presets: { used: number; limit: number | null }
  limits: { documents: number | null; collaboratorsPerDocument: number | null; historyDays: number | null; savedPresets: number | null; storageMb: number; namedSnapshotsPerDocument: number | null }
  features: { snapshotInsert: boolean; driveSave: boolean; originalityFullReport: boolean; pdfWithoutFooter: boolean; originalityReportPdf: boolean }
}

/** A plan limit the server refused an action over (402), as the upgrade prompt shows it. */
export interface PlanLimitDetail {
  message: string
  code: 'plan_limit_reached' | 'plan_feature_locked'
  kind: string
  limit: number | null
  plan: Plan
  resetsAt?: string
}

export type PageNumberFormat = 'none' | 'number' | 'roman' | 'manuscript'

export type PageSizeKey = 'short' | 'long' | 'a4' | 'letter' | 'legal'

export type PageOrientation = 'portrait' | 'landscape'

export interface MarginValues {
  top: number
  bottom: number
  left: number
  right: number
}

export interface ReviewRecord {
  id: string
  user_id: string
  user_email: string | null
  message: string
  page_path: string | null
  image_urls: string[]
  user_agent: string | null
  created_at: string
}

/** The editor's own document (ProseMirror `editor.getJSON()`), stored beside the HTML (migration 037). */
export type EditorJson = JSONContent

/** Genre partition for personalization (migration 038); learning never crosses genres. */
export type DocumentGenre = 'ieee' | 'thesis' | 'memo' | 'general'

/** Whether a document's genre came from structural detection or a manual override. */
export type GenreSource = 'auto' | 'manual'

/** Result of genre detection or a manual override. */
export interface GenreResult {
  genre: DocumentGenre
  genreSource: GenreSource
  confidence?: number
  reasons?: string[]
}

export interface DocumentRecord {
  id: string
  user_id: string
  title: string
  content: string
  /** The editor's JSON of `content`, loaded in preference to it; null when the HTML was written without it. */
  content_json?: EditorJson | null
  /** Short, sanitized content prefix for grid previews (migration 026). */
  preview_snippet?: string
  header_content: string
  footer_content: string
  show_header: boolean
  show_footer: boolean
  header_number_format: PageNumberFormat
  footer_number_format: PageNumberFormat
  page_size: PageSizeKey
  margins: MarginValues
  orientation: PageOrientation
  formatting_history: unknown[]
  is_isolated: boolean
  formatting_preset: string | null
  /** Genre partition (migration 038); absent on databases without the migration. */
  genre?: DocumentGenre
  genre_source?: GenreSource
  /** Citation style and references saved with the document (migration 029). */
  citation_data?: CitationData | null
  /** Header/footer art, per-section headers and page numbering from an import (migration 032). */
  page_layout?: PageLayoutData | null
  /** The document's own caption settings; null follows its preset (migration 051). */
  caption_config?: CaptionConfig | null
  is_deleted: boolean
  deleted_at: string | null
  share_permission?: SharePermission
  share_token?: string | null
  share_expires_at?: string | null
  shared_by?: string
  /** Set on a "Shared with me" item the caller opened by link: it opens through that link (`?share=`). */
  link_token?: string
  /** When the caller last opened this document; set only on items of the "Recent" list. */
  last_opened_at?: string
  created_at: string
  updated_at: string
  /** Student's display name; present when listed in a class folder (professor view). */
  owner_display_name?: string | null
  /** Whether the current user can edit this document (server-computed). */
  can_edit?: boolean
  /** The document's tabs (without their bodies) when it is split into tabs; empty otherwise. */
  tabs?: DocumentTabSummary[]
}

export interface DocumentVersion {
  version_id: string
  document_id: string
  user_id: string
  content: string
  content_json?: EditorJson | null
  title: string
  word_count: number | null
  version_number: number | null
  page_size: PageSizeKey | null
  margins: MarginValues | null
  orientation: PageOrientation | null
  editor_prefs: Record<string, unknown> | null
  reason: string
  created_at: string
  /** A version of one tab of a tabbed document: the tab, and its title then. Null for a whole document. */
  tab_id?: string | null
  tab_title?: string | null
  /** On a shared document: who saved this version, and everyone who edited since the one before. */
  edited_by?: string | null
  edited_by_name?: string | null
  contributors?: string[] | null
  contributor_names?: Array<{ id: string; name: string }>
}

export interface FolderRecord {
  folder_id: string
  user_id: string
  name: string
  parent_id: string | null
  created_at: string
  updated_at: string
  folder_type?: FolderType
  class_code?: string | null
  academic_term?: string | null
  /** A student's folder from a deleted class: the class it came from ("Capstone Writing (CS-201)"). */
  source_class_name?: string | null
  /** Private code students type to join the class; only sent to the class owner. */
  join_code?: string | null
  submission_count?: number
  enrolled_count?: number
}

/** A folder is either the owner's private workspace or a shared class folder. */
export type FolderType = 'personal' | 'class'

/** Course details accepted when creating a class folder. */
export interface CreateFolderOptions {
  folderType: FolderType
  classCode?: string
  academicTerm?: string
}

/** One enrolled student in a class folder roster. */
export interface ClassEnrollmentRecord {
  folder_id: string
  student_id: string
  enrolled_at: string
  email: string | null
  display_name: string | null
}

export interface BehaviorEventPayload {
  text?: string
  format?: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  fontSize?: number | null
  textAlign?: string
}

export interface BehaviorEvent {
  action: string
  timestamp: string
  documentId: string
  blockId?: string
  payload?: BehaviorEventPayload
  /** Characters affected by composition events (type/paste/backspace). */
  char_count?: number
  /** Document position where a composition event happened. */
  position?: number
  /** Document size at event time, for position normalisation. */
  doc_size?: number
  /** A document split into tabs: the tab the event happened in (position and doc_size are within it). */
  tab_id?: string
}

export interface BehaviorSummaryLatestEvent extends BehaviorEvent {
  userId?: string
}

export interface BehaviorSummaryResponse {
  documentId: string
  totalEvents: number
  formatActions: Record<string, number>
  chatPreviewAccepted: Record<string, number>
  chatPreviewRejected: Record<string, number>
  latestEvents: BehaviorSummaryLatestEvent[]
}

export interface PredictionResponse {
  predicted_format: string
  confidence: number
  feature_values: Record<string, number>
  lstm_adjusted?: boolean
  isolation_mode?: 'baseline' | 'isolated' | 'hybrid'
}

interface LoginResponse {
  user: User
  session: { access_token: string; refresh_token: string }
  message: string
}

interface GoogleSyncResponse {
  user: User
  role: RoleName
  verificationStatus: 'pending' | 'approved' | 'rejected'
  requestedRole?: RoleName | null
  plan?: Plan
  message: string
}

/** Signed-in user's own storage usage vs their account quota. */
export interface StorageSummary {
  usedBytes: number
  /** Quota in bytes (Pro raises user/student/professor accounts to 350 MB; null if uncapped). */
  quotaBytes: number | null
  role: RoleName
  plan?: Plan
}

/** The signed-in user's live role and verification status. */
export interface RoleStatusResponse {
  role: RoleName
  verificationStatus: 'pending' | 'approved' | 'rejected'
  requestedRole?: RoleName | null
  plan?: Plan
  /** Names from Auth metadata (Google's given/family name until confirmed). */
  firstName?: string | null
  lastName?: string | null
  displayName?: string | null
}

/** The signed-in user's latest application and the administrator's decision on it. */
export interface ApplicationStatusResponse {
  requestedRole: string | null
  verificationStatus: 'pending' | 'approved' | 'rejected'
  decisionNote: string | null
  decidedAt: string | null
}

interface RegisterResponse {
  user: User
  message: string
  /** True when the new account must confirm its email with a code before signing in. */
  confirmationRequired?: boolean
  email?: string
}

interface UpdateDocumentRequest {
  title?: string
  content?: string
  /** Only with `content`: the editor's JSON of the same state. */
  content_json?: EditorJson | null
  header_content?: string
  footer_content?: string
  show_header?: boolean
  show_footer?: boolean
  header_number_format?: PageNumberFormat
  footer_number_format?: PageNumberFormat
  page_size?: PageSizeKey
  margins?: MarginValues
  orientation?: PageOrientation
  formatting_history?: string[]
  is_isolated?: boolean
  formatting_preset?: string | null
  citation_data?: CitationData
  page_layout?: PageLayoutData | null
  /** The document's own caption settings; null follows its preset (migration 051). */
  caption_config?: CaptionConfig | null
}

// ── Three-tier formatting control system types ──────────────────────────────

export interface TriggerCondition {
  maxWords?: number
  minWords?: number
  maxChars?: number
  standaloneLine?: boolean
  startsWith?: string
  contains?: string
}

export interface FormatRule {
  condition: TriggerCondition
  format: string
  priority: number
}

export interface FormatPreset {
  id: string
  key: string
  name: string
  description: string
  rules: FormatRule[]
  is_system: boolean
}

/**
 * A standard blueprint forked by the current user. Forking never edits the
 * standard preset in place, so the second customisation of one blueprint
 * produces a new "... (Custom v3)" rather than overwriting v2.
 */
export interface UserPreset {
  preset_id: string
  user_id: string
  key: string
  base_key: string
  name: string
  description: string
  rules: FormatRule[]
  version: number
  /** The look read from an uploaded document; null for a plain fork. */
  blueprint?: PresetBlueprint | null
  created_at: string
  updated_at: string
}

/** One heading level's look in a preset read from a document. */
export interface PresetBlueprintHeading {
  textAlign: 'left' | 'center' | 'right'
  fontSize: string
  fontWeight: 400 | 700
  fontStyle?: 'normal' | 'italic'
  textTransform: 'uppercase' | 'capitalize' | 'none'
}

/** A preset's look, read from a document the user uploaded (mirrors the server's presetBlueprintSchema). */
export interface PresetBlueprint {
  version: 1
  pageSize: 'short' | 'long' | 'a4' | 'letter' | 'legal'
  orientation: 'portrait' | 'landscape'
  margins: { top: number; bottom: number; left: number; right: number }
  fontFamily: string
  baseFontSize: string
  lineHeight: number
  firstLineIndent: string
  bodyAlign: 'left' | 'center' | 'right' | 'justify'
  headings: { level1: PresetBlueprintHeading; level2: PresetBlueprintHeading; level3: PresetBlueprintHeading }
  pageNumbers?: PageNumberFormat
  sections: Array<{ level: number; text: string }>
}

/** A preset as shared between users (.idocpreset file). */
export interface SharedPresetFile {
  format: 'intellidocs-preset'
  name: string
  description?: string
  baseKey: string
  blueprint: PresetBlueprint
}

/** `?shareToken=…` for a document opened through a share link, else nothing. */
function shareQuery(shareToken?: string | null): string {
  return shareToken ? `?shareToken=${encodeURIComponent(shareToken)}` : ''
}

/** A tab's page numbering; null continues the previous tab's numbers. */
export interface TabNumbering {
  format: 'none' | 'roman' | 'arabic'
  restart: boolean
  start: number
  hideFirst: boolean
}

/** A heading or caption of a tab, with the page (within the tab) it is on. */
export interface TabOutlineItem {
  kind?: 'heading' | 'figure' | 'table'
  level: number
  text: string
  page: number
}

/** One tab of a document split into tabs (migration 048), without its body. */
export interface DocumentTabSummary {
  tab_id: string
  title: string
  position: number
  page_count: number
  word_count: number
  numbering: TabNumbering | null
  caption_counts: Record<string, unknown> | null
  outline: TabOutlineItem[] | null
  updated_at: string
}

/** One tab with its body. */
export interface DocumentTab extends DocumentTabSummary {
  document_id: string
  content: string
  content_json: EditorJson | null
}

/** Payload for forking a standard blueprint into a personal preset. */
export interface CreateUserPresetRequest {
  baseKey: string
  name?: string
  description?: string
  rules?: FormatRule[]
  /** Read the new version's look (headings, page setup) from this document. */
  documentId?: string
}

export interface FormatBinding {
  id: string
  user_id: string
  trigger_condition: TriggerCondition
  format_to_apply: string
  priority: number
  created_at: string
}

export interface TierCheckResponse {
  /** `genre_preset` is the document genre's base preset, used when the genre has no personal data. */
  tier: 'binding' | 'preset' | 'ml' | 'learned' | 'genre_preset' | 'none'
  /** Genre partition the answer was resolved in; never another genre's data. */
  genre?: DocumentGenre
  format?: string
  confidence?: number
  reason?: string
  feature_values?: Record<string, number>
  /** Present on learned-tier responses — reproduces the user's own format. */
  bold?: boolean
  italic?: boolean
  underline?: boolean
  fontSize?: number | null
  textAlign?: string
  snippet?: string
}

/** Result of inferring a document's academic archetype from its opening text. */
export interface InferredStructureResponse {
  type: 'academic_thesis' | 'ieee_manuscript' | 'apa_manuscript' | 'unknown'
  typeLabel: string
  presetKey: string | null
  matchedMarkers: string[]
}

export type ProfileScope = 'formatting' | 'grammar' | 'both'

/** A portable .idocprofile format binding (no ownership/timestamps). */
export interface PortableFormatBinding {
  trigger_condition: TriggerCondition
  format_to_apply: string
  priority: number
}

/** Portable personalization bundle exchanged as an .idocprofile file. */
export interface IdocProfile {
  version: string
  creator_email?: string
  exported_at?: string
  scope: ProfileScope
  formatting?: { custom_bindings: PortableFormatBinding[] }
  grammar_spelling?: { custom_dictionary: string[]; ignored_patterns: string[] }
}

export interface ProfileImportResult {
  message: string
  added_bindings: number
  skipped_bindings: number
  added_words: number
  added_patterns: number
}

export interface DocumentShare {
  share_id: string
  document_id: string
  owner_id: string
  shared_with: string | null
  pending_email: string | null
  permission: SharePermission
  shared_at: string
  /** The collaborator's email (an account's, or the pending invite's) for the owner's list. */
  collaborator_email?: string | null
  collaborator_display_name?: string | null
}

export interface DocumentShareLink {
  share_token: string | null
  share_permission: SharePermission
  share_expires_at: string | null
  /** Short code (stored as 8 characters) that opens the document like the link does; null when unavailable. */
  share_code?: string | null
}

/** What joining a document with a share code did. */
export interface JoinCodeResult {
  documentId: string
  title: string
  permission: SharePermission
  /** True when the caller already had access, so nothing new was added. */
  alreadyShared: boolean
}

export type SharePermission = 'view' | 'comment' | 'edit'

export interface GrammarIssue {
  type: string
  original: string
  suggestion: string
  explanation: string
}

export interface GrammarCheckResponse {
  score: number
  status: string
  message: string
  issues: GrammarIssue[]
}

export interface SpellingIssue {
  word: string
  suggestion: string | null
  /** Candidate corrections the spell checker considers plausible. */
  suggestions?: string[]
  type: string
}

export interface SpellCheckResponse {
  issues: SpellingIssue[]
  count: number
  message: string
}

export interface AIChatHistoryMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface RejectedFormattingPreview {
  format: string
  reason?: string
  rejectedAt?: string
}

/** Kinds of block a bulk chat request can name (mirrors the server's BLOCK_CATEGORIES). */
export type AIChatBlockCategory =
  | 'headings'
  | 'h1Headings'
  | 'h2Headings'
  | 'h3Headings'
  | 'sections'
  | 'paragraphs'
  | 'chapters'
  | 'questions'
  | 'lists'
  | 'bulletLists'
  | 'numberedLists'
  | 'tables'
  | 'captions'
  | 'quotes'

/** One kind of block, everything except one kind (`except:headings`), or the whole document. */
export type AIChatTargetCategory = AIChatBlockCategory | `except:${AIChatBlockCategory}` | 'all'

/** How a chat target is meant; 'heading' is a section's title line only. */
export type AIChatTargetMode = 'literal' | 'heading' | 'section' | 'title'

/** Styling beyond marks and headings (server: parseFormattingIntent StyleChange). */
export interface AIChatStyleChange {
  /** Line height as a multiple (2 = double spacing). */
  lineSpacing: number | null
  /** First-line indent in inches. */
  firstLineIndentIn: number | null
  fontFamily: string | null
  textCase: 'upper' | 'title' | null
  /** Relative font size change in points (+2 "bigger", -2 "smaller"). */
  fontSizeStep?: number | null
}

/** One change of a multi-change chat preview (server: splitFormattingOperations). */
export interface AIChatFormattingOperation {
  formats: string[]
  fontSize: number | null
  normalize: boolean
  scope: 'selection' | 'all'
  target: string | null
  targetMode: AIChatTargetMode | null
  targetCategory: AIChatTargetCategory
  /** A block picked by position (1-based, -1 = last) and/or a page. */
  targetIndex?: number | null
  targetPage?: number | 'current' | null
  style: AIChatStyleChange
  /** The change in words, e.g. "Make every chapter heading bold and centered". */
  summary: string
}

export interface AIChatPreview {
  format: string
  label: string
  confidence: number
  reason?: string
  /** Every requested format (e.g. ["bold", "italic"] for "make everything bold italic"). */
  formats?: string[]
  /** Document scope: current selection or the whole document. */
  scope?: 'selection' | 'all'
  /** Explicit font size in points, e.g. "font size 20". */
  fontSize?: number | null
  /** Chapter/section reference like "chapter 1" the change should target without highlighting. */
  target?: string | null
  /** How the target is meant: literal words, a section's title line, a whole section, or the document title. */
  targetMode?: AIChatTargetMode | null
  /** Block category a bulk request targets: headings, section headings, paragraphs, chapter headings, or all. */
  targetCategory?: AIChatTargetCategory | null
  targetIndex?: number | null
  targetPage?: number | 'current' | null
  /** True when the change clears existing formatting (revert to normal). */
  normalize?: boolean
  /** Several independent changes from one request, applied together; the fields above describe the first. */
  operations?: AIChatFormattingOperation[]
  /** Line spacing, first-line indent, font family and letter case. */
  style?: AIChatStyleChange | null
  /** For format `preset`: the academic preset key to apply (e.g. "apa_7th"). */
  presetKey?: string | null
  /** Genre whose learned habits a `learned` preview carries. */
  genre?: string
  /** For format `learned`: the user's habits in this document's genre, for the editor to match. */
  learned?: LearnedFormattingRule[]
}

/** One learned formatting habit ("apply my usual formatting"); server: buildLearnedFormattingPlan. */
export interface LearnedFormattingRule {
  /** Normalized text (lowercase, single spaces) the habit was learned on. */
  key: string
  snippet: string
  formats: string[]
  fontSize: number | null
  count: number
  confidence: number
}

/** Snapshot of the last shown preview, sent back so follow-ups resolve to it. */
export interface AIChatPreviewMeta {
  format?: string
  formats?: string[]
  scope?: 'selection' | 'all'
  fontSize?: number | null
  target?: string | null
  targetMode?: AIChatTargetMode | null
  targetCategory?: AIChatTargetCategory | null
  targetIndex?: number | null
  targetPage?: number | 'current' | null
  normalize?: boolean
  style?: AIChatStyleChange | null
  operations?: AIChatFormattingOperation[]
}

/** Accept/reject counts for one group of suggestions; the rate is a whole percent or null with no data. */
export interface LearningBucket {
  total: number
  accepted: number
  acceptRate: number | null
}

/** The user's suggestion accept rates (server: summarizeLearning). */
export interface LearningSummary {
  overall: LearningBucket
  byType: Record<string, LearningBucket>
  weekly: Array<LearningBucket & { weekStart: string }>
}

export interface AIChatResponse {
  reply: string
  provider: string
  model: string
  mode?: 'chat' | 'preview' | 'structure' | 'citations' | 'refine' | 'captions' | 'automation' | 'clarify'
  /** 'ai': no fixed rule recognised the request; the AI picked the change (still only a card). */
  routedBy?: 'ai'
  /** For an AI-picked change: reported back when it is applied or rejected. */
  routeId?: string
  /** mode 'clarify': two or three readings of the request, each a ready card. */
  clarify?: AIClarify
  preview?: AIChatPreview | null
  /** mode 'captions': which kinds to auto-caption; the editor finds what has no caption. */
  captionKinds?: Array<'figure' | 'table'>
  /** mode 'automation': what the editor will run when the card is applied. */
  automation?: AIAutomation
  /** Sections of the document an AI answer was based on; present only for AI answers. */
  sources?: Array<{ title: string }>
  /** mode 'structure': the user's notes organised into a section. */
  structured?: AIStructuredSection
  /** mode 'citations': real papers from Crossref / Semantic Scholar. */
  papers?: AIGroundedPaper[]
  citationQuery?: string
  /** mode 'refine': suggested edits to the user's own text. */
  refinement?: AIToneRefinement
}

/** One rhetorical move of an organised section, listing the user's own points under it. */
export interface AIOutlineMove {
  name: string
  purpose: string
  notes: string[]
}

/** The user's notes organised into formal paragraphs (server: orchestrateSectionDraft). */
export interface AIStructuredSection {
  sectionTitle: string
  outline: AIOutlineMove[]
  paragraphs: string[]
  warnings: string[]
}

/** A published paper found by literature search; never written by the model. */
export interface AIGroundedPaper {
  type: 'journal' | 'book' | 'conference' | 'website' | 'thesis' | 'report' | 'other'
  authors: string[]
  title: string
  year: number
  venue?: string
  volume?: string
  issue?: string
  pages?: string
  doi?: string
  url?: string
  publisher?: string
  source: 'crossref' | 'semanticscholar'
  abstract?: string
  citationCount?: number
}

export type AIToneCategory = 'hedging' | 'cohesion' | 'conciseness' | 'vocabulary'

export interface AIToneEdit {
  original: string
  refined: string
  reason: string
  ruleCategory: AIToneCategory
}

export interface AIToneRefinement {
  edits: AIToneEdit[]
  notices: Array<{ category: 'acronym'; term: string; message: string }>
  sourceText: string
}

export type MCPToolName =
  | 'getDocumentContent'
  | 'applyFormatting'
  | 'applyBulkFormatting'
  | 'getUserProfile'
  | 'predictNextFormat'
  | 'getBehaviorSummary'
  | 'explainSuggestion'
  | 'structureUserSection'
  | 'searchLiteratureAndCite'
  | 'refineAcademicStyle'
  | 'formatBlocks'
  | 'applyPreset'
  | 'applyUsualFormatting'
  | 'fixFormattingSuggestions'
  | 'setPageSetup'
  | 'autoCaption'
  | 'renumberCaptions'
  | 'insertBibliography'

/** Which of the automatic formatting suggestions an automation applies. */
export type AISuggestionGroup = 'all' | 'figures' | 'captions' | 'blankLines' | 'headings'

/** An automation the editor runs once the user applies its card. */
export type AIAutomation =
  | { action: 'renumberCaptions' }
  | { action: 'fixSuggestions'; only: AISuggestionGroup }
  | { action: 'pageSetup'; pageSize?: PageSizeKey; orientation?: PageOrientation; margins?: Partial<MarginValues> }
  | { action: 'bibliography' }

/** A card the assistant can show: an /ai/chat reply without the provider details. */
export type AIAssistantCard = Omit<AIChatResponse, 'provider' | 'model'>

/** "Which did you mean?": each option is the card that reading would show. */
export interface AIClarify {
  question: string
  options: Array<{ label: string; card: AIAssistantCard }>
}

export interface MCPToolCall { 
  tool: MCPToolName
  args: Record<string, unknown>
}

export interface MCPToolListResponse { 
  tools: Array<{ name: MCPToolName; description: string; effect: 'reads' | 'suggests' | 'plans'; params: string }>
}

export interface DriveFile {
  id: string
  name: string
  mimeType?: string
  modifiedTime: string
  iconLink: string
  /** Size in bytes as a string, absent for native Google Workspace files. */
  size?: string
}

/** Lifecycle of a large-file Drive import. done and failed are terminal. */
export type ImportJobState =
  | 'queued'
  | 'downloading'
  | 'converting'
  | 'done'
  | 'failed'

export interface ImportJob {
  id: string
  source: 'drive' | 'local'
  fileId: string
  fileName: string
  /** 0-100. The server clamps the download phase at 99. */
  progress: number
  state: ImportJobState
  title: string
  /** Converted document HTML; empty until the job reaches done. */
  html: string
  error: string
  /** Id of the document the server created; empty until the job is done. */
  documentId: string
  /** True while the server waits for a sleeping converter to wake up. */
  waking?: boolean
  createdAt: number
  updatedAt: number
}

export interface DocumentComment {
  comment_id: string
  document_id: string
  user_id: string
  highlighted_text: string | null
  comment: string
  created_at: string
  /** The commenter's name (read from their account). */
  author_name?: string | null
}

export interface DocumentReview {
  review_id: string
  document_id: string
  reviewer_id: string
  student_id: string
  grade: number | null
  status: 'pending' | 'under_review' | 'graded' | 'returned'
  notes: string | null
  reviewed_at: string
  /** The criteria it was graded with and a score each; null for a grade given without a rubric. */
  rubric?: StoredRubric | null
  /** The grader's name (read from their account). */
  reviewer_name?: string | null
}

/** A student's grade on one of their submissions in a class (nulls: not graded yet). */
export interface StudentClassGrade {
  document_id: string
  title: string
  grade: number | null
  status: DocumentReview['status'] | null
  reviewed_at: string | null
}

/** A submission's professor feedback, as its student sees it. */
export interface DocumentFeedback {
  review: DocumentReview | null
  comments: DocumentComment[]
}

/** Whether a scan compares inside one class or across all of a professor's classes. */
export type PlagiarismScope = 'local' | 'global'

/** Which of the professor's classes a global comparison covers (empty = all). */
export interface GlobalScopeFilters {
  academicTerms?: string[]
  classCodes?: string[]
  /** False: only classes of the scanned class's term. */
  includePastTerms?: boolean
}

/** A student taking part in the class similarity comparison. */
export interface ClassSimilarityStudent {
  studentId: string
  studentName: string
  /** Document ids this student submitted to the folder. */
  documentIds: string[]
  /** Set for students from the professor's other classes (global view only). */
  className?: string
}

/** Highest passage similarity found between two students' submissions. */
export interface ClassSimilarityPair {
  studentAId: string
  studentBId: string
  /** Percentage (0–100) of the strongest flagged passage between the pair. */
  similarity: number
}

/** Everything the professor similarity matrix needs for one class folder. */
export interface ClassSimilarityMatrix {
  students: ClassSimilarityStudent[]
  pairs: ClassSimilarityPair[]
}

/** One passage that overlaps with another of the student's own documents. */
export interface OriginalityPassage {
  paragraph_index: number
  text: string
  similarity: number
  match_type: string
  peer_document_id: string
  peer_title: string
  peer_excerpt: string
}

/** Result of the student originality self-check. */
export interface OriginalityResult {
  overlap_percent: number
  passages: OriginalityPassage[]
  /** How many of the person's other documents were compared; 0 means there was nothing to compare with. */
  compared_documents?: number
}

/** Where a published text comes from. */
export type WebSourceKind = 'wikipedia' | 'arxiv' | 'openalex' | 'crossref' | 'semanticscholar' | 'web'

/** One paragraph of the document that shares text with a published source. */
export interface WebOriginalityPassage {
  paragraph_index: number
  text: string
  /** Share of the paragraph found in the source, 0-100. */
  similarity: number
  match_type: 'verbatim' | 'partial' | 'paraphrased'
  source_url: string
  source_title: string
  source_kind: WebSourceKind
  /** The matching stretch of the source as written there. */
  source_excerpt: string
}

/** What happened with one place that was searched online. */
export interface WebProviderReport {
  name: string
  kind: WebSourceKind
  status: 'searched' | 'not_configured' | 'failed'
  message?: string
}

export interface WebCheckOptions {
  scope?: 'all' | 'chapter' | 'pages'
  chapterTitle?: string
  pageStart?: number
  pageEnd?: number
}

export type WebCheckJobStatus = 'running' | 'completed' | 'failed'

export interface WebCheckJobRecord {
  jobId: string
  documentId: string
  status: WebCheckJobStatus
  scopeLabel: string
  result?: WebOriginalityResult
  error?: string
  startedAt: string
  updatedAt: string
}

/** Result of checking a document against the web and scholarly sources. */
export interface WebOriginalityResult {
  overlap_percent: number
  passages: WebOriginalityPassage[]
  providers: WebProviderReport[]
  /** The texts the document was compared with. */
  sources: { url: string; title: string; kind: WebSourceKind; matched: boolean }[]
  /** How many passages of the document were searched for. */
  queries: number
  truncated: boolean
  note?: string
  /** True when the plan shows the score only (the full report with sources is a Pro feature). */
  report_locked?: boolean
}

/** One judge's answer on a passage, so the student sees which model said what. */
export interface OriginalityJudgeAnswer {
  judge: string
  provider: string
  model: string
  verdict: string
}

/** The AI council's review of one overlapping passage. */
export interface OriginalityPassageReview {
  paragraph_index: number
  text: string
  peer_document_id: string | null
  peer_title: string | null
  similarity: number
  verdict: 'original' | 'paraphrased' | 'reused' | 'inconclusive'
  confidence: number
  reasoning: string
  judges: OriginalityJudgeAnswer[]
}

/** Result of asking the AI judges to review the flagged passages. */
export interface OriginalityReview {
  reviews: OriginalityPassageReview[]
  activeJudges: number
}

/** A persisted plagiarism scan row. */
export interface PlagiarismScanRecord {
  scan_id: string
  document_id: string
  user_id: string
  folder_id: string | null
  overall_originality_score: number
  peer_similarity_score: number
  external_similarity_score: number
  active_judges_count: number
  quorum_reached: boolean
  council_transcript: unknown
  scan_status: string
  scope?: PlagiarismScope
  created_at: string
  updated_at: string
}

/** A persisted flagged-passage match row. */
export interface PlagiarismMatchRecord {
  match_id: string
  scan_id: string
  paragraph_index: number
  char_start: number
  char_end: number
  matched_document_id: string | null
  matched_student_id: string | null
  matched_folder_id?: string | null
  similarity_score: number
  match_type: string
  match_severity: string
  source_excerpt: string | null
  target_excerpt: string | null
  timeline_verdict: string | null
  flagged_text: string
  council_verdict: CouncilMatchVerdict | null
  created_at: string
}

/** One scan plus its matches, as returned to the inspection modal. */
export interface PlagiarismScanDetail {
  scan: PlagiarismScanRecord
  matches: PlagiarismMatchRecord[]
  documentTitle: string
}

export interface NotificationRecord {
  notification_id: string
  user_id: string
  type: string
  title: string
  message: string
  read: boolean
  metadata: Record<string, unknown>
  created_at: string
}

function getAuthToken(): string | null {
  return localStorage.getItem('authToken')
}

/** Small sleep helper used between fetch retries. */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Remove all persisted auth tokens and user data (used on final 401 only). */
function clearAuthSession(): void {
  localStorage.removeItem('authToken')
  localStorage.removeItem('authRefreshToken')
  localStorage.removeItem('authUser')
}

/** Singleton refresh promise so concurrent 401s share one Supabase refresh. */
let sessionRefreshPromise: Promise<boolean> | null = null

/**
 * Attempt to refresh the Supabase session using the stored refresh token.
 * Persists the rotated access (and refresh) token if the refresh succeeds.
 * Exported for the collaboration socket, which carries the token in its URL.
 */
export async function recoverAuthSession(): Promise<boolean> {
  if (sessionRefreshPromise) return sessionRefreshPromise

  sessionRefreshPromise = (async () => {
    const accessToken = localStorage.getItem('authToken')
    const refreshToken = localStorage.getItem('authRefreshToken')
    if (!accessToken || !refreshToken) return false

    try {
      const { data, error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      })
      const session = data.session
      if (error || !session) return false
      localStorage.setItem('authToken', session.access_token)
      if (session.refresh_token) {
        localStorage.setItem('authRefreshToken', session.refresh_token)
      }
      return true
    } catch {
      return false
    }
  })().finally(() => {
    sessionRefreshPromise = null
  })

  return sessionRefreshPromise
}

/** The remembered-device header, when this browser is remembered. */
function deviceHeader(): Record<string, string> {
  const deviceToken = getDeviceToken()
  return deviceToken ? { 'X-Device-Token': deviceToken } : {}
}

/** Answer of starting the email-code step of a sign-in. */
export interface LoginCodeStart {
  required: boolean
  sentTo?: string
  resendIn?: number
}

/** A remembered device listed in Settings. */
export interface TrustedDeviceRecord {
  id: string
  label: string
  created_at: string
  last_used_at: string
  expires_at: string
}

/** POST to a public auth route (no session), returning its JSON or throwing its error message. */
async function postPublic<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new Error('Network error: unable to reach the server.')
  })
  const data = (await response.json().catch(() => ({}))) as T & { error?: string }
  if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}: Request failed`)
  return data
}

/** POST to a login-code route with an explicit token (the session is not stored until the step passes). */
async function postLoginCode<T>(path: string, accessToken: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/auth/login-code/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}`, ...deviceHeader() },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new Error('Network error: unable to reach the server.')
  })
  const data = (await response.json().catch(() => ({}))) as T & { error?: string }
  if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}: Request failed`)
  return data
}

async function fetchAPI<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const isSafeMethod = !options?.method || options.method === 'GET' || options.method === 'HEAD'

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const token = getAuthToken()
    const response: Response = await fetch(`${API_BASE_URL}/${endpoint}`, {
      ...options,
      headers: {
        ...options?.headers,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...deviceHeader(),
      },
    }).catch(async (): Promise<Response> => {
      // Network-level failure (e.g. server mid-restart). Retry for safe methods.
      if (isSafeMethod && attempt < 2) {
        await delay(attempt === 0 ? 300 : 1000)
        return fetch(`${API_BASE_URL}/${endpoint}`, {
          ...options,
          headers: {
            ...options?.headers,
            ...(getAuthToken() ? { Authorization: `Bearer ${getAuthToken()}` } : {}),
            ...deviceHeader(),
          },
        })
      }
      throw new Error('Network error: unable to reach the server.')
    })

    if (response.status === 204) {
      return null as T
    }

    if (response.ok) {
      return response.json() as Promise<T>
    }

    const rawBody: string = await response.text().catch(() => '')

    let errorMessage = `HTTP ${response.status}: Request failed`
    let errorCode: string | undefined
    try {
      const parsed = JSON.parse(rawBody) as { error?: unknown; code?: unknown }
      if (typeof parsed.error === 'string') errorMessage = parsed.error
      if (typeof parsed.code === 'string') errorCode = parsed.code
    } catch {
      /* body is not JSON (e.g. proxy HTML error page) */
    }

    // TEMP DIAGNOSTIC: identify the source of repeated 500s on first login.
    if (response.status >= 500) {
      console.error('[api:diag]', endpoint, 'status=', response.status, 'body=', rawBody.slice(0, 300))
    }

    if (response.status === 401) {
      // A sign-in that skipped the email code cannot be fixed by refreshing: sign in again.
      if (attempt === 0 && errorCode !== 'login_code_required' && (await recoverAuthSession())) {
        continue // tokens rotated, retry with the new Authorization header
      }
      clearAuthSession()
      window.dispatchEvent(new CustomEvent('auth:unauthorized', { detail: { status: 401, message: errorMessage } }))
      const err = new Error(errorMessage) as Error & { status?: number }
      err.status = 401
      throw err
    }

    // Over a plan limit: the app-wide upgrade prompt explains it and offers the plans.
    if (response.status === 402) {
      let detail: PlanLimitDetail = { message: errorMessage, code: 'plan_limit_reached', kind: 'unknown', limit: null, plan: 'free' }
      try {
        const parsed = JSON.parse(rawBody) as Partial<PlanLimitDetail> & { error?: string }
        detail = { ...detail, ...parsed, message: parsed.error ?? errorMessage }
      } catch {
        /* keep the defaults */
      }
      window.dispatchEvent(new CustomEvent<PlanLimitDetail>('plan:limit', { detail }))
      const err = new Error(errorMessage) as Error & { status?: number; planLimit?: PlanLimitDetail }
      err.status = 402
      err.planLimit = detail
      throw err
    }

    if (response.status === 403) {
      window.dispatchEvent(new CustomEvent('auth:forbidden', { detail: { status: 403, message: errorMessage } }))
    }

    // Transient server-side failure (e.g. Express/tsx warm-up or Supabase hiccup).
    if (response.status >= 500 && isSafeMethod && attempt < 2) {
      await delay(attempt === 0 ? 300 : 1000)
      continue
    }

    // The server's error code and body travel with the error, e.g. login's `account_unconfirmed`.
    const err = new Error(errorMessage) as Error & { status?: number; code?: string; data?: unknown }
    err.status = response.status
    err.code = errorCode
    try { err.data = JSON.parse(rawBody) } catch { /* not JSON */ }
    throw err
  }

  const err = new Error('Request failed after retries') as Error & { status?: number }
  err.status = 502
  throw err
}

export const api = {
  health: async (): Promise<{ status: string; message: string }> => {
    return fetchAPI<{ status: string; message: string }>('health')
  },

  /**
   * Wake the checking service ahead of the first grammar request. The readiness probe pings
   * it, so a sleeping free-tier host starts up while the document loads. The answer is ignored.
   */
  warmServices: async (): Promise<void> => {
    try {
      await fetch(`${API_BASE_URL}/health/ready`)
    } catch {
      // Warming is best effort; the real request reports any problem.
    }
  },

  /** Mock Pro subscription (demo flow: no payment details are ever sent). */
  billing: {
    get: async (): Promise<SubscriptionStatus> => fetchAPI<SubscriptionStatus>('billing'),
    checkout: async (plan: 'basic' | 'pro'): Promise<SubscriptionStatus> =>
      fetchAPI<SubscriptionStatus>('billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      }),
    cancel: async (): Promise<SubscriptionStatus> => fetchAPI<SubscriptionStatus>('billing/cancel', { method: 'POST' }),
    usage: async (): Promise<UsageSummary> => fetchAPI<UsageSummary>('billing/usage'),
  },

  /**
   * Weekly allowances spent by editor-side actions. Resolves with the new usage, or rejects with
   * status 402 (and the app-wide upgrade prompt opens) when the plan's limit would be passed.
   */
  usage: {
    consume: async (kind: 'suggestion_applied' | 'ieee_convert' | 'preset_share', count = 1): Promise<UsageSummary> =>
      fetchAPI<UsageSummary>(`usage/${kind}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count }),
      }),
  },

  auth: {
    /** Confirm a new email sign-up with the code it was sent (no session yet). */
    confirmAccount: (email: string, code: string): Promise<{ confirmed: boolean; deviceToken: string | null }> =>
      postPublic('auth/confirm-account', { email, code }),
    /** Send the sign-up confirmation code again. */
    resendConfirmation: (email: string): Promise<{ sent: boolean; resendIn: number }> =>
      postPublic('auth/confirm-account/resend', { email }),
    /** The emailed-code step of a sign-in on a device that is not remembered. */
    loginCode: {
      start: (accessToken: string, resend = false): Promise<LoginCodeStart> =>
        postLoginCode<LoginCodeStart>('start', accessToken, { resend }),
      verify: (accessToken: string, code: string, rememberDevice: boolean): Promise<{ verified: boolean; deviceToken: string | null }> =>
        postLoginCode('verify', accessToken, { code, rememberDevice }),
    },
    /** Devices that skip the sign-in code. */
    devices: {
      list: async (): Promise<TrustedDeviceRecord[]> => (await fetchAPI<{ devices: TrustedDeviceRecord[] }>('auth/devices')).devices,
      forget: (id?: string): Promise<null> => fetchAPI<null>(id ? `auth/devices/${id}` : 'auth/devices', { method: 'DELETE' }),
    },
    login: async (email: string, password: string): Promise<LoginResponse> => {
      return fetchAPI<LoginResponse>('auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
    },
    register: async (email: string, password: string, firstName: string, lastName: string): Promise<RegisterResponse> => {
      return fetchAPI<RegisterResponse>('auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, first_name: firstName, last_name: lastName }),
      })
    },
    /** The caller's application state and any admin decision note. */
    applicationStatus: async (): Promise<ApplicationStatusResponse> => {
      return fetchAPI<ApplicationStatusResponse>('auth/application-status')
    },
    /** Submit a faculty verification application; the role changes only once an administrator approves it. */
    applyProfessor: async (payload: {
      college: string
      department: string
      institutionalEmail: string
      facultyId: string
      reason: string
      facultyIdImage?: File | null
    }): Promise<{ message: string; status: string }> => {
      if (payload.facultyIdImage) {
        const formData = new FormData()
        formData.append('college', payload.college)
        formData.append('department', payload.department)
        formData.append('institutionalEmail', payload.institutionalEmail)
        formData.append('facultyId', payload.facultyId)
        formData.append('reason', payload.reason)
        formData.append('facultyIdImage', payload.facultyIdImage)
        return fetchAPI<{ message: string; status: string }>('auth/apply-professor', {
          method: 'POST',
          body: formData,
        })
      }
      return fetchAPI<{ message: string; status: string }>('auth/apply-professor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          college: payload.college,
          department: payload.department,
          institutionalEmail: payload.institutionalEmail,
          facultyId: payload.facultyId,
          reason: payload.reason,
        }),
      })
    },
    /** Submit a student status application with optional study load upload. */
    applyStudent: async (payload: {
      studentId: string
      college: string
      degreeProgram: string
      studyLoad?: File | null
    } | FormData): Promise<{ message: string; status: string; autoApproved?: boolean }> => {
      if (payload instanceof FormData) {
        return fetchAPI<{ message: string; status: string; autoApproved?: boolean }>('auth/apply-student', {
          method: 'POST',
          body: payload,
        })
      }
      const formData = new FormData()
      formData.append('studentId', payload.studentId)
      formData.append('college', payload.college)
      formData.append('degreeProgram', payload.degreeProgram)
      if (payload.studyLoad) {
        formData.append('studyLoad', payload.studyLoad)
      }
      return fetchAPI<{ message: string; status: string; autoApproved?: boolean }>('auth/apply-student', {
        method: 'POST',
        body: formData,
      })
    },
    /** Called after Google OAuth redirect to sync profile with Express backend. */
    googleSync: async (accessToken: string): Promise<GoogleSyncResponse> => {
      return fetchAPI<GoogleSyncResponse>('auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken }),
      })
    },
    /** Update the signed-in user's first and last name (stored in Auth metadata). */
    updateProfile: async (names: { firstName: string; lastName: string }): Promise<{ user: User; message: string }> => {
      return fetchAPI<{ user: User; message: string }>('auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ first_name: names.firstName, last_name: names.lastName }),
      })
    },
    /** Upload a new profile photo (PNG, JPG or WebP up to 2 MB); resolves with its link. */
    uploadAvatar: async (file: File): Promise<{ avatarUrl: string; message: string }> => {
      const formData = new FormData()
      formData.append('avatar', file)
      return fetchAPI<{ avatarUrl: string; message: string }>('auth/profile/avatar', { method: 'POST', body: formData })
    },
    /** Remove the profile photo. */
    removeAvatar: async (): Promise<{ avatarUrl: null; message: string }> => {
      return fetchAPI<{ avatarUrl: null; message: string }>('auth/profile/avatar', { method: 'DELETE' })
    },
    /** Change the password. Password accounts must send the current one. */
    changePassword: async (newPassword: string, currentPassword?: string): Promise<{ message: string }> => {
      return fetchAPI<{ message: string }>('auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
    },
    /** Permanently delete the account; the email must be retyped to confirm. */
    deleteAccount: async (confirmEmail: string): Promise<null> => {
      return fetchAPI<null>('auth/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmEmail }),
      })
    },
    /** Return the signed-in user's storage usage vs their account quota. */
    storage: async (): Promise<StorageSummary> => {
      return fetchAPI<StorageSummary>('auth/storage')
    },
    /**
     * Return the signed-in user's current role and verification status, read
     * fresh from the server so an administrator approval is picked up without
     * requiring a new sign-in.
     */
    me: async (): Promise<RoleStatusResponse> => {
      return fetchAPI<RoleStatusResponse>('auth/me')
    },
  },

  documents: {
    /** The professor's grade, rubric and comments on a submission (its owner or reviewing professor only). */
    getFeedback: async (documentId: string): Promise<DocumentFeedback> => {
      return fetchAPI<DocumentFeedback>(`documents/${documentId}/feedback`)
    },
    /** The rubric a submission is graded with: its class's own, else the default (its owner or reviewing professor). */
    getRubric: async (documentId: string): Promise<ClassRubricInfo> => {
      return fetchAPI<ClassRubricInfo>(`documents/${documentId}/rubric`)
    },
    list: async (): Promise<DocumentRecord[]> => {
      return fetchAPI<DocumentRecord[]>('documents')
    },
    shared: async (): Promise<DocumentRecord[]> => {
      return fetchAPI<DocumentRecord[]>('documents/shared')
    },
    trash: async (): Promise<DocumentRecord[]> => {
      return fetchAPI<DocumentRecord[]>('documents/trash')
    },
    /** Add the document behind a short share code to "Shared with me". */
    joinWithCode: async (code: string): Promise<JoinCodeResult> => {
      return fetchAPI<JoinCodeResult>('documents/join-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      })
    },
    /** Documents opened in the last 7 days, most recently opened first. */
    recent: async (): Promise<DocumentRecord[]> => {
      return fetchAPI<DocumentRecord[]>('documents/recent')
    },
    /** Tell the server this document was just opened (feeds "Recent"). Never throws: it is best effort. */
    markOpened: async (id: string): Promise<void> => {
      try {
        await fetchAPI<null>(`documents/${id}/opened`, { method: 'POST' })
      } catch {
        /* Recent is a convenience; failing to record an open must not disturb the editor. */
      }
    },
    share: async (documentId: string, email: string, permission: SharePermission): Promise<DocumentShare> => {
      return fetchAPI<DocumentShare>(`documents/${documentId}/shares`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, permission }),
      })
    },
    listShares: async (documentId: string): Promise<DocumentShare[]> => {
      return fetchAPI<DocumentShare[]>(`documents/${documentId}/shares`)
    },
    updateShare: async (documentId: string, shareId: string, permission: SharePermission): Promise<DocumentShare> => {
      return fetchAPI<DocumentShare>(`documents/${documentId}/shares/${shareId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permission }),
      })
    },
    removeShare: async (documentId: string, shareId: string): Promise<null> => {
      return fetchAPI<null>(`documents/${documentId}/shares/${shareId}`, {
        method: 'DELETE',
      })
    },
    getShareLink: async (documentId: string): Promise<DocumentShareLink> => {
      return fetchAPI<DocumentShareLink>(`documents/${documentId}/share-link`)
    },
    createShareLink: async (documentId: string, permission: SharePermission, expiresAt: string | null = null): Promise<DocumentShareLink> => {
      return fetchAPI<DocumentShareLink>(`documents/${documentId}/share-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permission, expiresAt }),
      })
    },
    /** Generate a new short code. An existing link is kept; without one a link is created too. */
    generateShareCode: async (documentId: string, permission: SharePermission, expiresAt: string | null = null): Promise<DocumentShareLink> => {
      return fetchAPI<DocumentShareLink>(`documents/${documentId}/share-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permission, expiresAt }),
      })
    },
    updateShareLink: async (documentId: string, permission: SharePermission, expiresAt: string | null = null): Promise<DocumentShareLink> => {
      return fetchAPI<DocumentShareLink>(`documents/${documentId}/share-link`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permission, expiresAt }),
      })
    },
    revokeShareLink: async (documentId: string): Promise<null> => {
      return fetchAPI<null>(`documents/${documentId}/share-link`, {
        method: 'DELETE',
      })
    },
    trashDoc: async (id: string): Promise<null> => {
      return fetchAPI<null>(`documents/${id}/trash`, {
        method: 'POST',
      })
    },
    restore: async (id: string): Promise<null> => {
      return fetchAPI<null>(`documents/${id}/restore`, {
        method: 'POST',
      })
    },
    deletePermanent: async (id: string): Promise<null> => {
      return fetchAPI<null>(`documents/${id}/permanent`, {
        method: 'DELETE',
      })
    },
    get: async (id: string, shareToken?: string): Promise<DocumentRecord> => {
      const suffix = shareToken ? `?shareToken=${encodeURIComponent(shareToken)}` : ''
      return fetchAPI<DocumentRecord>(`documents/${id}${suffix}`)
    },
    create: async (
      title: string,
      options?: { content?: string; formatting_preset?: string; unique_title?: boolean }
    ): Promise<DocumentRecord> => {
      return fetchAPI<DocumentRecord>('documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, ...options }),
      })
    },
    update: async (id: string, data: UpdateDocumentRequest, shareToken?: string): Promise<DocumentRecord> => {
      const suffix = shareToken ? `?shareToken=${encodeURIComponent(shareToken)}` : ''
      return fetchAPI<DocumentRecord>(`documents/${id}${suffix}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
    },
    delete: async (id: string): Promise<null> => {
      return fetchAPI<null>(`documents/${id}`, {
        method: 'DELETE',
      })
    },
    /** Classify the document's genre from its structure (stored only while in auto mode). */
    detectGenre: async (id: string, signals: GenreSignals): Promise<GenreResult> => {
      return fetchAPI<GenreResult>(`documents/${id}/genre/detect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signals }),
      })
    },
    /** Override the document's genre, or pass null to return it to auto-detection. */
    setGenre: async (id: string, genre: DocumentGenre | null): Promise<GenreResult> => {
      return fetchAPI<GenreResult>(`documents/${id}/genre`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ genre }),
      })
    },
    /** Toggle the is_isolated flag on a document. */
    toggleIsolation: async (id: string, isIsolated: boolean): Promise<DocumentRecord> => {
      return fetchAPI<DocumentRecord>(`documents/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_isolated: isIsolated }),
      })
    },
    /** The caller's own pinned documents (the "Pinned" view), most recently pinned first. */
    pinned: async (): Promise<DocumentRecord[]> => {
      return fetchAPI<DocumentRecord[]>('documents/pinned')
    },
    /** Pin a document for the caller only: their own, or one shared with them. */
    pin: async (id: string): Promise<null> => {
      return fetchAPI<null>(`documents/${id}/pin`, { method: 'POST' })
    },
    /** Remove the caller's pin (other people's pins stay). */
    unpin: async (id: string): Promise<null> => {
      return fetchAPI<null>(`documents/${id}/pin`, { method: 'DELETE' })
    },
    /**
     * The version history, newest first, without each version's text (content is ''): see `version`.
     * The owner and editors may read it; a collaborator who joined by link passes the link's token.
     */
    versions: async (id: string, tabId?: string | null, shareToken?: string | null): Promise<DocumentVersion[]> => {
      const query = new URLSearchParams()
      if (tabId) query.set('tab', tabId)
      if (shareToken) query.set('shareToken', shareToken)
      const suffix = query.toString() ? `?${query.toString()}` : ''
      return fetchAPI<DocumentVersion[]>(`documents/${id}/versions${suffix}`)
    },
    /** One version with its text, for comparing or restoring it. */
    version: async (id: string, versionId: string, shareToken?: string | null): Promise<DocumentVersion> => {
      return fetchAPI<DocumentVersion>(`documents/${id}/versions/${encodeURIComponent(versionId)}${shareQuery(shareToken)}`)
    },
    /** Restore a specific version snapshot, returning the restored document. */
    /** Save the document (or one tab) as a named version now, e.g. before the assistant changes it. */
    checkpoint: async (id: string, reason: string, tabId?: string | null, shareToken?: string | null): Promise<void> => {
      await fetchAPI<{ ok: boolean }>(`documents/${id}/versions${shareQuery(shareToken)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tabId ? { reason, tabId } : { reason }),
      })
    },
    restoreVersion: async (id: string, versionId: string, shareToken?: string | null): Promise<DocumentRecord> => {
      return fetchAPI<DocumentRecord>(`documents/${id}/versions/${versionId}/restore${shareQuery(shareToken)}`, {
        method: 'POST',
      })
    },
    /** Tabs of a document split into tabs (migration 048). */
    tabs: {
      list: async (id: string, shareToken?: string | null): Promise<DocumentTabSummary[]> =>
        (await fetchAPI<{ tabs: DocumentTabSummary[] }>(`documents/${id}/tabs${shareQuery(shareToken)}`)).tabs,
      get: async (id: string, tabId: string, shareToken?: string | null): Promise<DocumentTab> =>
        fetchAPI<DocumentTab>(`documents/${id}/tabs/${tabId}${shareQuery(shareToken)}`),
      /**
       * The whole body of a document split into tabs, every tab's HTML in order (the same text the
       * server checks); null when the document has no tabs, so its own content is the body.
       */
      wholeBody: async (id: string, shareToken?: string | null): Promise<string | null> => {
        const tabs = await api.documents.tabs.list(id, shareToken)
        if (tabs.length === 0) return null
        const ordered = [...tabs].sort((a, b) => a.position - b.position)
        const bodies = await Promise.all(ordered.map((tab) => api.documents.tabs.get(id, tab.tab_id, shareToken)))
        return bodies.map((tab) => tab.content ?? '').join('')
      },
      save: async (
        id: string,
        tabId: string,
        body: {
          content: string
          content_json?: EditorJson | null
          page_count?: number
          caption_counts?: Record<string, unknown> | null
          outline?: TabOutlineItem[] | null
        },
        shareToken?: string | null,
      ): Promise<DocumentTabSummary> =>
        fetchAPI<DocumentTabSummary>(`documents/${id}/tabs/${tabId}${shareQuery(shareToken)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
      /** Split into tabs: the body with a tab marker before each tab. */
      split: async (id: string, body: { content: string; content_json: EditorJson | null }): Promise<DocumentTabSummary[]> =>
        (
          await fetchAPI<{ tabs: DocumentTabSummary[] }>(`documents/${id}/tabs/split`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
        ).tabs,
      merge: async (id: string): Promise<void> => {
        await fetchAPI<{ tabs: [] }>(`documents/${id}/tabs/merge`, { method: 'POST' })
      },
      add: async (id: string, title: string, afterTabId?: string): Promise<DocumentTabSummary> =>
        fetchAPI<DocumentTabSummary>(`documents/${id}/tabs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, afterTabId }),
        }),
      update: async (
        id: string,
        tabId: string,
        changes: {
          title?: string
          position?: number
          numbering?: TabNumbering | null
          page_count?: number
          outline?: TabOutlineItem[] | null
          caption_counts?: Record<string, unknown> | null
        },
      ): Promise<DocumentTabSummary[]> =>
        (
          await fetchAPI<{ tabs: DocumentTabSummary[] }>(`documents/${id}/tabs/${tabId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(changes),
          })
        ).tabs,
      remove: async (id: string, tabId: string): Promise<DocumentTabSummary[]> =>
        (await fetchAPI<{ tabs: DocumentTabSummary[] }>(`documents/${id}/tabs/${tabId}`, { method: 'DELETE' })).tabs,
    },
    /** Import a file and wait for the created document (used by the editor's own import). */
    import: async (file: File, signal?: AbortSignal): Promise<DocumentRecord> => {
      const formData = new FormData()
      formData.append('file', file)
      // Do NOT set Content-Type — browser sets the multipart boundary automatically
      return fetchAPI<DocumentRecord>('documents/import?sync=1', {
        method: 'POST',
        body: formData,
        signal,
      })
    },
    /** Hand a file to the server's background import queue; resolves once it is accepted. */
    queueImport: async (file: File, signal?: AbortSignal): Promise<{ jobId: string }> => {
      const formData = new FormData()
      formData.append('file', file)
      return fetchAPI<{ jobId: string }>('documents/import', {
        method: 'POST',
        body: formData,
        signal,
      })
    },
    /** Cancel an unfinished background import (the server drops whatever it already made). */
    cancelImportJob: async (jobId: string): Promise<void> => {
      await fetchAPI<unknown>(`documents/imports/${jobId}`, { method: 'DELETE' })
    },
    /** Fetch one background import job. */
    getImportJob: async (jobId: string): Promise<ImportJob> => {
      return fetchAPI<ImportJob>(`documents/imports/${jobId}`)
    },
    /** List the caller's recent background import jobs, newest first. */
    listImportJobs: async (): Promise<ImportJob[]> => {
      const res = await fetchAPI<{ jobs: ImportJob[] }>('documents/imports')
      return res.jobs
    },
    /** Upload an editor image to storage and return its public URL. */
    uploadImage: async (file: File, documentId?: string | null): Promise<string> => {
      const formData = new FormData()
      formData.append('image', file)
      // The open document: the picture is stored as its (counted toward storage, removed with it).
      if (documentId) formData.append('documentId', documentId)
      // Do NOT set Content-Type — browser sets the multipart boundary automatically
      const response = await fetchAPI<{ url: string }>('documents/images', {
        method: 'POST',
        body: formData,
      })
      return response.url
    },
  },

  reviews: {
    /** Local development only: every review, newest first, with the sender's email. */
    list: async (): Promise<ReviewRecord[]> => fetchAPI<ReviewRecord[]>('dev/reviews'),
    /** Send a tester review: text, the current page path and up to 5 screenshots. */
    submit: async (message: string, pagePath: string, images: File[]): Promise<{ id: string }> => {
      const formData = new FormData()
      formData.append('message', message)
      formData.append('pagePath', pagePath)
      images.forEach((image) => formData.append('images', image))
      // Do NOT set Content-Type — browser sets the multipart boundary automatically
      return fetchAPI<{ id: string }>('reviews', { method: 'POST', body: formData })
    },
  },

  behavior: {
    log: async (event: BehaviorEvent): Promise<{ status: string }> => {
      return fetchAPI<{ status: string }>('behavior/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(event),
      })
    },
    summary: async (documentId: string): Promise<BehaviorSummaryResponse> => {
      return fetchAPI<BehaviorSummaryResponse>(`behavior/summary/${documentId}`)
    },
  },

  formatting: {
    /** List all available Tier 1 presets. */
    listPresets: async (): Promise<FormatPreset[]> => {
      const response = await fetchAPI<{ presets: FormatPreset[] }>('formatting/presets')
      return response.presets
    },
    /** Assign a preset profile to a document. */
    setDocumentPreset: async (documentId: string, preset: string): Promise<{ message: string }> => {
      return fetchAPI<{ message: string }>(`formatting/documents/${documentId}/preset`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preset }),
      })
    },
    /** List the current user's forked blueprint versions. */
    listUserPresets: async (): Promise<UserPreset[]> => {
      const response = await fetchAPI<{ presets: UserPreset[] }>('formatting/user-presets')
      return response.presets
    },
    /** Fork a standard blueprint into a new personal version. */
    createUserPreset: async (request: CreateUserPresetRequest): Promise<UserPreset> => {
      return fetchAPI<UserPreset>('formatting/user-presets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      })
    },
    /** Delete one of the current user's forked blueprint versions. */
    deleteUserPreset: async (presetId: string): Promise<void> => {
      await fetchAPI<null>(`formatting/user-presets/${presetId}`, { method: 'DELETE' })
    },
    /** Make a preset from a .docx or .pdf already in the user's format. */
    createUserPresetFromFile: async (file: File, name?: string): Promise<UserPreset> => {
      const formData = new FormData()
      formData.append('file', file)
      if (name) formData.append('name', name)
      return fetchAPI<UserPreset>('formatting/user-presets/from-file', { method: 'POST', body: formData })
    },
    /** Add a preset someone shared (.idocpreset) to the current user's presets. */
    importUserPreset: async (shared: SharedPresetFile): Promise<UserPreset> => {
      return fetchAPI<UserPreset>('formatting/user-presets/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(shared),
      })
    },
    /** List the current user's custom Tier 2 bindings. */
    listBindings: async (): Promise<FormatBinding[]> => {
      const response = await fetchAPI<{ bindings: FormatBinding[] }>('formatting/bindings')
      return response.bindings
    },
    /** Create a custom formatting binding. */
    createBinding: async (triggerCondition: TriggerCondition, formatToApply: string, priority: number): Promise<FormatBinding> => {
      return fetchAPI<FormatBinding>('formatting/bindings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trigger_condition: triggerCondition,
          format_to_apply: formatToApply,
          priority,
        }),
      })
    },
    /** Update a custom formatting binding. */
    updateBinding: async (id: string, triggerCondition: TriggerCondition, formatToApply: string, priority: number): Promise<FormatBinding> => {
      return fetchAPI<FormatBinding>(`formatting/bindings/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trigger_condition: triggerCondition,
          format_to_apply: formatToApply,
          priority,
        }),
      })
    },
    /** Delete a custom formatting binding. */
    deleteBinding: async (id: string): Promise<null> => {
      return fetchAPI<null>(`formatting/bindings/${id}`, {
        method: 'DELETE',
      })
    },
    /** Run the three-tier check: binding -> preset -> ML fallback. */
    tierCheck: async (text: string, documentId: string): Promise<TierCheckResponse> => {
      return fetchAPI<TierCheckResponse>('formatting/tier-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, documentId }),
      })
    },
    /** Infer the academic archetype of a document's opening text. */
    inferStructure: async (text: string): Promise<InferredStructureResponse> => {
      return fetchAPI<InferredStructureResponse>('formatting/infer-structure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
    },
  },

  profile: {
    /** Download the current user's .idocprofile bundle for a scope. */
    export: async (scope: ProfileScope = 'both'): Promise<IdocProfile> => {
      return fetchAPI<IdocProfile>(`profile/export?scope=${scope}`)
    },
    /** The editor preferences saved on the account (null when none were saved). */
    getEditorPreferences: async (): Promise<{ preferences: Record<string, unknown> | null }> => {
      return fetchAPI<{ preferences: Record<string, unknown> | null }>('profile/editor-preferences')
    },
    /** Save the editor preferences on the account. */
    saveEditorPreferences: async (preferences: Record<string, unknown>): Promise<void> => {
      await fetchAPI<unknown>('profile/editor-preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(preferences),
      })
    },
    /** Everything the account holds (profile, documents, folders, preferences) as one object. */
    exportData: async (): Promise<unknown> => {
      return fetchAPI<unknown>('profile/export-data')
    },
    /** Import and merge an .idocprofile bundle into the current user's profile. */
    import: async (profile: IdocProfile): Promise<ProfileImportResult> => {
      return fetchAPI<ProfileImportResult>('profile/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      })
    },
  },

  predictions: {
    predict: async (
      text: string,
      userId?: string,
      isolationMode?: 'baseline' | 'isolated' | 'hybrid'
    ): Promise<PredictionResponse> => {
      return fetchAPI<PredictionResponse>('predictions/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, user_id: userId, isolationMode }),
      })
    },
    grammarCheck: async (input: string | GrammarBlock[]): Promise<GrammarCheckResponse> => {
      return fetchAPI<GrammarCheckResponse>('predictions/grammar-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(typeof input === 'string' ? { text: input } : { blocks: input }),
      })
    },
    spellCheck: async (input: string | GrammarBlock[]): Promise<SpellCheckResponse> => {
      return fetchAPI<SpellCheckResponse>('predictions/spelling-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(typeof input === 'string' ? { text: input } : { blocks: input }),
      })
    },
  },

  ai: {
    chat: async (
      message: string,
      documentId?: string,
      documentTitle?: string,
      documentContent?: string,
      history?: AIChatHistoryMessage[],
      rejectedFormattingPreviews?: RejectedFormattingPreview[],
      lastPreview?: AIChatPreviewMeta | null,
      selectionText?: string
    ): Promise<AIChatResponse> => {
      return fetchAPI<AIChatResponse>('ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          documentId,
          documentTitle,
          documentContent,
          history,
          rejectedFormattingPreviews,
          lastPreview,
          selectionText: selectionText ? selectionText.slice(0, 6000) : undefined,
        }),
      })
    },
    /** How often the user accepts suggestions: overall, by kind and week by week. */
    learningStats: async (): Promise<LearningSummary> => {
      return fetchAPI<LearningSummary>('ai/feedback/stats')
    },
    /** Log structured user feedback (acceptance or rejection) for an AI formatting prediction. */
    /** Applied or rejected: a change the AI fallback chose (its routeId), so the route is kept or asked afresh. */
    routeFeedback: async (routeId: string, applied: boolean): Promise<void> => {
      await fetchAPI<void>('ai/route-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routeId, applied }),
      })
    },
    logFeedback: async (payload: {
      documentId?: string
      predictionType: 'format_prompt' | 'suggestion_panel' | 'chat_preview'
      predictedFormat: string
      confidence?: number
      accepted: boolean
      /** The block the suggestion was for, and on a rejection the format it kept. */
      blockText?: string
      keptFormat?: string
    }): Promise<{ status: string; message: string }> => {
      return fetchAPI<{ status: string; message: string }>('ai/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
    },

  },

  mcp: {
    listTools: async (): Promise<MCPToolListResponse> => {
      return fetchAPI<MCPToolListResponse>('mcp/tools')
    },
    callTool: async <T>(
      tool: MCPToolName,
      args: Record<string, unknown>
    ): Promise<T> => {
      return fetchAPI<T>('mcp/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool, args }),
      })
    },
  },

  folders: {
    list: async (): Promise<FolderRecord[]> => {
      return fetchAPI<FolderRecord[]>('folders')
    },
    create: async (name: string, options?: CreateFolderOptions): Promise<FolderRecord> => {
      return fetchAPI<FolderRecord>('folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          folderType: options?.folderType ?? 'personal',
          classCode: options?.classCode,
          academicTerm: options?.academicTerm,
        }),
      })
    },
    rename: async (id: string, name: string): Promise<FolderRecord> => {
      return fetchAPI<FolderRecord>(`folders/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      })
    },
    delete: async (id: string): Promise<null> => {
      return fetchAPI<null>(`folders/${id}`, {
        method: 'DELETE',
      })
    },
    /** Folders directly inside a folder (in a class, a student gets only their own workspace and submissions). */
    children: async (id: string): Promise<FolderRecord[]> => {
      return fetchAPI<FolderRecord[]>(`folders/${id}/children`)
    },
    documents: async (id: string): Promise<DocumentRecord[]> => {
      return fetchAPI<DocumentRecord[]>(`folders/${id}/documents`)
    },
    addDocument: async (folderId: string, documentId: string): Promise<{ status: string }> => {
      return fetchAPI<{ status: string }>(`folders/${folderId}/documents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId }),
      })
    },
    /** Join a class with its private code; also creates the student's workspace folder. */
    join: async (code: string): Promise<{ classFolder: FolderRecord; alreadyEnrolled: boolean }> => {
      return fetchAPI<{ classFolder: FolderRecord; alreadyEnrolled: boolean }>('folders/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      })
    },
    /** Replace a class folder's join code (owner only). */
    regenerateJoinCode: async (folderId: string): Promise<FolderRecord> => {
      return fetchAPI<FolderRecord>(`folders/${folderId}/join-code`, { method: 'POST' })
    },
    /** A class's grading rubric (its professor and enrolled students). */
    rubric: async (folderId: string): Promise<ClassRubricInfo> => {
      return fetchAPI<ClassRubricInfo>(`folders/${folderId}/rubric`)
    },
    /** Replace a class's grading rubric (the class's professor only); its points must add up to 100. */
    saveRubric: async (folderId: string, rubric: ClassRubric): Promise<ClassRubricInfo> => {
      return fetchAPI<ClassRubricInfo>(`folders/${folderId}/rubric`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rubric),
      })
    },
    /** The signed-in student's grades on their submissions in a class. */
    myGrades: async (folderId: string): Promise<StudentClassGrade[]> => {
      return fetchAPI<StudentClassGrade[]>(`folders/${folderId}/my-grades`)
    },
    roster: async (folderId: string): Promise<ClassEnrollmentRecord[]> => {
      return fetchAPI<ClassEnrollmentRecord[]>(`folders/${folderId}/enrollments`)
    },
    enroll: async (folderId: string, email: string): Promise<ClassEnrollmentRecord> => {
      return fetchAPI<ClassEnrollmentRecord>(`folders/${folderId}/enrollments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
    },
    unenroll: async (folderId: string, studentId: string): Promise<null> => {
      return fetchAPI<null>(`folders/${folderId}/enrollments/${studentId}`, {
        method: 'DELETE',
      })
    },
  },

  drive: {
    /** Save a document to Google Drive as a Google Doc (Basic and Pro); later saves update the same file. */
    saveDocument: async (documentId: string): Promise<{ fileId: string; webViewLink: string | null; created: boolean; savedAt: string }> =>
      fetchAPI(`drive/save/${documentId}`, { method: 'POST' }),
    /** Drive consent URL; `loginHint` opens Google on that account instead of an account chooser. */
    getAuthUrl: async (loginHint?: string): Promise<{ url: string }> => {
      const query = loginHint ? `?${new URLSearchParams({ loginHint }).toString()}` : ''
      return fetchAPI<{ url: string }>(`drive/auth-url${query}`)
    },
    status: async (): Promise<{ connected: boolean }> => {
      return fetchAPI<{ connected: boolean }>('drive/status')
    },
    disconnect: async (): Promise<{ message: string }> => {
      return fetchAPI<{ message: string }>('drive/disconnect', {
        method: 'DELETE',
      })
    },
    /**
     * Link the Google provider token from a Google sign-in session to this
     * account. The server scopes the token to the authenticated user, so a token
     * can never be attached to another account.
     */
    linkProvider: async (
      providerToken: string,
      providerRefreshToken?: string
    ): Promise<{ connected: boolean; linked: boolean; message: string }> => {
      return fetchAPI<{ connected: boolean; linked: boolean; message: string }>(
        'drive/link-provider',
        {
          method: 'POST',
          body: JSON.stringify({ providerToken, providerRefreshToken }),
        }
      )
    },
    /** Token and keys for Google's file picker, which replaces listing the whole Drive. */
    pickerConfig: async (): Promise<{ accessToken: string; apiKey: string; appId: string }> => {
      return fetchAPI<{ accessToken: string; apiKey: string; appId: string }>('drive/picker-config')
    },
    /**
     * Import a Drive file. Small files resolve with the converted HTML; files
     * over the server's 15MB threshold resolve with a jobId instead, which the
     * caller must poll via getImport.
     */
    exportFile: async (
      fileId: string
    ): Promise<{ title: string; html: string } | { jobId: string; state: string; fileName: string; size: number }> => {
      return fetchAPI<{ title: string; html: string } | { jobId: string; state: string; fileName: string; size: number }>(
        `drive/files/${fileId}/export`
      )
    },
    /** Poll an async large-file import. Terminal states are done and failed. */
    getImport: async (jobId: string): Promise<ImportJob> => {
      return fetchAPI<ImportJob>(`drive/imports/${jobId}`)
    },
    /** List recent import jobs so a reloaded page can re-attach to one. */
    listImports: async (): Promise<{ jobs: ImportJob[] }> => {
      return fetchAPI<{ jobs: ImportJob[] }>('drive/imports')
    },
  },

  professor: {
    addComment: async (documentId: string, comment: string, highlightedText?: string): Promise<DocumentComment> => {
      return fetchAPI<DocumentComment>('professor/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId, comment, highlightedText }),
      })
    },
    getComments: async (documentId: string): Promise<DocumentComment[]> => {
      return fetchAPI<DocumentComment[]>(`professor/documents/${documentId}/comments`)
    },
    submitGrade: async (documentId: string, studentId: string, grade: number, notes?: string, rubric?: RubricScores): Promise<DocumentReview> => {
      return fetchAPI<DocumentReview>('professor/grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId, studentId, grade, notes, rubric }),
      })
    },
    getReview: async (documentId: string): Promise<DocumentReview | null> => {
      return fetchAPI<DocumentReview | null>(`professor/documents/${documentId}/review`)
    },
    /** Run the hybrid compliance audit for a document against a template. */
    auditCompliance: async (payload: {
      documentId: string
      mandatoryHeadings: string[]
      referenceStyle: 'apa' | 'ieee'
      requiredMarginInches: number
      referencesRequired: boolean
    }): Promise<ComplianceReport> => {
      return fetchAPI<ComplianceReport>('professor/audit/compliance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
    },
    /** Class similarity matrix for one of the professor's class folders. */
    folderSimilarity: async (
      folderId: string,
      scope: PlagiarismScope = 'local',
      filters?: GlobalScopeFilters
    ): Promise<ClassSimilarityMatrix> => {
      const params = new URLSearchParams({ scope })
      if (scope === 'global' && filters) {
        if (filters.academicTerms?.length) params.set('terms', filters.academicTerms.join(','))
        if (filters.classCodes?.length) params.set('classCodes', filters.classCodes.join(','))
        if (filters.includePastTerms === false) params.set('includePast', 'false')
      }
      return fetchAPI<ClassSimilarityMatrix>(`professor/folders/${folderId}/similarity?${params.toString()}`)
    },
  },

  citations: {
    /** Find a reference from a DOI, a link or words from its title. */
    lookup: async (query: string): Promise<CitationReference> => {
      const found = await fetchAPI<Omit<CitationReference, 'id'>>('citations/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      })
      return { ...found, id: generateCitationKey(found) }
    },
  },

  plagiarism: {
    /**
     * Start a council scan of one submission in a class folder. Answers at once with the scan
     * `running`; the judges deliberate on the server: read it with getScan until it is done.
     */
    runScan: async (
      folderId: string,
      documentId: string,
      scope: PlagiarismScope = 'local',
      filters?: GlobalScopeFilters
    ): Promise<PlagiarismScanDetail> => {
      return fetchAPI<PlagiarismScanDetail>('plagiarism/scans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId, folderId, scope, ...(scope === 'global' && filters ? { filters } : {}) }),
      })
    },
    /** Compare a document with the student's own other documents (nothing stored). */
    selfCheck: async (documentId: string): Promise<OriginalityResult> => {
      return fetchAPI<OriginalityResult>('plagiarism/self-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId }),
      })
    },
    /** Search Wikipedia, scholarly sources and (when set up) the web for text copied into a document (nothing stored). */
    webCheck: async (documentId: string, options?: WebCheckOptions): Promise<WebOriginalityResult> => {
      return fetchAPI<WebOriginalityResult>('plagiarism/web-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId, ...options }),
      })
    },
    /** Start an async online originality check and return its job handle right away so users can leave the page. */
    startWebCheck: async (documentId: string, options?: WebCheckOptions): Promise<WebCheckJobRecord> => {
      return fetchAPI<WebCheckJobRecord>('plagiarism/web-check/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId, ...options }),
      })
    },
    /** Poll the status (and completed result) of an async web originality check. */
    getWebCheckJob: async (jobId: string): Promise<WebCheckJobRecord> => {
      return fetchAPI<WebCheckJobRecord>(`plagiarism/web-check/${jobId}`)
    },
    /** Read the latest tracked async web originality check for a document, or null when none exists. */
    getLatestWebCheck: async (documentId: string): Promise<WebCheckJobRecord | null> => {
      const res = await fetchAPI<{ job: WebCheckJobRecord | null }>(`plagiarism/web-check/document/${documentId}`)
      return res.job
    },
    /** Ask the AI judges to review this document's overlapping passages (nothing stored). */
    selfCheckReview: async (documentId: string): Promise<OriginalityReview> => {
      return fetchAPI<OriginalityReview>('plagiarism/self-check/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId }),
      })
    },
    /** Fetch one scan with its flagged matches. */
    getScan: async (scanId: string): Promise<PlagiarismScanDetail> => {
      return fetchAPI<PlagiarismScanDetail>(`plagiarism/scans/${scanId}`)
    },
    /** List the scans recorded for a class folder, newest first. */
    listFolderScans: async (folderId: string): Promise<PlagiarismScanRecord[]> => {
      return fetchAPI<PlagiarismScanRecord[]>(`plagiarism/folders/${folderId}/scans`)
    },
  },

  notifications: {
    list: async (): Promise<NotificationRecord[]> => {
      return fetchAPI<NotificationRecord[]>('notifications')
    },
    markAsRead: async (notificationId: string): Promise<NotificationRecord> => {
      return fetchAPI<NotificationRecord>(`notifications/${notificationId}/read`, {
        method: 'PUT',
      })
    },
  },

  admin: {
    getPendingApplicants: async (): Promise<AdminApplicant[]> => {
      return fetchAPI<AdminApplicant[]>('admin/applicants/pending')
    },
    verifyApplicant: async (userId: string, body: VerifyApplicantBody): Promise<{ message: string; newRole: RoleName | null }> => {
      return fetchAPI<{ message: string; newRole: RoleName | null }>(`admin/applicants/${userId}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
    },
    getAllUsers: async (): Promise<AdminUserRecord[]> => {
      return fetchAPI<AdminUserRecord[]>('admin/users')
    },
    updateUserRole: async (userId: string, roleId: number): Promise<{ message: string; newRole: string }> => {
      return fetchAPI<{ message: string; newRole: string }>(`admin/users/${userId}/role`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roleId }),
      })
    },
    getSystemReports: async (): Promise<SystemReport> => {
      return fetchAPI<SystemReport>('admin/reports')
    },
    /** Weekly sign-ups, documents and scans for the report charts. */
    getReportTimeseries: async (weeks = 12): Promise<ReportTimeseries> => {
      return fetchAPI<ReportTimeseries>(`admin/reports/timeseries?weeks=${weeks}`)
    },
    getAllDocuments: async (query?: string): Promise<AdminDocumentRecord[]> => {
      const qs = query && query.trim().length > 0 ? `?q=${encodeURIComponent(query.trim())}` : ''
      return fetchAPI<AdminDocumentRecord[]>(`admin/documents${qs}`)
    },
    /** Download the empirical research dataset as a CSV blob. */
    exportEmpiricalData: async (): Promise<Blob> => {
      const token = getAuthToken()
      const response = await fetch(`${API_BASE_URL}/admin/export-empirical`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!response.ok) {
        throw new Error('Failed to export empirical data')
      }
      return response.blob()
    },
  },
}
