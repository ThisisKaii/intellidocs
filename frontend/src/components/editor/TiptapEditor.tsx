import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type ReactNode } from 'react'
import { useEditor, useEditorState, EditorContent, type Editor } from '@tiptap/react'
import { BubbleMenu, FloatingMenu } from '@tiptap/react/menus'
import type { EditorState } from '@tiptap/pm/state'
import StarterKit from '@tiptap/starter-kit'
import { Color } from '@tiptap/extension-color'
import { TextStyle } from '@tiptap/extension-text-style'
import FontFamily from '@tiptap/extension-font-family'
import TextAlign from '@tiptap/extension-text-align'
import ImageResize from 'tiptap-extension-resize-image'
import Paragraph from '@tiptap/extension-paragraph'
import Heading from '@tiptap/extension-heading'
import Blockquote from '@tiptap/extension-blockquote'
// Pagination-aware tables: rows render as CSS-grid blocks (and rows joined by a
// rowspan as small row groups) so tiptap-pagination-plus can break a table
// between rows. Stock <table> layout inside the paginator loops forever.
import { TablePlus, TableRowPlus, TableCellPlus, TableHeaderPlus } from 'tiptap-table-plus'
import type { NodeView as ProseMirrorNodeView } from '@tiptap/pm/view'
import { mergeAttributes, type NodeViewRendererProps } from '@tiptap/core'
import Subscript from '@tiptap/extension-subscript'
import Superscript from '@tiptap/extension-superscript'
import Highlight from '@tiptap/extension-highlight'
import { IeeePrintPreview } from './IeeePrintPreview'
import { GrammarUnderlineExtension } from './GrammarUnderlineExtension'
import { SuggestionDecorationsExtension } from './SuggestionDecorationsExtension'
import { TableInset } from './TableInset'
import { FullSpan, spanTarget } from './FullSpan'
import { BlueprintGuideExtension } from './BlueprintGuideExtension'
import { HarperLinterExtension } from './HarperLinterExtension'
import { MarkdownTriggers } from './MarkdownTriggers'
import { ListItem, OrderedList } from '@tiptap/extension-list'
import { columnSizeFromTable } from './tableColumnWidths'
import { PastePictures } from './PastePictures'
import { PasteKeepsNextBlock } from './PasteKeepsNextBlock'
import { PageBreak } from './PageBreak'
import { SectionMark } from './SectionMark'
import { TabBreak } from './TabBreak'
import { SectionLayout } from './SectionLayout'
import { ColumnSection, SectionColumn } from './ColumnSection'
import { WrapBlock } from './WrapBlock'
import { PageFlowExtension } from './PageFlow'
import { MarginClick } from './MarginClick'
import { TabStop } from './TabStop'
import {
  HeaderFooterExtension,
  type PageSizeKey,
  type PageOrientation,
  type MarginValues,
  type PageNumberFormat,
  type HeaderFooterPlacement,
  PAGE_SIZES,
  inToPx,
} from './HeaderFooterPlugin'
import { AcademicObjectsExtension } from './AcademicObjects'
import { basePresetKey, findAcademicPreset } from './academicPresets'
import { CaptionExtension } from './CaptionExtension'
import { GeneratedBlockExtension } from './DocumentParts'
import { applyIeeeNumbering } from './ieeeNumberingCommand'
import { convertToIeee } from './ieeeConvertCommand'
import EditorStylesPanel from './EditorStylesPanel'
import { IeeeRestructureDialog } from './IeeeRestructureDialog'
import { IeeeLayoutMenu } from './IeeeLayoutMenu'
import { ToolbarOverflowMenu, type ToolbarExportActions } from './ToolbarOverflowMenu'
import { InsertTablePicker } from './InsertTablePicker'
import { ToolButton, Divider, RibbonGroup, FOCUS_RING } from './RibbonControls'
import { STYLE_GALLERY, StyleTile, getCurrentStyleKey } from './StyleTile'
import { applyStyleCommand, getEditorPresetKey, setEditorPresetKey } from './styleCommands'
import { MathExtension, insertMath } from './MathNodes'
import { BlockStyleParser } from './BlockStyleParser'
import {
  Undo2,
  Redo2,
  Heading1,
  Heading2,
  Quote,
  Code2,
  ChevronDown,
  ChevronUp,
  Plus,
  Minus,
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Superscript as SuperscriptIcon,
  Subscript as SubscriptIcon,
  Palette,
  Highlighter,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Indent,
  Outdent,
  Table as TableIcon,
  Image as ImageIcon,
  ImagePlus,
  Subtitles,
  FileUp,
  Minus as HRLine,
  SeparatorHorizontal,
  Sigma,
  RotateCcw,
  SlidersHorizontal,
  Check,
  BadgeInfo,
  Maximize2,
  Columns,
  Minimize2,
  Merge,
  Scissors as SplitSquare,
  Palette as PaletteIcon,
  BookOpen,
} from 'lucide-react'
import { requestFindCitations } from '@/lib/findCitationsRequest'
import { requestAutoCaption } from '@/lib/autoCaptionRequest'
import { api } from '@/services/api'
import { FontSizeExtension } from './FontSizeExtension'
import { LetterSpacingExtension } from './LetterSpacingExtension'
import { IndentExtension } from './IndentExtension'
import { InvisibleBackspace } from './InvisibleBackspace'
import { exportDocumentPdf } from '@/lib/thesisExport'
import { readRibbonCollapsed, writeRibbonCollapsed } from '@/lib/ribbonState'
import {
  snapshotTableContext,
  snapshotTableShape,
  snapshotImageContext,
  type BehaviorEventPayload,
  type ImageAlignment,
  type TableAlignment,
  type AcademicTableStyle,
} from './behaviorListener'
import { ImageResizeBehaviorExtension } from './ImageResizeBehaviorExtension'
import { PictureRefusedError, slotPlaceholderSrc, storePicture } from './pictureSlots'
import ImageOptionsToolbar, { type ImageWrapStyle } from './ImageOptionsToolbar'
import TableBubbleMenu, { CellFillPicker } from './TableBubbleMenu'
import { isRemoteYjsChange } from './collabTransactions'
import { TableCellSelection } from './TableCellSelection'
import { CellSelection } from '@tiptap/pm/tables'
import { forEachSelectedNode } from './selectionRanges'
import { setCellFill, setCellTextAlign, toggleListInSelectedCells, type CellTextAlign } from './tableCellCommands'
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state'
import { mergeStyleDecls } from '@/lib/inlineStyle'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'

/** Download document content as a standalone clean HTML file. */
export function downloadHTML(html: string, title: string): void {
  const docTitle = title.trim() || 'Untitled Document'
  const content = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${docTitle}</title>
  <style>
    body {
      max-width: 800px;
      margin: 40px auto;
      font-family: system-ui, -apple-system, sans-serif;
      line-height: 1.6;
      padding: 0 20px;
      color: #111;
    }
    table { border-collapse: collapse; width: 100%; margin: 16px 0; }
    th, td { border: 1px solid #ccc; padding: 8px 12px; }
    blockquote { border-left: 3px solid #ccc; padding-left: 12px; margin: 12px 0; color: #555; }
    pre { background: #f4f4f4; padding: 12px; border-radius: 6px; overflow-x: auto; }
  </style>
</head>
<body>
  ${html}
</body>
</html>`
  const blob = new Blob([content], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${docTitle}.html`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/** Download document content as a Word-compatible document (.doc). */
export function downloadDOCX(html: string, title: string): void {
  const docTitle = title.trim() || 'Untitled Document'
  const content = `<!DOCTYPE html>
<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
<head>
  <meta charset='utf-8'>
  <title>${docTitle}</title>
  <style>
    body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; line-height: 1.5; }
    h1 { font-size: 18pt; font-weight: bold; }
    h2 { font-size: 14pt; font-weight: bold; }
    h3 { font-size: 12pt; font-weight: bold; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #999; padding: 6px; }
    blockquote { border-left: 3px solid #999; padding-left: 10px; margin: 10px 0; }
  </style>
</head>
<body>
  ${html}
</body>
</html>`
  const blob = new Blob(['\ufeff', content], {
    type: 'application/msword;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${docTitle}.doc`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

// Re-export types from HeaderFooterPlugin (single source of truth)
export type {
  PageSizeKey,
  PageOrientation,
  MarginValues,
  PageNumberFormat,
  HeaderFooterPlacement,
  HeaderFooterZoneConfig,
  HeaderFooterConfig,
  HeaderFooterState,
} from './HeaderFooterPlugin'
export { createDefaultHeaderFooterConfig, PAGE_SIZES } from './HeaderFooterPlugin'

// ─── Vercel-style design tokens (per DESIGN.md) ─────────────────────────────

const SHADOW_BORDER: CSSProperties = { boxShadow: '0px 0px 0px 1px var(--border-shadow)' }
const SHADOW_CARD: CSSProperties = {
  boxShadow:
    'var(--border-shadow) 0px 0px 0px 1px, rgba(0, 0, 0, 0.04) 0px 2px 2px, rgba(0, 0, 0, 0.04) 0px 8px 8px -8px, var(--card-shadow-inner) 0px 0px 0px 1px',
}

const GROUP_STYLE: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '2px',
  padding: '2px',
  // Concentric with the 8px ToolButtons inside (8px inner + 2px padding).
  borderRadius: '10px',
  ...SHADOW_BORDER,
}

const POPOVER_STYLE: CSSProperties = {
  position: 'absolute',
  top: '100%',
  marginTop: '6px',
  zIndex: 60,
  backgroundColor: 'var(--popover)',
  color: 'var(--popover-foreground)',
  // Concentric with the 6px-padded MenuItems inside (6px inner + 6px padding).
  borderRadius: '12px',
  ...SHADOW_CARD,
  animation: 'popoverIn 140ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
}

// ─── Whitelist of CSS properties allowed through inline style pass-through ──

const ALLOWED_STYLE_PROPS = new Set([
  'color', 'background-color', 'background', 'text-align',
  'font-weight', 'font-style', 'font-size', 'font-family',
  'margin-top', 'margin-bottom', 'margin-left', 'margin-right',
  'padding-top', 'padding-bottom', 'padding-left', 'padding-right',
  'border', 'border-top', 'border-bottom', 'border-left', 'border-right',
  'border-color', 'border-width', 'border-style',
  'vertical-align', 'line-height', 'text-decoration',
  'white-space', 'word-wrap', 'overflow-wrap',
  // First-line indent: imported Word paragraphs carry it (and an explicit 0 so
  // an applied preset's 0.5in indent cannot override the document's own).
  'text-indent',
])

/**
 * Table cells also keep Word's row height as a minimum (text can still grow the row), and `padding`:
 * imports write the longhands, but the browser merges them into the shorthand when the document is
 * saved. Dropped here, every cell falls back to the default padding on reload and tables grow.
 */
const CELL_STYLE_PROPS: ReadonlySet<string> = new Set(['min-height', 'padding'])

/**
 * The longhands of a `margin` or `padding` shorthand ("8.4px 23.7px 0px 24px" → top, right, bottom,
 * left), or null when the value is not a plain 1–4 length list.
 */
export function expandBoxShorthand(prop: 'margin' | 'padding', value: string): string[] | null {
  if (/[(),]/.test(value)) return null
  const parts = value.trim().split(/\s+/).filter(Boolean)
  if (parts.length < 1 || parts.length > 4) return null
  const [top, right = top, bottom = top, left = right] = parts
  return [`${prop}-top: ${top}`, `${prop}-right: ${right}`, `${prop}-bottom: ${bottom}`, `${prop}-left: ${left}`]
}

/**
 * Extract only whitelisted CSS properties from an inline style string. The browser writes a block's
 * four margins as one `margin` shorthand when the document is saved; it is read back as its
 * longhands, or an imported paragraph lost its space before/after and right indent on the second open.
 */
export function filterStyle(raw: string | null, extra: ReadonlySet<string> = new Set()): string | null {
  if (!raw) return null
  const kept: string[] = []
  for (const decl of raw.split(';')) {
    const trimmed = decl.trim()
    if (!trimmed) continue
    const colon = trimmed.indexOf(':')
    if (colon < 1) continue
    const prop = trimmed.slice(0, colon).trim().toLowerCase()
    if (ALLOWED_STYLE_PROPS.has(prop) || extra.has(prop)) {
      kept.push(trimmed)
    } else if (prop === 'margin' || prop === 'padding') {
      const longhands = expandBoxShorthand(prop, trimmed.slice(colon + 1))
      if (longhands) kept.push(...longhands)
    }
  }
  return kept.length > 0 ? kept.join('; ') : null
}

/**
 * A paragraph or heading style without `text-align`. TextAlign owns alignment for
 * these blocks, so the imported copy is dropped (it would override the toolbar).
 */
function withoutTextAlign(style: string | null): string | null {
  return style ? mergeStyleDecls(style, { 'text-align': '' }) : null
}

/** Read a margin-*-pt value from an inline style string; 0 when absent. */
function parseMarginPt(style: string | null, prop: 'margin-top' | 'margin-bottom'): number {
  if (!style) return 0
  const match = style.match(new RegExp(`${prop}\\s*:\\s*([\\d.]+)pt`, 'i'))
  return match ? Number(match[1]) : 0
}

/**
 * Merge paragraph spacing (Space Before/After, in pt) into an existing inline
 * style string, replacing any previous margin-top/margin-bottom declarations
 * while preserving every other whitelisted property.
 */
function mergeSpacingStyle(current: string | null, beforePt: number, afterPt: number): string {
  const kept: string[] = []
  if (current) {
    for (const decl of current.split(';')) {
      const trimmed = decl.trim()
      if (!trimmed) continue
      const prop = trimmed.slice(0, trimmed.indexOf(':')).trim().toLowerCase()
      if (prop === 'margin-top' || prop === 'margin-bottom') continue
      kept.push(trimmed)
    }
  }
  kept.push(`margin-top: ${beforePt}pt`, `margin-bottom: ${afterPt}pt`)
  return kept.join('; ')
}

/** Width in px of the printable text column for a page size + margins. */
function printableWidthPx(size: PageSizeKey, margins: MarginValues): number {
  return PAGE_SIZES[size].width - inToPx(margins.left + margins.right)
}

/**
 * Rewrite explicit px image widths in imported HTML so no image is wider than
 * the printable page area. Runs on the raw HTML string before TipTap parses
 * it; images that already fit are left untouched.
 */
function clampImageWidthsInHtml(html: string, maxWidthPx: number): string {
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  parsed.querySelectorAll('img').forEach((img) => {
    const attrWidth = Number(img.getAttribute('width')) || 0
    const styleWidth = Number((img.style.width || '').replace('px', '')) || 0
    if (Math.max(attrWidth, styleWidth) <= maxWidthPx) return
    const clamped = Math.round(maxWidthPx)
    img.setAttribute('width', String(clamped))
    img.style.width = `${clamped}px`
    img.style.height = 'auto'
  })
  return parsed.body.innerHTML
}

// ─── Custom node extensions preserving imported styles and cell backgrounds ─

/**
 * Apply a table cell's imported style/background/colour to its DOM element.
 * The table-plus cell node views build their own <td>/<th> and never render
 * our extra attributes, so without this every imported cell would lose its
 * background, padding and alignment. `applied` remembers what was set so an
 * attribute change removes the old declarations.
 */
function syncCellAttributes(dom: HTMLElement, attrs: Record<string, unknown>, applied: Set<string>): void {
  const declarations: Array<[string, string]> = []
  const style = typeof attrs.style === 'string' ? attrs.style : ''
  for (const declaration of style.split(';')) {
    const colon = declaration.indexOf(':')
    if (colon < 1) continue
    declarations.push([declaration.slice(0, colon).trim().toLowerCase(), declaration.slice(colon + 1).trim()])
  }
  if (typeof attrs.backgroundColor === 'string' && attrs.backgroundColor) {
    declarations.push(['background-color', attrs.backgroundColor])
  }
  if (typeof attrs.color === 'string' && attrs.color) declarations.push(['color', attrs.color])
  applied.forEach((property) => dom.style.removeProperty(property))
  applied.clear()
  for (const [property, value] of declarations) {
    dom.style.setProperty(property, value)
    applied.add(property)
  }
}

/** Wrap a table-plus cell node view so it also renders our extra cell attributes. */
function withCellAttributes(
  parentView: ((props: NodeViewRendererProps) => ProseMirrorNodeView) | undefined,
): ((props: NodeViewRendererProps) => ProseMirrorNodeView) | null {
  if (!parentView) return null
  return (props) => {
    const view = parentView(props)
    const dom = view.dom as HTMLElement
    const applied = new Set<string>()
    syncCellAttributes(dom, props.node.attrs, applied)
    const originalUpdate = view.update
    return {
      ...view,
      update: (...args: Parameters<NonNullable<ProseMirrorNodeView['update']>>) => {
        const accepted = originalUpdate ? originalUpdate.apply(view, args) : true
        if (accepted) syncCellAttributes(dom, args[0].attrs, applied)
        return accepted
      },
    }
  }
}

export const CustomTableCell = TableCellPlus.extend({
  addNodeView() {
    return withCellAttributes(this.parent?.() ?? undefined)
  },
  addAttributes() {
    return {
      ...this.parent?.(),
      color: {
        default: null,
        parseHTML: (el) => el.getAttribute('color'),
        renderHTML: (a) => (a.color ? { color: a.color } : {}),
      },
      backgroundColor: {
        default: null,
        parseHTML: (el) => el.getAttribute('bgcolor'),
        renderHTML: (a) => (a.backgroundColor ? { bgcolor: a.backgroundColor } : {}),
      },
      style: {
        default: null,
        parseHTML: (el) => filterStyle(el.getAttribute('style'), CELL_STYLE_PROPS),
        renderHTML: (a) => (a.style ? { style: a.style } : {}),
      },
    }
  },
})

export const CustomTableHeader = TableHeaderPlus.extend({
  addNodeView() {
    return withCellAttributes(this.parent?.() ?? undefined)
  },
  addAttributes() {
    return {
      ...this.parent?.(),
      color: {
        default: null,
        parseHTML: (el) => el.getAttribute('color'),
        renderHTML: (a) => (a.color ? { color: a.color } : {}),
      },
      backgroundColor: {
        default: null,
        parseHTML: (el) => el.getAttribute('bgcolor'),
        renderHTML: (a) => (a.backgroundColor ? { bgcolor: a.backgroundColor } : {}),
      },
      style: {
        default: null,
        parseHTML: (el) => filterStyle(el.getAttribute('style'), CELL_STYLE_PROPS),
        renderHTML: (a) => (a.style ? { style: a.style } : {}),
      },
    }
  },
})

// ─── Editor extensions (single source of truth) ─────────────────────────────

/**
 * Blueprint placeholder attributes, shared by every block type that can carry
 * one. `guide` is the standard-reference hint drawn inside the dashed box;
 * `guideText` is the original placeholder text, which BlueprintGuideExtension
 * compares against to detect that the student has written over the placeholder.
 * `guideGroup` binds related sections (e.g. the author block) so formatting
 * one element can offer to format the rest of the group to match.
 */
const guideAttributes = {
  guide: {
    default: null,
    parseHTML: (el: HTMLElement) => el.getAttribute('data-guide'),
    renderHTML: (a: { guide: string | null }) =>
      a.guide ? { 'data-guide': a.guide } : {},
  },
  guideText: {
    default: null,
    parseHTML: (el: HTMLElement) => el.getAttribute('data-guide-text'),
    renderHTML: (a: { guideText: string | null }) =>
      a.guideText ? { 'data-guide-text': a.guideText } : {},
  },
  guideGroup: {
    default: null,
    parseHTML: (el: HTMLElement) => el.getAttribute('data-guide-group'),
    renderHTML: (a: { guideGroup: string | null }) =>
      a.guideGroup ? { 'data-guide-group': a.guideGroup } : {},
  },
}

/**
 * Paragraph spacing (Space Before / Space After, in pt) as an inline-style
 * margin override. Word-parity controls live in the Page Setup popover.
 */
declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    paragraphSpacing: {
      setParagraphSpacing: (beforePt: number, afterPt: number) => ReturnType
    }
  }
}

const CustomParagraph = Paragraph.extend({
  addCommands() {
    return {
      ...this.parent?.(),
      /**
       * Apply Space Before/After to every paragraph in the selection (or the
       * paragraph under the cursor when collapsed) by merging pt margins into
       * the `style` attribute.
       */
      setParagraphSpacing:
        (beforePt: number, afterPt: number) =>
        ({ state, tr, dispatch }) => {
          let changed = false
          const { empty, $from } = state.selection
          if (empty) {
            if ($from.parent.type.name !== 'paragraph') return false
            const pos = $from.before($from.depth)
            tr.setNodeMarkup(pos, undefined, {
              ...$from.parent.attrs,
              style: mergeSpacingStyle($from.parent.attrs.style as string | null, beforePt, afterPt),
            })
            changed = true
          } else {
            // Every selection range, so several selected table cells all get the spacing.
            forEachSelectedNode(state, (node, pos) => {
              if (node.type.name !== 'paragraph') return
              tr.setNodeMarkup(pos, undefined, {
                ...node.attrs,
                style: mergeSpacingStyle(node.attrs.style as string | null, beforePt, afterPt),
              })
              changed = true
            })
          }
          if (changed && dispatch) dispatch(tr)
          return changed
        },
    }
  },
  addAttributes() {
    return {
      ...this.parent?.(),
      styleSource: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-style-source'),
        renderHTML: (a) => (a.styleSource ? { 'data-style-source': a.styleSource } : {}),
      },
      style: {
        default: null,
        // Alignment belongs to TextAlign's own attribute; a copy kept here (from a
        // Word import) would render after it and undo every later alignment change.
        parseHTML: (el) => withoutTextAlign(filterStyle(el.getAttribute('style'))),
        renderHTML: (a) => {
          const style = withoutTextAlign(a.style as string | null)
          return style ? { style } : {}
        },
      },
      /** Ids of the boxes Word hangs beside this paragraph (imports); the page layout holds their content. */
      overlay: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-overlay'),
        renderHTML: (a) => (a.overlay ? { 'data-overlay': a.overlay } : {}),
      },
      ...guideAttributes,
    }
  },
})

/** Center-aligned ImageResize: sets containerStyle to center by default. */
/**
 * Build the wrapper style for an image from its alignment.
 * Kept as a function so the attribute default, the HTML parser, and the
 * `setImageAlignment` command all derive the same string.
 */
function imageContainerStyle(alignment: ImageAlignment, width?: number | null): string {
  const sizing = width ? `width: ${width}px; height: auto; cursor: pointer;` : 'cursor: pointer;'
  switch (alignment) {
    case 'left':
      return `${sizing} margin: 0 auto 0 0;`
    case 'right':
      return `${sizing} margin: 0 0 0 auto;`
    case 'float':
      return `${sizing} margin: 0.5rem 0 1rem 1.5rem; float: left;`
    case 'center':
    default:
      return `${sizing} margin: 0 auto;`
  }
}

/**
 * Build the wrapper style for an image text-wrap mode (floating toolbar).
 * Mirrors `imageContainerStyle` so both commands write the same shape of
 * string into the single `containerStyle` attribute.
 *
 * Only properties the resize library's sanitizer whitelists belong here
 * (sizing, display, float, margins, cursor). The watermark / overlay /
 * clear modes carry their extra CSS via `data-wrap-mode` rules instead —
 * the sanitizer strips clear/position/z-index/opacity from this string.
 */
function imageWrapStyle(mode: ImageWrapStyle, width?: number | null): string {
  const sizing = width ? `width: ${width}px; height: auto; cursor: pointer;` : 'cursor: pointer;'
  switch (mode) {
    case 'inline':
      return `${sizing} display: inline-block !important; vertical-align: baseline !important; margin: 0.25rem 0.5rem !important;`
    case 'wrap-left':
      return `${sizing} float: left !important; clear: left !important; margin: 0.5rem 1.5rem 0.75rem 0 !important; max-width: 55%;`
    case 'wrap-right':
      return `${sizing} float: right !important; clear: right !important; margin: 0.5rem 0 0.75rem 1.5rem !important; max-width: 55%;`
    case 'wrap-both':
      return `${sizing} display: block !important; float: none !important; clear: none !important; margin: 0.75rem auto !important;`
    case 'behind-text':
      return `${sizing} position: relative !important; z-index: 0 !important; opacity: 0.82 !important; float: none !important; margin: 1rem auto !important;`
    case 'in-front':
      return `${sizing} position: relative !important; z-index: 30 !important; float: none !important; box-shadow: 0 4px 14px rgba(0,0,0,0.16) !important; margin: 1rem auto !important;`
    case 'break':
    default:
      return `${sizing} display: block !important; float: none !important; clear: both !important; margin: 1.5rem auto !important;`
  }
}

/** Read the explicit pixel width from an image wrapper style, when present. */
function readStyleWidth(style: string | null | undefined): number | null {
  if (!style) return null
  const match = /(?:^|;)\s*width:\s*([\d.]+)px/i.exec(style)
  return match ? Number(match[1]) : null
}

/** Rewrite a wrapper style with a new explicit width; null clears the sizing. */
function withImageWidth(style: string, width: number | null): string {
  const parts = style
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .filter((part) => {
      const prop = part.split(':')[0]?.trim().toLowerCase()
      return prop !== 'width' && prop !== 'height'
    })
  if (width !== null) {
    parts.push(`width: ${width}px`, 'height: auto')
  }
  if (!parts.some((part) => part.toLowerCase().startsWith('cursor'))) {
    parts.push('cursor: pointer')
  }
  return `${parts.join('; ')};`
}

/** The image node under the current selection, or null when none is selected. */
function selectedImageNode(state: EditorState): ProseMirrorNode | null {
  const { selection } = state
  return selection instanceof NodeSelection && selection.node.type.name === 'imageResize'
    ? selection.node
    : null
}

/** Key of the plugin that keeps an image's stored width within the text column. */
const imageWidthCapKey = new PluginKey('intellidocs-image-width-cap')

/**
 * Width in px of the text column the editor is laid out with (page width minus both margins),
 * read from the paginator's CSS variables. Null before the paginator has set them.
 */
function textColumnWidthPx(dom: HTMLElement): number | null {
  const style = getComputedStyle(dom)
  const pageWidth = parseFloat(style.getPropertyValue('--rm-page-width'))
  const left = parseFloat(style.getPropertyValue('--rm-margin-left'))
  const right = parseFloat(style.getPropertyValue('--rm-margin-right'))
  const column = pageWidth - left - right
  return Number.isFinite(column) && column > 0 ? Math.floor(column) : null
}

const CenteredImageResize = ImageResize.extend({
  // An image is drawn no wider than the text column (its container cannot grow past it), but a
  // drag past the margin used to keep storing the larger width: 1324px saved, 624px shown. Cap the
  // stored width so what is saved is what is drawn. Loading a document (preventUpdate) is left
  // alone, so merely opening one never rewrites it.
  addProseMirrorPlugins() {
    const editor = this.editor
    // No `this.parent` spread: ImageResize defines no plugins, and AlignedImageResize inherits
    // this method, so spreading the parent created the keyed plugin twice and the editor threw.
    return [
      new Plugin({
        key: imageWidthCapKey,
        appendTransaction(transactions, _oldState, newState) {
          if (!transactions.some((tr) => tr.docChanged && !tr.getMeta('preventUpdate') && !isRemoteYjsChange(tr))) return null
          const column = textColumnWidthPx(editor.view.dom as HTMLElement)
          if (column === null) return null
          let capped = newState.tr
          let changed = false
          newState.doc.descendants((node, pos) => {
            if (node.type.name !== 'imageResize') return
            const containerStyle = typeof node.attrs.containerStyle === 'string' ? node.attrs.containerStyle : ''
            const stored = readStyleWidth(containerStyle) ?? (typeof node.attrs.width === 'number' ? node.attrs.width : null)
            if (stored === null || stored <= column) return
            capped = capped.setNodeMarkup(pos, undefined, {
              ...node.attrs,
              width: column,
              containerStyle: withImageWidth(containerStyle || imageContainerStyle('center', null), column),
            })
            changed = true
          })
          return changed ? capped : null
        },
      }),
    ]
  },

  // The paginator's page and page-break elements are full-width floats. The resize
  // library's node view root is a flex container, which cannot sit beside a float, so
  // an image that fell where a break goes was squeezed to 0x0 and vanished. Tagging the
  // root lets index.css give it an explicit width, which moves it below the float.
  addNodeView() {
    const createView = this.parent?.()
    if (!createView) return null
    return (props) => {
      const view = createView(props)
      const root = view.dom instanceof HTMLElement ? view.dom : null
      // A picture slot is marked on its root so the stylesheet can frame it and show its label.
      const markSlot = (attrs: Record<string, unknown>): void => {
        if (!root) return
        root.classList.toggle('intellidocs-picture-slot', Boolean(attrs.placeholderSlot))
        if (attrs.placeholderSlot) root.setAttribute('data-slot-label', String(attrs.slotLabel || 'Picture slot'))
        else root.removeAttribute('data-slot-label')
      }
      root?.classList.add('intellidocs-image-root')
      markSlot(props.node.attrs)
      const update = view.update?.bind(view)
      if (update) {
        view.update = (node, ...rest) => {
          const kept = update(node, ...rest)
          if (kept) markSlot(node.attrs)
          return kept
        }
      }
      return view
    }
  },

  addAttributes() {
    return {
      ...this.parent?.(),
      // How the image sits in the text column. Drives containerStyle.
      alignment: {
        default: 'center',
        parseHTML: (element) =>
          (element.getAttribute('data-alignment') as ImageAlignment | null) ?? 'center',
        renderHTML: (attributes) => {
          const value = attributes.alignment as ImageAlignment | null
          if (!value || value === 'center') return {}
          return { 'data-alignment': value }
        },
      },
      // True once the image carries a caption paragraph right below it. The
      // marker round-trips so `imageHasCaption` survives save/load.
      caption: {
        default: null,
        parseHTML: (element) => (element.dataset.caption === 'true' ? true : null),
        renderHTML: (attributes) => (attributes.caption ? { 'data-caption': 'true' } : {}),
      },
      // A picture slot from a template or preset (pictureSlots.ts): replaced in place, then cleared.
      placeholderSlot: {
        default: null,
        parseHTML: (element) => (element.getAttribute('data-placeholder-slot') === 'true' ? true : null),
        renderHTML: (attributes) => (attributes.placeholderSlot ? { 'data-placeholder-slot': 'true' } : {}),
      },
      slotLabel: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-slot-label'),
        renderHTML: (attributes) => (attributes.slotLabel ? { 'data-slot-label': String(attributes.slotLabel) } : {}),
      },
      // Text-wrap mode tag. The resize library's style sanitizer strips
      // clear/position/z-index/opacity from containerStyle, so those modes
      // are applied through CSS rules keyed on this attribute instead.
      wrapMode: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-wrap-mode'),
        renderHTML: (attributes) =>
          attributes.wrapMode ? { 'data-wrap-mode': attributes.wrapMode } : {},
      },
      containerStyle: {
        default: null,
        parseHTML: (element) => {
          const raw = element.getAttribute('containerstyle')
          if (raw) return raw
          const width = element.getAttribute('width')
          const alignment =
            (element.getAttribute('data-alignment') as ImageAlignment | null) ?? 'center'
          return imageContainerStyle(alignment, width ? Number(width) : null)
        },
        renderHTML: (attributes) => {
          const style = attributes.containerStyle
            ? (attributes.containerStyle as string)
            : imageContainerStyle(
                (attributes.alignment as ImageAlignment | null) ?? 'center',
                attributes.width as number | null,
              )
          return { containerstyle: style }
        },
      },
    }
  },
})

/**
 * Add a `setImageAlignment` command to the image extension.
 * The stock image extension has no alignment command, so it is added here and
 * rewrites containerStyle so the wrapper follows the new alignment.
 */
declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    imageAlignment: {
      setImageAlignment: (alignment: ImageAlignment) => ReturnType
    }
    imageOptions: {
      setImageWrapStyle: (mode: ImageWrapStyle) => ReturnType
      setImageWidth: (width: number | null) => ReturnType
    }
    imageCaption: {
      addImageCaption: () => ReturnType
    }
    pictureSlot: {
      /** Insert an empty picture slot (a framed placeholder) with a label. */
      insertPictureSlot: (label: string) => ReturnType
      /** Put a picture in the selected slot: only its source changes, then it is an ordinary picture. */
      fillPictureSlot: (src: string) => ReturnType
      /** Remove the selected slot and the figure caption attached to it. */
      removePictureSlot: () => ReturnType
    }
  }
}

const AlignedImageResize = CenteredImageResize.extend({
  addCommands() {
    return {
      // Keep the stock image commands (setImage, toggleImage, …) supplied by
      // the resize package extending @tiptap/extension-image.
      ...this.parent?.(),
      setImageAlignment:
        (alignment: ImageAlignment) =>
        ({ commands }) =>
          commands.updateAttributes('imageResize', {
            alignment,
            containerStyle: imageContainerStyle(alignment),
          }),
      /**
       * Apply a text-wrap mode to the selected image by rewriting its wrapper
       * style. An explicit width survives the change so size presets and wrap
       * modes compose instead of resetting each other.
       */
      setImageWrapStyle:
        (mode: ImageWrapStyle) =>
        ({ state, commands }) => {
          const node = selectedImageNode(state)
          if (!node) return false
          const width = readStyleWidth(node.attrs.containerStyle as string | null)
          return commands.updateAttributes('imageResize', {
            alignment: mode === 'wrap-left' || mode === 'wrap-right' ? 'float' : 'center',
            containerStyle: imageWrapStyle(mode, width),
            // Drives the CSS rules for modes the style sanitizer would strip.
            wrapMode: mode,
          })
        },
      /** Resize the selected image to an explicit pixel width (null = natural size). */
      setImageWidth:
        (width: number | null) =>
        ({ state, commands }) => {
          const node = selectedImageNode(state)
          if (!node) return false
          const current =
            typeof node.attrs.containerStyle === 'string' && node.attrs.containerStyle.length > 0
              ? node.attrs.containerStyle
              : imageContainerStyle('center', null)
          return commands.updateAttributes('imageResize', {
            containerStyle: withImageWidth(current, width),
          })
        },
      insertPictureSlot:
        (label: string) =>
        ({ commands }) =>
          commands.insertContent({
            type: 'imageResize',
            attrs: {
              src: slotPlaceholderSrc(label),
              alt: label,
              placeholderSlot: true,
              slotLabel: label,
              alignment: 'center',
              containerStyle: imageContainerStyle('center', null),
            },
          }),
      fillPictureSlot:
        (src: string) =>
        ({ state, commands }) => {
          const node = selectedImageNode(state)
          if (!node?.attrs.placeholderSlot) return false
          return commands.updateAttributes('imageResize', { src, alt: node.attrs.slotLabel ?? null, placeholderSlot: null, slotLabel: null })
        },
      removePictureSlot:
        () =>
        ({ state, tr, dispatch }) => {
          const { selection } = state
          if (!(selection instanceof NodeSelection) || !selection.node.attrs.placeholderSlot) return false
          let from = selection.from
          let to = selection.to
          // The figure caption written for it, right below (or above, for a caption placed on top).
          const after = state.doc.resolve(to).nodeAfter
          if (after?.type.name === 'paragraph' && after.attrs.captionKind === 'figure') to += after.nodeSize
          const before = state.doc.resolve(from).nodeBefore
          if (before?.type.name === 'paragraph' && before.attrs.captionKind === 'figure') from -= before.nodeSize
          if (dispatch) dispatch(tr.delete(from, to).scrollIntoView())
          return true
        },
      /**
       * Insert a caption paragraph directly below the selected image and mark
       * the image as captioned. The paragraph is tagged `style_source:
       * image_caption` so the behavioral model can learn the pairing; its
       * centered-italic treatment mirrors the "Caption" style tile.
       */
      addImageCaption:
        () =>
        ({ state, chain }) => {
          const { selection } = state
          const node =
            selection instanceof NodeSelection && selection.node.type.name === 'image'
              ? selection.node
              : undefined
          if (!node) return chain().run()
          const imagePos = selection.from
          const imageEnd = imagePos + node.nodeSize
          return chain()
            .setNodeSelection(imagePos)
            .updateAttributes('image', { caption: true })
            .insertContentAt(imageEnd, {
              type: 'paragraph',
              attrs: { styleSource: 'image_caption' },
            })
            .setTextSelection({ from: imageEnd + 1, to: imageEnd + 1 })
            .setTextAlign('center')
            .setFontSize('11pt')
            .toggleItalic()
            .run()
        },
    }
  },
})

/**
 * Table alignment (left / center / right) as a node attribute.
 * The stock TipTap table extension has no alignment command, so the attribute
 * is declared here and a `setTableAlignment` command is added below.
 */
/**
 * Fit table-plus's column-handle strip to the table it belongs to.
 *
 * The library lays its resize handles along a strip as wide as the whole text
 * column, at the cumulative column percentages, so on any table narrower than the
 * page (every centred or imported table) the handles sat outside the column
 * borders, one of them floating in the margin. The strip is moved and sized to the
 * table's own box whenever the table's size changes.
 */
function fitHandleStrip(view: ProseMirrorNodeView): ProseMirrorNodeView {
  const dom = view.dom
  const slider = (view as { slider?: unknown }).slider
  const table = view.contentDOM
  if (!(dom instanceof HTMLElement) || !(slider instanceof HTMLElement) || !(table instanceof HTMLElement)) return view
  dom.classList.add('table-plus-wrap')
  // The <table> itself is display: contents (no box); the drawn grid is its first <tbody>.
  let observed: HTMLElement | null = null
  const sync = (): void => {
    const grid = table.querySelector<HTMLElement>('tbody') ?? table
    if (grid !== observed && observer) {
      observer.observe(grid)
      observed = grid
    }
    if (grid.offsetWidth === 0) return
    const left = `${grid.offsetLeft}px`
    const width = `${grid.offsetWidth}px`
    if (slider.style.left !== left) slider.style.left = left
    if (slider.style.width !== width) slider.style.width = width
  }
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null
  observer?.observe(dom)
  requestAnimationFrame(sync)
  const destroy = view.destroy?.bind(view)
  view.destroy = () => {
    observer?.disconnect()
    destroy?.()
  }
  return view
}

const AlignedTable = TablePlus.extend({
  addNodeView() {
    const parent = this.parent?.()
    if (!parent) return null
    return (props) => fitHandleStrip(parent(props) as ProseMirrorNodeView)
  },
  addAttributes() {
    const inherited: Record<string, unknown> = this.parent?.() ?? {}
    const columnSize = inherited.columnSize as { parseHTML?: (element: HTMLElement) => unknown } | undefined
    return {
      ...inherited,
      // The editor's own data-column-size first; a table pasted from Word, Docs or the web keeps
      // the widths it brought on its <col>s or first row instead of coming out with equal columns.
      columnSize: {
        ...columnSize,
        parseHTML: (element: HTMLElement) => {
          const own = columnSize?.parseHTML?.(element)
          return typeof own === 'string' && own ? own : columnSizeFromTable(element)
        },
      },
      alignment: {
        default: 'center',
        parseHTML: (element) =>
          (element.getAttribute('data-alignment') as TableAlignment | null) ?? 'center',
        renderHTML: (attributes) => {
          const value = attributes.alignment as TableAlignment | null
          if (!value || value === 'center') return {}
          return { 'data-alignment': value }
        },
      },
    }
  },
})

/**
 * Add a `setTableAlignment` command to the table extension.
 * Alignment is a table-level property, so it writes to the ancestor table node
 * rather than the current text position.
 */
declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    tableAlignment: {
      setTableAlignment: (alignment: TableAlignment) => ReturnType
      equalizeTableColumns: () => ReturnType
    }
    academicTable: {
      setTableStylePreset: (preset: string) => ReturnType
      toggleHeaderRow: () => ReturnType
      toggleHeaderColumn: () => ReturnType
      autoFitToPage: () => ReturnType
      autoFitToContents: () => ReturnType
      mergeCells: () => ReturnType
      splitCell: () => ReturnType
      addRowBefore: () => ReturnType
      addRowAfter: () => ReturnType
      addColumnBefore: () => ReturnType
      addColumnAfter: () => ReturnType
      deleteRow: () => ReturnType
      deleteColumn: () => ReturnType
      deleteTable: () => ReturnType
      nextTableNumber: () => ReturnType
      setTableCaption: (caption: string) => ReturnType
    }
    academicImage: {
      setImageWrapMode: (wrapMode: string) => ReturnType
      nextFigureNumber: () => ReturnType
      setImageDimensions: (width: number | null, height: number | null) => ReturnType
    }
  }
}

const TableAlignmentExtension = AlignedTable.extend({
  addCommands() {
    return {
      // Keep the stock table commands (insertTable, addRowBefore, deleteRow,
      // header toggles, …): overriding addCommands drops them otherwise.
      ...this.parent?.(),
      setTableAlignment:
        (alignment: TableAlignment) =>
        ({ commands }) =>
          commands.updateAttributes('table', { alignment }),
      /**
       * Give every column in the current table the same width, keeping the
       * measured total width so the table does not jump on the page.
       * Widths are measured from the rendered cells: after a manual column
       * resize prosemirror-tables only stores `colwidth` on the dragged
       * column, so the authoritative layout lives in the DOM. Falls back to
       * explicit `colwidth` attributes when the DOM is unavailable.
       */
      equalizeTableColumns:
        () =>
        ({ state, tr, dispatch, view }) => {
          const { $from } = state.selection
          let tableDepth = -1
          for (let depth = $from.depth; depth > 0; depth -= 1) {
            if ($from.node(depth).type.name === 'table') {
              tableDepth = depth
              break
            }
          }
          if (tableDepth < 0) return false
          const table = $from.node(tableDepth)
          const tablePos = $from.before(tableDepth)

          const dom = view.nodeDOM(tablePos)
          const firstRow = dom instanceof HTMLElement ? dom.querySelector('tr') : null
          let widths: number[] = []
          if (firstRow) {
            Array.from(firstRow.children).forEach((cell) => {
              const el = cell as HTMLElement
              const span = Math.max(1, Number(el.getAttribute('colspan')) || 1)
              const per = el.getBoundingClientRect().width / span
              for (let i = 0; i < span; i += 1) widths.push(per)
            })
          }
          if (widths.length === 0) {
            table.forEach((row) => {
              if (widths.length > 0) return
              const cols: number[] = []
              let complete = true
              row.forEach((cell) => {
                const cw = cell.attrs.colwidth as number[] | null
                if (cw && cw.length > 0) cols.push(cw.reduce((sum, w) => sum + w, 0))
                else complete = false
              })
              if (complete && cols.length > 0) widths = cols
            })
          }
          if (widths.length === 0) return false

          const total = widths.reduce((sum, w) => sum + w, 0)
          const base = Math.floor(total / widths.length)
          const remainder = total - base * widths.length
          const equal = widths.map((_, index) => Math.round(base + (index < remainder ? 1 : 0)))

          table.forEach((row, rowOffset) => {
            let column = 0
            row.forEach((cell, cellOffset) => {
              const span = cell.attrs.colspan as number
              const slice = equal.slice(column, column + span)
              column += span
              if (slice.length === 0) return
              tr.setNodeMarkup(tablePos + 1 + rowOffset + 1 + cellOffset, undefined, {
                ...cell.attrs,
                colwidth: slice,
              })
            })
          })
          if (dispatch) dispatch(tr)
          return true
        },
    }
  },
})

const CustomHeading = Heading.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      styleSource: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-style-source'),
        renderHTML: (a) => (a.styleSource ? { 'data-style-source': a.styleSource } : {}),
      },
      /**
       * Marks a heading as the document title rather than a section heading.
       * Both are level 1 in the editor, so this is what lets a preset style
       * them differently: IEEE renders sections uppercase but the title in
       * title case. Defaults to null, so documents saved before this existed
       * keep their current appearance.
       */
      docRole: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-doc-role'),
        renderHTML: (a) => (a.docRole ? { 'data-doc-role': a.docRole } : {}),
      },
      /**
       * Inline style carried by an imported heading: its own size, vertical
       * spacing, alignment and indent. Without it a title page's big gaps and
       * sizes collapse into the editor's fixed heading rules. Choosing a style
       * from the toolbar clears it (see applyStyleCommand).
       */
      style: {
        default: null,
        // Alignment belongs to TextAlign's own attribute; a copy kept here (from a
        // Word import) would render after it and undo every later alignment change.
        parseHTML: (el) => withoutTextAlign(filterStyle(el.getAttribute('style'))),
        renderHTML: (a) => {
          const style = withoutTextAlign(a.style as string | null)
          return style ? { style } : {}
        },
      },
      /** Ids of the boxes Word hangs beside this paragraph (imports); the page layout holds their content. */
      overlay: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-overlay'),
        renderHTML: (a) => (a.overlay ? { 'data-overlay': a.overlay } : {}),
      },
      ...guideAttributes,
    }
  },
})

/**
 * Callout variants available in the editor.
 * A callout is a labelled blockquote, so it reuses the existing blockquote node
 * instead of introducing a new node type.
 */
type CalloutVariant = 'note' | 'warning' | 'key' | 'example'

/** Display label for each callout variant, shown in the callout's top-left. */
const CALLOUT_LABELS: Record<CalloutVariant, string> = {
  note: 'Note',
  warning: 'Warning',
  key: 'Key Point',
  example: 'Example',
}

/** Insert-tab callout entries: Word-style names; "Tip" is the key-point variant. */
const CALLOUT_MENU: ReadonlyArray<{ variant: CalloutVariant; label: string }> = [
  { variant: 'note', label: 'Note' },
  { variant: 'warning', label: 'Warning' },
  { variant: 'key', label: 'Tip' },
  { variant: 'example', label: 'Example' },
]

const CustomBlockquote = Blockquote.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      /**
       * Which callout this blockquote represents, or null for a plain quote.
       * Rendered as data-callout so the saved HTML round-trips.
       */
      calloutType: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-callout'),
        // The label is stored alongside the variant because CSS attr() cannot
        // transform text, so the capitalised form has to live in the markup.
        renderHTML: (a) => {
          const variant = a.calloutType as CalloutVariant | null
          if (!variant || !CALLOUT_LABELS[variant]) return {}
          return {
            'data-callout': variant,
            'data-callout-label': CALLOUT_LABELS[variant],
          }
        },
      },
      styleSource: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-style-source'),
        renderHTML: (a) => (a.styleSource ? { 'data-style-source': a.styleSource } : {}),
      },
      ...guideAttributes,
    }
  },
  addCommands() {
    return {
      // Keep the parent blockquote commands (setBlockquote, toggleBlockquote,
      // unsetBlockquote): StarterKit disables its own blockquote, so dropping
      // them here removes Quote entirely.
      ...this.parent?.(),
      /**
       * Turn the current block into a callout of the given variant. Wraps in a
       * blockquote first when the selection is not already in one.
       */
      setCallout:
        (variant: CalloutVariant) =>
        ({ chain }) =>
          chain()
            .setBlockquote()
            .updateAttributes('blockquote', { calloutType: variant })
            .run(),
      /** Return a callout to an ordinary blockquote. */
      clearCallout:
        () =>
        ({ commands }) =>
          commands.updateAttributes('blockquote', { calloutType: null }),
    }
  },
})

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    callout: {
      setCallout: (variant: CalloutVariant) => ReturnType
      clearCallout: () => ReturnType
    }
  }
}

/**
 * Ordered list that also writes its numbering style to `data-list-type`. HTML compares the
 * `type` attribute's value without case, so CSS cannot tell "a" from "A" by `[type]` alone.
 */
const CustomOrderedList = OrderedList.extend({
  addAttributes() {
    const parent = (this.parent?.() ?? {}) as Record<string, Record<string, unknown>>
    return {
      ...parent,
      type: {
        ...(parent.type ?? { default: null }),
        renderHTML: (a: { type?: string | null }) => (a.type ? { type: a.type, 'data-list-type': a.type } : {}),
      },
    }
  },
})

/**
 * List item that keeps an imported item's own text size. The number or bullet is
 * drawn in the item's font, not its paragraph's, so without this an 11pt Word
 * list shows small markers beside 11pt text at the editor's default size.
 */
/**
 * Where a paragraph's first line starts, in px from its block's left edge: its left margin plus its
 * first-line indent (negative for a hanging indent), read from its inline style. Units other than
 * px are converted at 96 px per inch; anything unreadable counts as 0.
 */
export function firstLineStart(style: string): number {
  const toPx = (value: string | undefined): number => {
    const match = /^(-?[\d.]+)(px|pt|in|cm|mm)?$/.exec((value ?? '').trim())
    if (!match) return 0
    const amount = parseFloat(match[1])
    const perUnit: Record<string, number> = { px: 1, pt: 96 / 72, in: 96, cm: 96 / 2.54, mm: 96 / 25.4 }
    return amount * (perUnit[match[2] ?? 'px'] ?? 1)
  }
  const declarations = new Map<string, string>()
  for (const part of style.split(';')) {
    const colon = part.indexOf(':')
    if (colon > 0) declarations.set(part.slice(0, colon).trim().toLowerCase(), part.slice(colon + 1).trim())
  }
  let left = 0
  const shorthand = declarations.get('margin')
  if (shorthand) {
    // margin: all | vertical horizontal | top horizontal bottom | top right bottom left
    const values = shorthand.split(/\s+/)
    left = toPx(values.length === 4 ? values[3] : values.length >= 2 ? values[1] : values[0])
  }
  if (declarations.has('margin-left')) left = toPx(declarations.get('margin-left'))
  return Math.round((left + toPx(declarations.get('text-indent'))) * 10) / 10
}

const CustomListItem = ListItem.extend({
  // An item drawn with Word's marker tells the marker where its first line starts (--mfirst), so the
  // marker, drawn inline at that line's start, can move to Word's x (see the li[data-mx] CSS).
  renderHTML({ node, HTMLAttributes }) {
    if (!node.attrs.markerX) return ['li', HTMLAttributes, 0]
    const firstStyle = (node.firstChild?.attrs as { style?: string | null } | undefined)?.style ?? ''
    return ['li', mergeAttributes(HTMLAttributes, { style: `--mfirst:${firstLineStart(firstStyle)}px` }), 0]
  },
  addAttributes() {
    return {
      ...this.parent?.(),
      style: {
        default: null,
        parseHTML: (el) => filterStyle(el.getAttribute('style')),
        renderHTML: (a) => (a.style ? { style: a.style } : {}),
      },
      // Where Word puts this item's number: x from the text edge, top offset, and the text around it.
      // A split item starts without them, so the new line falls back to the plain list marker.
      markerX: {
        default: null,
        keepOnSplit: false,
        parseHTML: (el) => el.getAttribute('data-mx'),
        renderHTML: (a) => (a.markerX ? { 'data-mx': a.markerX, style: `--mx:${a.markerX}px` } : {}),
      },
      markerTop: {
        default: null,
        keepOnSplit: false,
        parseHTML: (el) => el.getAttribute('data-mt'),
        renderHTML: (a) => (a.markerX ? { 'data-mt': a.markerTop ?? '0', style: `--mt:${a.markerTop ?? '0'}px` } : {}),
      },
      markerPre: {
        default: null,
        keepOnSplit: false,
        parseHTML: (el) => el.getAttribute('data-pre'),
        renderHTML: (a) => (a.markerX ? { 'data-pre': a.markerPre ?? '', style: `--pre:"${a.markerPre ?? ''}"` } : {}),
      },
      markerPost: {
        default: null,
        keepOnSplit: false,
        parseHTML: (el) => el.getAttribute('data-post'),
        renderHTML: (a) => (a.markerX ? { 'data-post': a.markerPost ?? '', style: `--post:"${a.markerPost ?? ''}"` } : {}),
      },
      // An imported item: Word adds no space around a list or between items, so the editor's list margins are dropped.
      flat: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-flat'),
        renderHTML: (a) => (a.flat ? { 'data-flat': '1' } : {}),
      },
      // A number written out in full ("1.1", "5.") when the list's own counter cannot draw it.
      markerText: {
        default: null,
        keepOnSplit: false,
        parseHTML: (el) => el.getAttribute('data-marker'),
        renderHTML: (a) =>
          a.markerX && a.markerText
            ? { 'data-marker': a.markerText, style: `--marker:"${String(a.markerText).replace(/["\\]/g, '')}"` }
            : {},
      },
    }
  },
})

/**
 * The editor's extensions. `collaborative` turns off StarterKit's undo/redo: the Collaboration
 * extension brings a Yjs undo manager that only undoes this person's own edits.
 */
export function buildEditorExtensions(collaborative = false) {
  return [
    StarterKit.configure({
      paragraph: false,
      heading: false,
      blockquote: false,
      listItem: false,
      orderedList: false,
      ...(collaborative ? { undoRedo: false as const } : {}),
    }),
    ...editorExtensionsAfterStarterKit,
  ]
}

const editorExtensionsAfterStarterKit = [
  PasteKeepsNextBlock,
  PastePictures,
  CustomListItem,
  CustomOrderedList,
  CustomParagraph,
  CustomHeading,
  CustomBlockquote,
  PageBreak,
  BlockStyleParser,
  SectionMark,
  TabBreak,
  SectionLayout,
  ColumnSection,
  SectionColumn,
  WrapBlock,
  PageFlowExtension.configure({ enabled: true }),
  MarginClick,
  TabStop,
  HeaderFooterExtension,
  AcademicObjectsExtension,
  CaptionExtension,
  GeneratedBlockExtension,
  TextStyle,
  Color,
  FontFamily,
  FontSizeExtension,
  LetterSpacingExtension,
  IndentExtension,
  InvisibleBackspace,
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  AlignedImageResize.configure({ inline: false, allowBase64: true }),
  // table-plus draws its own column handles; prosemirror-tables' resizing
  // plugin would fight them, so stock resizing stays off.
  // Handles show only while the table is hovered (see .table-plus-wrap in index.css).
  TableAlignmentExtension.configure({
    resizable: false,
    resizeHandleStyle: { background: 'var(--primary)', width: '10px', height: '10px' },
  }),
  TableInset,
  TableCellSelection,
  MathExtension,
  FullSpan,
  TableRowPlus,
  CustomTableCell,
  CustomTableHeader,
  // A character is raised or lowered, never both: applying one replaces the other (as in Word).
  Subscript.extend({ excludes: 'superscript' }),
  Superscript.extend({ excludes: 'subscript' }),
  Highlight.configure({ multicolor: true }),
  GrammarUnderlineExtension,
  SuggestionDecorationsExtension,
  BlueprintGuideExtension,
  HarperLinterExtension,
  MarkdownTriggers,
  ImageResizeBehaviorExtension,
]

export const editorExtensions = buildEditorExtensions(false)

// ─── Editor factory hook ────────────────────────────────────────────────────

/**
 * Create a TipTap editor wired to the shared extension set.
 * `onUpdate` receives the serialized HTML on every content change.
 * A ref keeps the callback current without recreating the editor.
 */
export function useTiptapEditor(onUpdate: (html: string) => void): Editor | null {
  const onUpdateRef = useRef(onUpdate)
  onUpdateRef.current = onUpdate

  return useEditor({
    extensions: editorExtensions,
    content: '',
    editorProps: {
      attributes: {
        spellcheck: 'false',
      },
    },
    onUpdate: ({ editor }) => onUpdateRef.current(editor.getHTML()),
  })
}

// ─── Menu show/hide predicates (module-level, stable identity) ──────────────

const BUBBLE_MENU_OPTIONS = { placement: 'top' } as const
const FLOATING_MENU_OPTIONS = { placement: 'bottom-start' } as const
const IMAGE_MENU_OPTIONS = { placement: 'bottom' } as const

/** Show the floating image toolbar only while an image is selected in an editable doc. */
function imageMenuShouldShow(props: { editor: Editor }): boolean {
  const { editor } = props
  return editor.isEditable && editor.isActive('imageResize')
}

/** Show the bubble menu only when a non-empty text range is selected. */
function bubbleMenuShouldShow(props: {
  editor: Editor
  state: EditorState
  from: number
  to: number
}): boolean {
  const { editor, state, from, to } = props
  if (from === to) return false
  // Selected table cells get the table menu (fill, alignment, merge) in this spot instead; two
  // floating menus drawn over each other were unusable. Bold and the rest stay on the ribbon.
  if (state.selection instanceof CellSelection) return false
  return editor.isFocused && state.doc.textBetween(from, to, ' ').trim().length > 0
}

/** Show the floating menu only when the selection is an empty, focused paragraph. */
function floatingMenuShouldShow(props: { editor: Editor; state: EditorState }): boolean {
  const { editor, state } = props
  const { empty } = state.selection
  if (!empty || !editor.isFocused) return false
  const parent = state.selection.$anchor.parent
  return parent.type.name === 'paragraph' && parent.textContent.length === 0
}

// ─── Shared UI primitives (Vercel styling) ──────────────────────────────────

/** Compact 28px toolbar button with active/hover/focus states. */
/** Vercel-style popover wrapper with fade-in entrance. */
function Popover({
  children,
  width = 220,
  rightAligned = false,
  maxHeight,
}: {
  children: ReactNode
  width?: number
  rightAligned?: boolean
  /** When set, the popover scrolls internally instead of growing past the viewport. */
  maxHeight?: number
}): JSX.Element {
  return (
    <div
      style={{
        ...POPOVER_STYLE,
        width,
        padding: '6px',
        ...(rightAligned ? { right: 0, left: 'auto' } : {}),
        ...(maxHeight ? { maxHeight, overflowY: 'auto' } : {}),
      }}
    >
      {children}
    </div>
  )
}

/** Popover row item (button) shared by dropdowns. */
function MenuItem({
  active = false,
  onClick,
  children,
  style,
}: {
  active?: boolean
  onClick: () => void
  children: ReactNode
  style?: CSSProperties
}): JSX.Element {
  return (
    <button
      type="button"
      onMouseDown={(e) => {
        e.preventDefault()
        onClick()
      }}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        width: '100%',
        padding: '6px 8px',
        borderRadius: '6px',
        border: 'none',
        backgroundColor: active ? 'var(--primary)' : 'transparent',
        color: active ? 'var(--primary-foreground)' : 'var(--foreground)',
        fontSize: '12px',
        cursor: 'pointer',
        textAlign: 'left',
        fontFamily: 'inherit',
        transition: 'background-color 150ms',
        ...style,
      }}
      onMouseEnter={(e) => {
        if (!active) e.currentTarget.style.backgroundColor = 'var(--secondary)'
      }}
      onMouseLeave={(e) => {
        if (!active) e.currentTarget.style.backgroundColor = 'transparent'
      }}
    >
      {children}
    </button>
  )
}

// ─── Constants for the toolbar dropdowns ────────────────────────────────────

const FONT_FAMILIES = [
  { label: 'Times New Roman', value: 'Times New Roman', fontStyle: "'Times New Roman', Times, serif" },
  { label: 'Inter',           value: 'Inter',           fontStyle: "'Inter', sans-serif" },
  { label: 'Geist Sans',      value: 'Geist',           fontStyle: "'Geist', sans-serif" },
  { label: 'Roboto',         value: 'Roboto',          fontStyle: "'Roboto', sans-serif" },
  { label: 'Outfit',         value: 'Outfit',          fontStyle: "'Outfit', sans-serif" },
  { label: 'Lora',           value: 'Lora',            fontStyle: "'Lora', serif" },
  { label: 'Merriweather',   value: 'Merriweather',    fontStyle: "'Merriweather', serif" },
  { label: 'Arial',          value: 'Arial',           fontStyle: 'Arial, sans-serif' },
  { label: 'Georgia',        value: 'Georgia',         fontStyle: 'Georgia, serif' },
  { label: 'Courier New',    value: 'Courier New',     fontStyle: "'Courier New', monospace" },
  { label: 'JetBrains Mono', value: 'JetBrains Mono',  fontStyle: "'JetBrains Mono', monospace" },
]

const FONT_SIZES = [9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48]

const PRESET_COLORS = [
  '#000000', '#374151', '#6b7280', '#9ca3af', '#ffffff',
  '#dc2626', '#ea580c', '#d97706', '#16a34a', '#0284c7',
  '#2563eb', '#4f46e5', '#7c3aed', '#c026d3', '#e11d48',
]

const PRESET_HIGHLIGHTS = [
  'transparent', '#fef08a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#fed7aa', '#ddd6fe',
]

// ─── Toolbar component ──────────────────────────────────────────────────────

interface ToolbarProps {
  editor: Editor | null
  onFormatApplied?: (action: string, payload?: BehaviorEventPayload) => void
  pageSize: PageSizeKey
  onPageSizeChange: (size: PageSizeKey) => void
  margins: MarginValues
  onMarginsChange: (m: MarginValues) => void
  orientation: PageOrientation
  onOrientationChange: (value: PageOrientation) => void
  onImportComplete?: (
    htmlContent: string,
    title?: string,
    layout?: {
      pageSize?: PageSizeKey
      margins?: MarginValues
      orientation?: PageOrientation
      headerContent?: string
      footerContent?: string
    }
  ) => void
  headerContent: string
  footerContent: string
  onHeaderChange: (value: string) => void
  onFooterChange: (value: string) => void
  showHeader: boolean
  showFooter: boolean
  onShowHeaderChange: (value: boolean) => void
  onShowFooterChange: (value: boolean) => void
  headerNumberFormat: PageNumberFormat
  footerNumberFormat: PageNumberFormat
  onHeaderNumberFormatChange: (value: PageNumberFormat) => void
  onFooterNumberFormatChange: (value: PageNumberFormat) => void
  /** Horizontal placement of the header line (left, center, right, split). */
  headerPlacement: HeaderFooterPlacement
  footerPlacement: HeaderFooterPlacement
  onHeaderPlacementChange: (value: HeaderFooterPlacement) => void
  onFooterPlacementChange: (value: HeaderFooterPlacement) => void
  /** Distance from the page edge to the header/footer, in inches. */
  headerMarginIn: number
  footerMarginIn: number
  onHeaderMarginChange: (value: number) => void
  onFooterMarginChange: (value: number) => void
  /** Omit headers/footers on the title page. */
  differentFirstPage: boolean
  onDifferentFirstPageChange: (value: boolean) => void
  documentTitle?: string
  onApplyStyle: (format: string) => void
  onApplyPreset: (key: string) => void
  activePreset: string | null
  /** IEEE-only: show two pages side by side as a connected spread. */
  spreadPreview?: boolean
  onSpreadPreviewChange?: (value: boolean) => void
  /** Visual canvas zoom (1 = 100%). Layout and pagination are unaffected. */
  zoomLevel?: number
  onZoomLevelChange?: (level: number) => void
  /** Show non-printing alignment gridlines over each page's text area. */
  showGridlines?: boolean
  onShowGridlinesChange?: (show: boolean) => void
  /** Page Setup field to open and focus when the request changes. */
  pageSetupFocusRequest?: 'header' | 'footer' | null
  /** Called after a focus request has been handled so the host can clear it. */
  onPageSetupFocusHandled?: () => void
  /** Opens Page Setup → Captions (the document's caption placement and style). */
  onOpenCaptionSettings?: () => void
  onOpenPersonalization?: () => void
  /**
   * A document split into tabs asks which tabs to export first: returning true means the host
   * took the export over (see ExportTabsDialog); otherwise the open editor is exported as before.
   */
  onExportRequest?: (format: 'word' | 'ieeeWord' | 'thesisWord' | 'pdf' | 'html' | 'print') => boolean
  /** "Save to Google Drive" and its sync toggle in the export menu. */
  driveActions?: ToolbarExportActions['drive']
  /**
   * Set for a document split into tabs: importing a file into it and the IEEE restructure replace
   * the whole body, so they say why they are unavailable (this message) instead of running.
   */
  wholeBodyActionsBlocked?: string | null
  onBlockedAction?: (message: string) => void
  /** Document-type (genre) badge rendered at the start of the right-hand cluster. */
  genreBadge?: ReactNode
  /** Opens a confirmation modal to create a new IEEE copy without modifying this document. */
  onConvertToIeeeCopy?: () => void
}

/**
 * Vercel-styled formatting toolbar. Every control drives TipTap through
 * `editor.chain().focus().<command>().run()` — no DOM editing here.
 */
export function TiptapToolbar({
  editor,
  onFormatApplied,
  pageSize,
  onPageSizeChange,
  margins,
  onMarginsChange,
  orientation,
  onOrientationChange,
  onImportComplete,
  headerContent,
  footerContent,
  onHeaderChange,
  onFooterChange,
  showHeader,
  showFooter,
  onShowHeaderChange,
  onShowFooterChange,
  headerNumberFormat,
  footerNumberFormat,
  onHeaderNumberFormatChange,
  onFooterNumberFormatChange,
  headerPlacement,
  footerPlacement,
  onHeaderPlacementChange,
  onFooterPlacementChange,
  headerMarginIn,
  footerMarginIn,
  onHeaderMarginChange,
  onFooterMarginChange,
  differentFirstPage,
  onDifferentFirstPageChange,
  documentTitle = 'Untitled Document',
  onApplyStyle,
  onApplyPreset,
  activePreset,
  genreBadge,
  spreadPreview = false,
  onSpreadPreviewChange,
  zoomLevel = 1,
  onZoomLevelChange,
  showGridlines = false,
  onShowGridlinesChange,
  pageSetupFocusRequest = null,
  onPageSetupFocusHandled,
  onOpenCaptionSettings,
  onOpenPersonalization,
  onExportRequest,
  driveActions,
  wholeBodyActionsBlocked = null,
  onBlockedAction,
  onConvertToIeeeCopy,
}: ToolbarProps): JSX.Element {
  const [activeTab, setActiveTab] = useState<'home' | 'insert' | 'styles'>('home')
  /** Ribbon folded to its tab strip, for more writing space on short screens (Ctrl+F1, as in Word). */
  const [ribbonCollapsed, setRibbonCollapsed] = useState<boolean>(readRibbonCollapsed)
  const toggleRibbon = useCallback((): void => {
    setRibbonCollapsed((current) => {
      writeRibbonCollapsed(!current)
      return !current
    })
  }, [])
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.ctrlKey && event.key === 'F1') {
        event.preventDefault()
        toggleRibbon()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleRibbon])
  const [openFont, setOpenFont] = useState(false)
  const [openStyles, setOpenStyles] = useState(false)
  const [openSize, setOpenSize] = useState(false)
  const [openColor, setOpenColor] = useState(false)
  const [openHighlight, setOpenHighlight] = useState(false)
  const [openTableMenu, setOpenTableMenu] = useState(false)
  const [openCalloutMenu, setOpenCalloutMenu] = useState(false)
  const [openPageSetup, setOpenPageSetup] = useState(false)
  const [spaceBefore, setSpaceBefore] = useState(0)
  const [spaceAfter, setSpaceAfter] = useState(0)
  const [ieeePreviewHtml, setIeeePreviewHtml] = useState<string | null>(null)
  const [columnsDraft, setColumnsDraft] = useState(false)
  const [restructureOpen, setRestructureOpen] = useState(false)
  const isIeee = basePresetKey(activePreset) === 'ieee'

  // Pages on the canvas, read from the pagination DOM (debounced): the spread
  // view re-lays every page out in a grid, which lags on long documents.
  const [pageCount, setPageCount] = useState(1)
  useEffect(() => {
    if (!editor) return
    let timer: ReturnType<typeof setTimeout> | null = null
    const sync = (): void => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        if (editor.isDestroyed) return
        setPageCount(editor.view.dom.querySelectorAll('.rm-page-break').length || 1)
      }, 150)
    }
    sync()
    editor.on('update', sync)
    editor.on('create', sync)
    return () => {
      if (timer) clearTimeout(timer)
      editor.off('update', sync)
      editor.off('create', sync)
    }
  }, [editor])
  const SPREAD_MAX_PAGES = 4
  const spreadAllowed = isIeee && pageCount <= SPREAD_MAX_PAGES
  useEffect(() => {
    if (spreadPreview && !spreadAllowed) onSpreadPreviewChange?.(false)
  }, [spreadPreview, spreadAllowed, onSpreadPreviewChange])

  // Menus that only hold the editor (bubble, floating) apply preset-aware styles through this.
  useEffect(() => {
    if (editor) setEditorPresetKey(editor, activePreset)
  }, [editor, activePreset])

  /** Flips the IEEE two-column draft view: pagination off + columns on, or back. */
  const toggleColumnsDraft = (): void => {
    if (!editor) return
    const next = !columnsDraft
    if (next) {
      editor.commands.disablePagination()
    } else {
      editor.commands.enablePagination()
    }
    editor.commands.setColumnsDraft(next)
    setColumnsDraft(next)
  }
  const [isImporting, setIsImporting] = useState(false)
  // The running in-editor import, so Cancel can stop it before it replaces the document.
  const importAbortRef = useRef<AbortController | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const toolbarRef = useRef<HTMLDivElement>(null)
  const headerInputRef = useRef<HTMLInputElement>(null)
  const footerInputRef = useRef<HTMLInputElement>(null)

  // Re-render when what the ribbon shows changes (active marks, the block's type and settings, the
  // lists/tables around the caret, undo/redo), not on every keystroke: each React render measures
  // the selection across the whole editor, which made typing in a long manuscript lag.
  useEditorState({
    editor,
    selector: ({ editor: ed }) => (ed ? toolbarSignature(ed) : ''),
  })

  /** The table, figure or equation the caret is in or on (it can run across both IEEE columns), if any. */
  const fullSpanTarget = editor ? spanTarget(editor.state) : null

  // Report image resizes for behavior tracking. Assigned to per-editor storage
  // because the shared extension array is built once at module scope, so the
  // handler cannot be passed as a static extension option.
  useEffect(() => {
    // An editor being replaced (another document tab, a reload) can already be destroyed here, and
    // a destroyed editor has no extension storage left.
    const behavior = editor && !editor.isDestroyed ? editor.storage.imageResizeBehavior : undefined
    if (!behavior) return
    behavior.onResize = (report) => {
      onFormatApplied?.('image_resize', {
        contextNode: 'image',
        imageWidth: report.width,
        imageHeight: report.height,
        imageAlignment: report.alignment,
      })
    }
    return () => {
      behavior.onResize = null
    }
  }, [editor, onFormatApplied])

  // Close all popovers when clicking outside the toolbar.
  useEffect(() => {
    function handleClickOutside(e: MouseEvent): void {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        closeAllMenus()
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  function closeAllMenus(): void {
    setOpenFont(false)
    setOpenStyles(false)
    setOpenSize(false)
    setOpenColor(false)
    setOpenHighlight(false)
    setOpenTableMenu(false)
    setOpenPageSetup(false)
  }

  // Canvas double-click requests (Bug 3): open Page Setup and focus the
  // header or footer text field the user double-clicked on the page.
  useEffect(() => {
    if (!pageSetupFocusRequest) return
    closeAllMenus()
    setOpenPageSetup(true)
    const timer = setTimeout(() => {
      const input = pageSetupFocusRequest === 'header' ? headerInputRef.current : footerInputRef.current
      input?.focus()
      input?.select()
      onPageSetupFocusHandled?.()
    }, 60)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageSetupFocusRequest, onPageSetupFocusHandled])

  /**
   * Run a TipTap command and report the action for behavior tracking.
   * `payload` carries structured-object context (table shape, image size) for
   * the full-spectrum learning pipeline. Pass a function to snapshot the editor
   * AFTER the command runs, which is what structural actions need: a
   * table_row_add should record the resulting size, not the previous one.
   */
  function run(
    actionName: string,
    command: () => void,
    payload?: BehaviorEventPayload | (() => BehaviorEventPayload | undefined)
  ): void {
    command()
    const resolved = typeof payload === 'function' ? payload() : payload
    onFormatApplied?.(actionName, resolved)
  }

  /** Table dimensions for the table containing the selection, if any. */
  function tableShapePayload(): BehaviorEventPayload | undefined {
    const shape = editor ? snapshotTableShape(editor) : undefined
    return shape ? { contextNode: 'table', ...shape } : undefined
  }

  /**
   * Full table context, snapshotted after the command runs so a header toggle
   * reports the header state it produced rather than the previous one.
   */
  function tableContextPayload(): BehaviorEventPayload | undefined {
    const context = editor ? snapshotTableContext(editor) : undefined
    return context ? { contextNode: 'table', ...context } : undefined
  }

  /**
   * Live table context for the toolbar: drives the header-toggle and alignment
   * labels. Read during render, after the transaction, so the menu reflects the
   * current selection rather than the state before the last action.
   */
  const tableContext = useMemo(
    () => (editor ? snapshotTableContext(editor) : undefined),
    [editor, editor?.state]
  )

  /** The callout variant of the blockquote the cursor is in, if any. */
  const currentCallout = useMemo<CalloutVariant | null>(() => {
    if (!editor || editor.isDestroyed) return null
    const { $from } = editor.state.selection
    for (let depth = $from.depth; depth > 0; depth -= 1) {
      const node = $from.node(depth)
      if (node.type.name === 'blockquote' && node.attrs.calloutType) {
        return node.attrs.calloutType as CalloutVariant
      }
    }
    return null
  }, [editor, editor?.state])

  /**
   * Indenting inside a blockquote is reported as the structural action
   * blockquote_indent so the model can learn it separately from list nesting.
   */
  function indentActionName(base: 'indent' | 'outdent'): string {
    if (base === 'indent' && editor && !editor.isDestroyed && editor.isActive('blockquote')) {
      return 'blockquote_indent'
    }
    return base
  }

  /**
   * Insert an image and report its real pixel size to the behavior pipeline.
   * The image is preloaded first because a freshly inserted node has no
   * measured size yet, and the dimensions are what the ML features learn from.
   * A failed or cross-origin-blocked load still inserts the image and reports
   * the action without dimensions.
   */
  function insertImageFromUrl(url: string): void {
    const insert = (payload: BehaviorEventPayload): void => {
      run('insert_image', () => editor?.chain().focus().setImage({ src: url }).run(), payload)
    }

    const probe = new Image()
    probe.onload = () => {
      insert({
        contextNode: 'image',
        imageWidth: probe.naturalWidth || undefined,
        imageHeight: probe.naturalHeight || undefined,
      })
    }
    probe.onerror = () => insert({ contextNode: 'image' })
    probe.src = url
  }

  /**
   * Insert a picked image file: upload it to storage and insert the returned
   * URL; if the upload fails (offline, storage error), fall back to embedding
   * the file as a data URL so the image is never lost.
   */
  async function handleImageFileSelected(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      // Uploaded as the open document's picture; embedded only when the upload could not be sent.
      const url = await storePicture(file)
      if (url) insertImageFromUrl(url)
    } catch (error) {
      window.alert(error instanceof PictureRefusedError ? error.message : 'Could not read or upload this image. Please try another file.')
    }
  }

  /** Blockquote context for a structural indent, when applicable. */
  function blockquoteContextPayload(): BehaviorEventPayload | undefined {
    if (!editor || editor.isDestroyed || !editor.isActive('blockquote')) return undefined
    return { contextNode: 'blockquote' }
  }

  const isActive = (mark: string | Record<string, unknown>): boolean =>
    editor ? editor.isActive(mark) : false

  const currentStyleKey = getCurrentStyleKey(editor)

  const currentFontFamily = (() => {
    if (!editor) return 'Times New Roman'
    const ff = editor.getAttributes('textStyle').fontFamily as string | undefined
    // Imported text carries a whole CSS stack ("'Times New Roman', 'Times New Roman', serif"): the
    // font the user chose is its first name.
    const first = ff?.split(',')[0]?.trim().replace(/^["']+|["']+$/g, '')
    return first || 'Times New Roman'
  })()

  const currentFontSize = (() => {
    if (!editor) return 11
    const fs = editor.getAttributes('textStyle').fontSize as string | undefined
    if (!fs) return 11
    const ptMatch = fs.match(/([\d.]+)pt/)
    if (ptMatch) return Math.round(parseFloat(ptMatch[1]))
    const pxMatch = fs.match(/([\d.]+)px/)
    if (pxMatch) return Math.round((parseFloat(pxMatch[1]) * 72) / 96)
    return 11
  })()

  const currentColor =
    (editor?.getAttributes('textStyle').color as string | undefined) || '#000000'
  const currentHighlight =
    (editor?.getAttributes('highlight').color as string | undefined) || 'transparent'

  /** Upload a document (.docx/.pdf/.txt/.html) via the backend, then inject HTML. */
  async function handleFileSelected(e: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = e.target.files?.[0]
    if (!file) return

    setIsImporting(true)
    const controller = new AbortController()
    importAbortRef.current = controller
    try {
      const importedDoc = await api.documents.import(file, controller.signal)
      if (controller.signal.aborted) return
      if (importedDoc?.content && editor) {
        const content = clampImageWidthsInHtml(
          importedDoc.content,
          printableWidthPx(importedDoc.page_size, importedDoc.margins)
        )
        editor.commands.setContent(content, { emitUpdate: true })
        onImportComplete?.(content, importedDoc.title, {
          pageSize: importedDoc.page_size,
          margins: importedDoc.margins,
          orientation: importedDoc.orientation,
          headerContent: importedDoc.header_content,
          footerContent: importedDoc.footer_content,
        })
      }
    } catch (error) {
      // Cancelled: the document stays as it was.
      if (controller.signal.aborted) return
      console.error('File import failed:', error)
      const reader = new FileReader()
      reader.onload = (event) => {
        const result = event.target?.result as string
        if (result && editor) {
          if (file.name.endsWith('.html') || file.name.endsWith('.htm')) {
            editor.commands.setContent(
              clampImageWidthsInHtml(result, printableWidthPx(pageSize, margins)),
              { emitUpdate: true }
            )
          } else {
            editor.commands.setContent(
              `<p>${result.replace(/\n\n/g, '</p><p>').replace(/\n/g, '<br/>')}</p>`,
              { emitUpdate: true }
            )
          }
          onImportComplete?.(editor.getHTML(), file.name.replace(/\.[^/.]+$/, ''))
        }
      }
      reader.readAsText(file)
    } finally {
      if (importAbortRef.current === controller) importAbortRef.current = null
      setIsImporting(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  return (
    <div
      ref={toolbarRef}
      className={`intellidocs-toolbar${ribbonCollapsed ? ' is-collapsed' : ''}`}
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        gap: '0px',
        padding: '6px 12px',
        minHeight: '44px',
        backgroundColor: 'color-mix(in srgb, var(--card) 85%, transparent)',
        backdropFilter: 'blur(12px)',
        zIndex: 50,
        fontSize: '13px',
        userSelect: 'none',
        ...SHADOW_BORDER,
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".docx,.doc,.pdf,.txt,.html,.htm"
        style={{ display: 'none' }}
        onChange={(e) => void handleFileSelected(e)}
      />

      {/* Modern ribbon tab strip: Home | Insert | Styles */}
      <div className="ribbon-tabs flex items-center gap-1.5 w-full pb-2 mb-2 border-b border-border/60">
        {(['home', 'insert', 'styles'] as const).map((tabName) => (
          <button
            key={tabName}
            type="button"
            onMouseDown={(e) => {
              e.preventDefault()
              closeAllMenus()
              setActiveTab(tabName)
              // Picking a tab on a collapsed ribbon opens it again.
              if (ribbonCollapsed) toggleRibbon()
            }}
            title={tabName === 'home' ? 'Text editing and formatting' : tabName === 'insert' ? 'Insert content into the document' : 'Styles and academic presets'}
            className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer border-none transition-all capitalize ${
              activeTab === tabName
                ? 'bg-primary/10 text-primary shadow-xs'
                : 'bg-transparent text-muted-foreground hover:bg-secondary/70 hover:text-foreground'
            }`}
          >
            {tabName}
          </button>
        ))}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault()
            closeAllMenus()
            toggleRibbon()
          }}
          title={ribbonCollapsed ? 'Show the toolbar (Ctrl+F1)' : 'Hide the toolbar for more writing space (Ctrl+F1)'}
          aria-label={ribbonCollapsed ? 'Show the toolbar' : 'Hide the toolbar'}
          aria-expanded={!ribbonCollapsed}
          className="ml-auto inline-flex items-center justify-center size-7 rounded-md border-none bg-transparent text-muted-foreground hover:bg-secondary/70 hover:text-foreground cursor-pointer"
        >
          {ribbonCollapsed ? <ChevronDown className="size-4" /> : <ChevronUp className="size-4" />}
        </button>
      </div>

      {/* One tool row: the active tab's controls on the left, document actions on the right. */}
      <div
        className="ribbon-row"
        data-testid="ribbon-row"
        // Wraps only when it does not fit (a 1024px window with the side panel open): on one line the
        // last controls (Page setup, Export) were off screen and scrolled the whole page sideways.
        style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px', minWidth: 0, width: '100%' }}
      >
      {/* Home tab — text editing and formatting */}
      <div
        style={{
          display: activeTab === 'home' ? 'contents' : 'none',
        }}
      >
      {/* History */}
      <div style={GROUP_STYLE}>
        <ToolButton
          icon={Undo2}
          title="Undo (Ctrl+Z)"
          disabled={!editor?.can().undo()}
          onClick={() => run('undo', () => editor?.chain().focus().undo().run())}
        />
        <ToolButton
          icon={Redo2}
          title="Redo (Ctrl+Y)"
          disabled={!editor?.can().redo()}
          onClick={() => run('redo', () => editor?.chain().focus().redo().run())}
        />
      </div>

      <Divider />

      {/* Styles gallery — Word-style tiles; "More styles" lists every style at any width */}
      <div role="group" aria-label="Styles" style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '4px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            overflow: 'hidden',
            // Narrower on laptops and lab monitors (see .intellidocs-toolbar in index.css); whole tiles only.
            maxWidth: 'var(--style-gallery-max, 392px)',
          }}
        >
          {STYLE_GALLERY.slice(0, 5).map((item) => (
            <StyleTile
              key={item.format}
              item={item}
              active={currentStyleKey === item.styleKey}
              disabled={!editor}
              onApply={() => run(`style_${item.format}`, () => onApplyStyle?.(item.format))}
            />
          ))}
        </div>
        <button
          type="button"
          title="More styles"
          aria-label="More styles"
          aria-expanded={openStyles}
          disabled={!editor}
          onMouseDown={(e) => {
            e.preventDefault()
            const next = !openStyles
            closeAllMenus()
            setOpenStyles(next)
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '20px',
            height: '36px',
            borderRadius: '6px',
            border: '1px solid var(--border)',
            backgroundColor: openStyles ? 'var(--accent-subtle)' : 'var(--card)',
            color: 'var(--muted-foreground)',
            cursor: editor ? 'pointer' : 'default',
            padding: 0,
          }}
        >
          <ChevronDown style={{ width: '12px', height: '12px' }} />
        </button>
        {openStyles && (
          <Popover width={220}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', padding: '4px' }}>
              {STYLE_GALLERY.map((item) => (
                <StyleTile
                  key={item.format}
                  item={item}
                  wide
                  active={currentStyleKey === item.styleKey}
                  disabled={!editor}
                  onApply={() => {
                    closeAllMenus()
                    run(`style_${item.format}`, () => onApplyStyle?.(item.format))
                  }}
                />
              ))}
            </div>
          </Popover>
        )}
      </div>

      <Divider />

      {/* Font family, text color, highlight, size */}
      <div style={GROUP_STYLE}>
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault()
              const next = !openFont
              closeAllMenus()
              setOpenFont(next)
            }}
            title="Font Family"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              height: '28px',
              padding: '0 8px',
              borderRadius: '6px',
              border: 'none',
              backgroundColor: 'transparent',
              color: 'var(--foreground)',
              fontSize: '12px',
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            <span
              style={{
                fontFamily:
                  FONT_FAMILIES.find((f) => f.value === currentFontFamily)?.fontStyle,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: '120px',
              }}
            >
              {currentFontFamily}
            </span>
            <ChevronDown style={{ width: '12px', height: '12px', opacity: 0.5 }} />
          </button>

          {openFont && (
            <Popover width={176}>
              <div style={{ maxHeight: '224px', overflowY: 'auto' }}>
                {FONT_FAMILIES.map((font) => (
                  <MenuItem
                    key={font.value}
                    active={currentFontFamily === font.value}
                    onClick={() => {
                      closeAllMenus()
                      run('font_family', () => editor?.chain().focus().setFontFamily(font.value).run())
                    }}
                  >
                    <span style={{ fontFamily: font.fontStyle }}>{font.label}</span>
                    {currentFontFamily === font.value && <Check style={{ width: '14px', height: '14px' }} />}
                  </MenuItem>
                ))}
              </div>
            </Popover>
          )}
        </div>

        {/* Text color + highlight, beside the font they colour */}
        <div style={{ position: 'relative' }}>
          <ToolButton
            icon={Palette}
            title="Text Color"
            indicatorColor={currentColor}
            onClick={() => {
              const next = !openColor
              closeAllMenus()
              setOpenColor(next)
            }}
          />
          {openColor && (
            <Popover width={120}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '6px' }}>
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    title={c}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      closeAllMenus()
                      run('font_color', () => editor?.chain().focus().setColor(c).run())
                    }}
                    style={{
                      width: '20px',
                      height: '20px',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: c,
                      ...SHADOW_BORDER,
                      cursor: 'pointer',
                      transition: 'transform 120ms',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.1)')}
                    onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
                  />
                ))}
              </div>
            </Popover>
          )}
        </div>

        <div style={{ position: 'relative' }}>
          <ToolButton
            icon={Highlighter}
            title="Highlight Color"
            indicatorColor={currentHighlight}
            onClick={() => {
              const next = !openHighlight
              closeAllMenus()
              setOpenHighlight(next)
            }}
          />
          {openHighlight && (
            <Popover width={120}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
                {PRESET_HIGHLIGHTS.map((hl) => (
                  <button
                    key={hl}
                    type="button"
                    title={hl === 'transparent' ? 'No Highlight' : hl}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      closeAllMenus()
                      run('highlight', () => editor?.chain().focus().toggleHighlight({ color: hl }).run())
                    }}
                    style={{
                      width: '20px',
                      height: '20px',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: hl === 'transparent' ? 'var(--background)' : hl,
                      ...SHADOW_BORDER,
                      cursor: 'pointer',
                      transition: 'transform 120ms',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.1)')}
                    onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
                  />
                ))}
              </div>
            </Popover>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '2px',
            paddingLeft: '6px',
            borderLeft: '1px solid var(--border)',
          }}
        >
          <button
            type="button"
            title="Decrease Font Size"
            onMouseDown={(e) => {
              e.preventDefault()
              const nextSize = Math.max(8, currentFontSize - 1)
              run('font_size', () => editor?.chain().focus().setFontSize(`${nextSize}pt`).run())
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '24px',
              height: '24px',
              borderRadius: '4px',
              border: 'none',
              backgroundColor: 'transparent',
              color: 'var(--muted-foreground)',
              cursor: 'pointer',
            }}
          >
            <Minus style={{ width: '12px', height: '12px' }} />
          </button>

          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault()
                const next = !openSize
                closeAllMenus()
                setOpenSize(next)
              }}
              style={{
                height: '24px',
                padding: '0 6px',
                borderRadius: '4px',
                border: 'none',
                backgroundColor: 'transparent',
                color: 'var(--foreground)',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              {currentFontSize}pt
            </button>

            {openSize && (
              <Popover width={72}>
                <div style={{ maxHeight: '192px', overflowY: 'auto' }}>
                  {FONT_SIZES.map((size) => (
                    <MenuItem
                      key={size}
                      active={currentFontSize === size}
                      onClick={() => {
                        closeAllMenus()
                        run('font_size', () => editor?.chain().focus().setFontSize(`${size}pt`).run())
                      }}
                      style={{ justifyContent: 'center' }}
                    >
                      {size} pt
                    </MenuItem>
                  ))}
                </div>
              </Popover>
            )}
          </div>

          <button
            type="button"
            title="Increase Font Size"
            onMouseDown={(e) => {
              e.preventDefault()
              const nextSize = Math.min(72, currentFontSize + 1)
              run('font_size', () => editor?.chain().focus().setFontSize(`${nextSize}pt`).run())
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '24px',
              height: '24px',
              borderRadius: '4px',
              border: 'none',
              backgroundColor: 'transparent',
              color: 'var(--muted-foreground)',
              cursor: 'pointer',
            }}
          >
            <Plus style={{ width: '12px', height: '12px' }} />
          </button>
        </div>
      </div>

      <Divider />

      {/* Inline formatting */}
      <div style={GROUP_STYLE}>
        <ToolButton
          icon={Bold}
          title="Bold (Ctrl+B)"
          active={isActive('bold')}
          onClick={() => run('bold', () => editor?.chain().focus().toggleBold().run())}
        />
        <ToolButton
          icon={Italic}
          title="Italic (Ctrl+I)"
          active={isActive('italic')}
          onClick={() => run('italic', () => editor?.chain().focus().toggleItalic().run())}
        />
        <ToolButton
          icon={UnderlineIcon}
          title="Underline (Ctrl+U)"
          active={isActive('underline')}
          onClick={() => run('underline', () => editor?.chain().focus().toggleUnderline().run())}
        />
        <ToolButton
          icon={Strikethrough}
          title="Strikethrough"
          active={isActive('strike')}
          onClick={() => run('strikethrough', () => editor?.chain().focus().toggleStrike().run())}
        />
        <ToolButton
          icon={SuperscriptIcon}
          title="Superscript"
          active={isActive('superscript')}
          onClick={() => run('superscript', () => editor?.chain().focus().toggleSuperscript().run())}
        />
        <ToolButton
          icon={SubscriptIcon}
          title="Subscript"
          active={isActive('subscript')}
          onClick={() => run('subscript', () => editor?.chain().focus().toggleSubscript().run())}
        />
      </div>

      <Divider />


      {/* Alignment, lists, indent */}
      <div style={GROUP_STYLE}>
        <ToolButton
          icon={AlignLeft}
          title="Align Left"
          active={isActive({ textAlign: 'left' })}
          onClick={() => run('align_left', () => editor?.chain().focus().setTextAlign('left').run())}
        />
        <ToolButton
          icon={AlignCenter}
          title="Align Center"
          active={isActive({ textAlign: 'center' })}
          onClick={() => run('align_center', () => editor?.chain().focus().setTextAlign('center').run())}
        />
        <ToolButton
          icon={AlignRight}
          title="Align Right"
          active={isActive({ textAlign: 'right' })}
          onClick={() => run('align_right', () => editor?.chain().focus().setTextAlign('right').run())}
        />
        <ToolButton
          icon={AlignJustify}
          title="Justify"
          active={isActive({ textAlign: 'justify' })}
          onClick={() => run('align_justify', () => editor?.chain().focus().setTextAlign('justify').run())}
        />
        <ToolButton
          icon={List}
          title="Bullet List"
          active={isActive('bulletList')}
          onClick={() => run('bullet_list', () => editor && (toggleListInSelectedCells(editor, 'bulletList') || editor.chain().focus().toggleBulletList().run()))}
        />
        <ToolButton
          icon={ListOrdered}
          title="Numbered List"
          active={isActive('orderedList')}
          onClick={() => run('ordered_list', () => editor && (toggleListInSelectedCells(editor, 'orderedList') || editor.chain().focus().toggleOrderedList().run()))}
        />
        <ToolButton
          icon={Outdent}
          title="Outdent"
          onClick={() =>
            run('outdent', () => editor?.chain().focus().outdent().run(), blockquoteContextPayload)
          }
        />
        <ToolButton
          icon={Indent}
          title="Indent"
          onClick={() =>
            run(indentActionName('indent'), () => editor?.chain().focus().indent().run())
          }
        />
      </div>

      <Divider />

      {/* Clear formatting lives in the Home tab */}
      <div style={GROUP_STYLE}>
        <ToolButton
          icon={RotateCcw}
          title="Clear Formatting"
          onClick={() =>
            run('clear_formatting', () => editor?.chain().focus().unsetAllMarks().clearNodes().run())
          }
        />
      </div>
      </div>

      {/* Insert tab — content that gets added to the document */}
      <div
        style={{
          display: activeTab === 'insert' ? 'contents' : 'none',
        }}
      >
      {/* Inserts, grouped as in Word: Tables | Illustrations | Blocks | Equations | File */}
      <RibbonGroup label="Tables">
        <div style={{ position: 'relative' }}>
          <ToolButton
            icon={TableIcon}
            title="Insert & Manage Table"
            active={isActive('table')}
            onClick={() => {
              const next = !openTableMenu
              closeAllMenus()
              setOpenTableMenu(next)
            }}
          />
          {openTableMenu && (
            <Popover width={240} maxHeight={420}>
              <InsertTablePicker
                onPick={(rows, cols) => {
                  closeAllMenus()
                  run(
                    'insert_table',
                    () => editor?.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run(),
                    { contextNode: 'table', tableRows: rows, tableCols: cols, tableHasHeader: true }
                  )
                }}
              />
              {editor?.isActive('table') && (
                <>
                  <hr style={{ margin: '4px 0', borderColor: 'var(--border)' }} />
                  {/* Style Presets */}
                  <div style={{ padding: '4px 8px', fontSize: '11px', fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase' }}>
                    Style Presets
                  </div>
                  {(['apa-three-line', 'ieee-grid', 'shaded-header', 'borderless', 'minimal'] as AcademicTableStyle[]).map((preset) => (
                    <MenuItem
                      key={preset}
                      active={tableContext?.tableStylePreset === preset}
                      onClick={() => {
                        closeAllMenus()
                        run('table_style_preset', () => editor?.chain().focus().setTableStylePreset(preset).run(), tableContextPayload)
                      }}
                    >
                      {preset.replace('-', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                    </MenuItem>
                  ))}
                  <hr style={{ margin: '4px 0', borderColor: 'var(--border)' }} />
                  {/* Rows & Columns */}
                  <div style={{ padding: '4px 8px', fontSize: '11px', fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase' }}>
                    Rows & Columns
                  </div>
                  <MenuItem
                    onClick={() => {
                      closeAllMenus()
                      run('table_row_add_before', () => editor?.chain().focus().addRowBefore().run(), tableShapePayload)
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Plus style={{ width: '14px', height: '14px' }} />
                      Add Row Above
                    </span>
                  </MenuItem>
                  <MenuItem
                    onClick={() => {
                      closeAllMenus()
                      run('table_row_add_after', () => editor?.chain().focus().addRowAfter().run(), tableShapePayload)
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Plus style={{ width: '14px', height: '14px' }} />
                      Add Row Below
                    </span>
                  </MenuItem>
                  <MenuItem
                    onClick={() => {
                      closeAllMenus()
                      run('table_col_add_before', () => editor?.chain().focus().addColumnBefore().run(), tableShapePayload)
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Plus style={{ width: '14px', height: '14px' }} />
                      Add Column Left
                    </span>
                  </MenuItem>
                  <MenuItem
                    onClick={() => {
                      closeAllMenus()
                      run('table_col_add_after', () => editor?.chain().focus().addColumnAfter().run(), tableShapePayload)
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Plus style={{ width: '14px', height: '14px' }} />
                      Add Column Right
                    </span>
                  </MenuItem>
                  <MenuItem
                    onClick={() => {
                      closeAllMenus()
                      run('table_row_delete', () => editor?.chain().focus().deleteRow().run(), tableShapePayload)
                    }}
                  >
                    Delete Row
                  </MenuItem>
                  <MenuItem
                    onClick={() => {
                      closeAllMenus()
                      run('table_col_delete', () => editor?.chain().focus().deleteColumn().run(), tableShapePayload)
                    }}
                  >
                    Delete Column
                  </MenuItem>
                  <hr style={{ margin: '4px 0', borderColor: 'var(--border)' }} />
                  {/* Cell Operations */}
                  <div style={{ padding: '4px 8px', fontSize: '11px', fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase' }}>
                    Cell Operations
                  </div>
                  <MenuItem
                    onClick={() => {
                      closeAllMenus()
                      run('table_merge_cells', () => editor?.chain().focus().mergeCells().run(), tableShapePayload)
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Merge style={{ width: '14px', height: '14px' }} />
                      Merge Cells
                    </span>
                  </MenuItem>
                  <MenuItem
                    onClick={() => {
                      closeAllMenus()
                      run('table_split_cell', () => editor?.chain().focus().splitCell().run(), tableShapePayload)
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <SplitSquare style={{ width: '14px', height: '14px' }} />
                      Split Cell
                    </span>
                  </MenuItem>
                  <hr style={{ margin: '4px 0', borderColor: 'var(--border)' }} />
                  {/* Headers */}
                  <div style={{ padding: '4px 8px', fontSize: '11px', fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase' }}>
                    Headers
                  </div>
                  <MenuItem
                    onClick={() => {
                      closeAllMenus()
                      run('table_header_row_toggle', () => editor?.chain().focus().toggleHeaderRow().run(), tableContextPayload)
                    }}
                    active={tableContext?.tableHasHeaderRow}
                  >
                    Toggle Header Row
                  </MenuItem>
                  <MenuItem
                    onClick={() => {
                      closeAllMenus()
                      run('table_header_col_toggle', () => editor?.chain().focus().toggleHeaderColumn().run(), tableContextPayload)
                    }}
                    active={tableContext?.tableHasHeaderColumn}
                  >
                    Toggle Header Column
                  </MenuItem>
                  <hr style={{ margin: '4px 0', borderColor: 'var(--border)' }} />
                  {/* Auto-fit */}
                  <div style={{ padding: '4px 8px', fontSize: '11px', fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase' }}>
                    Auto-fit
                  </div>
                  <MenuItem
                    onClick={() => {
                      closeAllMenus()
                      run('table_autofit_page', () => editor?.chain().focus().autoFitToPage().run(), tableShapePayload)
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Maximize2 style={{ width: '14px', height: '14px' }} />
                      Fit to Page Width
                    </span>
                  </MenuItem>
                  <MenuItem
                    onClick={() => {
                      closeAllMenus()
                      run('table_autofit_contents', () => editor?.chain().focus().autoFitToContents().run(), tableShapePayload)
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Minimize2 style={{ width: '14px', height: '14px' }} />
                      Auto-fit to Contents
                    </span>
                  </MenuItem>
                  <MenuItem
                    onClick={() => {
                      closeAllMenus()
                      run('table_equalize_columns', () => editor?.chain().focus().equalizeTableColumns().run(), tableShapePayload)
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Columns style={{ width: '14px', height: '14px' }} />
                      Equalize Columns
                    </span>
                  </MenuItem>
                  <hr style={{ margin: '4px 0', borderColor: 'var(--border)' }} />
                  {/* Cell Styling */}
                  <div style={{ padding: '4px 8px', fontSize: '11px', fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase' }}>
                    Cell Styling
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 8px', fontSize: '13px' }}>
                    <PaletteIcon style={{ width: '14px', height: '14px' }} />
                    Cell Fill
                  </div>
                  <CellFillPicker
                    inline
                    onPick={(color) => {
                      closeAllMenus()
                      if (editor) setCellFill(editor, color)
                    }}
                  />
                  {(['left', 'center', 'right'] as CellTextAlign[]).map((align) => {
                    const AlignIcon = align === 'left' ? AlignLeft : align === 'center' ? AlignCenter : AlignRight
                    return (
                      <MenuItem
                        key={align}
                        onClick={() => {
                          closeAllMenus()
                          if (editor) setCellTextAlign(editor, align)
                        }}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <AlignIcon style={{ width: '14px', height: '14px' }} />
                          {align === 'center' ? 'Center Cell Text' : `Align Cell Text ${align === 'left' ? 'Left' : 'Right'}`}
                        </span>
                      </MenuItem>
                    )
                  })}
                  <hr style={{ margin: '4px 0', borderColor: 'var(--border)' }} />
                  {/* Table Properties */}
                  <div style={{ padding: '4px 8px', fontSize: '11px', fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase' }}>
                    Table Properties
                  </div>
                  <MenuItem
                    onClick={() => {
                      closeAllMenus()
                      const next: TableAlignment =
                        tableContext?.tableAlignment === 'left' ? 'center' : 'left'
                      run('table_alignment_change', () => editor?.chain().focus().setTableAlignment(next).run(), tableContextPayload)
                    }}
                  >
                    {tableContext?.tableAlignment === 'left' ? 'Align Center' : 'Align Left'}
                  </MenuItem>
                  {tableContext?.tableAlignment === 'left' && (
                    <MenuItem
                      onClick={() => {
                        closeAllMenus()
                        run('table_alignment_change', () => editor?.chain().focus().setTableAlignment('right').run(), tableContextPayload)
                      }}
                    >
                      Align Right
                    </MenuItem>
                  )}
                  <MenuItem
                    onClick={() => {
                      closeAllMenus()
                      run('table_caption_add', () => editor?.chain().focus().insertCaption('table').run(), tableContextPayload)
                    }}
                  >
                    Add numbered caption
                  </MenuItem>
                  <hr style={{ margin: '4px 0', borderColor: 'var(--border)' }} />
                  <MenuItem
                    onClick={() => { closeAllMenus(); editor?.chain().focus().deleteTable().run() }}
                    style={{ color: 'var(--destructive)' }}
                  >
                    Delete Table
                  </MenuItem>
                </>
              )}
            </Popover>
          )}
        </div>

      </RibbonGroup>
      <Divider />
      <RibbonGroup label="Illustrations">
        <ToolButton
          icon={ImageIcon}
          title="Insert Image"
          onClick={() => imageInputRef.current?.click()}
        />
        <ToolButton
          icon={ImagePlus}
          title="Insert picture slot (a placeholder to fill later)"
          onClick={() => {
            const label = window.prompt('What goes in this picture slot?', 'Figure')
            if (label !== null) editor?.chain().focus().insertPictureSlot(label.trim() || 'Figure').run()
          }}
        />
        <ToolButton
          icon={Subtitles}
          title="Auto caption: add a numbered caption to every figure and table that has none"
          onClick={() => requestAutoCaption()}
        />
        <input
          ref={imageInputRef}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml"
          style={{ display: 'none' }}
          onChange={(e) => {
            void handleImageFileSelected(e)
          }}
        />
        {/* Image options live in the floating toolbar under a selected image, so the ribbon never changes with the selection. */}
      </RibbonGroup>
      <Divider />
      <RibbonGroup label="Blocks">
        {/* Callouts: a labelled blockquote variant, reported as callout_insert. */}
        <div style={{ position: 'relative' }}>
          <ToolButton
            icon={BadgeInfo}
            title="Callout"
            active={editor?.isActive('blockquote') && Boolean(currentCallout)}
            onClick={() => setOpenCalloutMenu((v) => !v)}
          />
          {openCalloutMenu && (
            <Popover width={180}>
              {CALLOUT_MENU.map(({ variant, label }) => (
                <MenuItem
                  key={variant}
                  onClick={() => {
                    closeAllMenus()
                    run(
                      'callout_insert',
                      () => editor?.chain().focus().setCallout(variant).run(),
                      { contextNode: 'callout', blockType: variant }
                    )
                  }}
                >
                  {label}
                </MenuItem>
              ))}
              {currentCallout && (
                <MenuItem
                  onClick={() => {
                    closeAllMenus()
                    run('callout_insert', () => editor?.chain().focus().clearCallout().run(), {
                      contextNode: 'blockquote',
                    })
                  }}
                  style={{ color: 'var(--muted-foreground)' }}
                >
                  Remove Callout
                </MenuItem>
              )}
            </Popover>
          )}
        </div>

        <ToolButton
          icon={HRLine}
          title="Horizontal Line"
          onClick={() => run('horizontal_rule', () => editor?.chain().focus().setHorizontalRule().run())}
        />
        <ToolButton
          icon={SeparatorHorizontal}
          title="Page Break"
          onClick={() => run('page_break', () => editor?.chain().focus().insertContent({ type: 'pageBreak' }).run())}
        />
      </RibbonGroup>
      <Divider />
      <RibbonGroup label="Equations">
        <ToolButton
          icon={Sigma}
          title="Math Equation (LaTeX block)"
          onClick={() =>
            run('math_block', () => {
              if (editor) insertMath(editor, 'block')
            })
          }
        />
      </RibbonGroup>
      <Divider />
      <RibbonGroup label="File">
        <button
          type="button"
          disabled={isImporting}
          onMouseDown={(e) => {
            e.preventDefault()
            if (wholeBodyActionsBlocked) {
              onBlockedAction?.(wholeBodyActionsBlocked)
              return
            }
            fileInputRef.current?.click()
          }}
          title={wholeBodyActionsBlocked ?? 'Import Document (.docx, .doc, .pdf, .txt, .html)'}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            height: '28px',
            padding: '0 10px',
            borderRadius: '6px',
            border: 'none',
            backgroundColor: 'transparent',
            color: 'var(--foreground)',
            fontSize: '12px',
            fontWeight: 500,
            cursor: isImporting ? 'not-allowed' : 'pointer',
            opacity: isImporting ? 0.5 : 1,
            fontFamily: 'inherit',
          }}
        >
          <FileUp style={{ width: '14px', height: '14px' }} />
          {isImporting ? 'Importing…' : 'Import File'}
        </button>
        {isImporting && (
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault()
              importAbortRef.current?.abort()
            }}
            title="Cancel import"
            data-testid="editor-import-cancel"
            style={{
              height: '24px',
              padding: '0 8px',
              borderRadius: '6px',
              border: '1px solid var(--border)',
              backgroundColor: 'transparent',
              color: 'var(--muted-foreground)',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            Cancel
          </button>
        )}

      </RibbonGroup>
      </div>

      {/* Styles tab — document styles and academic presets in one nav strip */}
      {activeTab === 'styles' && (
        <div style={{ display: 'inline-flex', alignItems: 'center' }}>
          <EditorStylesPanel
            editor={editor}
            currentStyleKey={currentStyleKey}
            onApplyStyle={onApplyStyle}
            onApplyPreset={onApplyPreset}
            activePreset={activePreset}
          />
        </div>
      )}

      <div style={{ flex: 1 }} />

      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginRight: '6px' }}>
        <IeeeLayoutMenu
          disabled={!editor}
          hasContent={Boolean(editor && !editor.isEmpty)}
          onRenumber={() =>
            run('ieee_numbering', () => {
              if (editor) applyIeeeNumbering(editor)
            })
          }
          onRestructure={() => {
            if (wholeBodyActionsBlocked) onBlockedAction?.(wholeBodyActionsBlocked)
            else setRestructureOpen(true)
          }}
          onConvertCopy={onConvertToIeeeCopy}
          onPreview={() => setIeeePreviewHtml(editor?.getHTML() ?? '')}
          columnsDraft={columnsDraft}
          onToggleColumnsDraft={() => toggleColumnsDraft()}
          fullSpanAvailable={Boolean(fullSpanTarget)}
          fullSpanActive={fullSpanTarget?.node.attrs.span === 'full'}
          onToggleFullSpan={() => editor?.chain().focus().toggleFullSpan().run()}
          spread={
            onSpreadPreviewChange
              ? { active: spreadPreview, allowed: spreadAllowed, onChange: onSpreadPreviewChange }
              : undefined
          }
        />
        {genreBadge}
      </div>
      <IeeeRestructureDialog
        open={restructureOpen}
        onOpenChange={setRestructureOpen}
        onConfirm={() => {
          if (!editor) return
          // One IEEE conversion of the plan's weekly allowance; at the limit the plan chooser opens instead.
          api.usage.consume('ieee_convert')
            .then(() => run('ieee_convert', () => convertToIeee(editor)))
            .catch((error: { status?: number }) => {
              if (error.status !== 402) run('ieee_convert', () => convertToIeee(editor))
            })
        }}
      />
      {ieeePreviewHtml !== null && (
        <IeeePrintPreview html={ieeePreviewHtml} onClose={() => setIeeePreviewHtml(null)} />
      )}

      {/* Page setup */}
      <div style={{ position: 'relative' }}>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault()
            const next = !openPageSetup
            closeAllMenus()
            if (next && editor) {
              const style = editor.getAttributes('paragraph').style as string | null
              setSpaceBefore(parseMarginPt(style, 'margin-top'))
              setSpaceAfter(parseMarginPt(style, 'margin-bottom'))
            }
            setOpenPageSetup(next)
          }}
          title="Page setup: size, margins, orientation, headers and footers"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            height: '28px',
            padding: '0 10px',
            borderRadius: '6px',
            border: 'none',
            ...SHADOW_BORDER,
            backgroundColor: 'transparent',
            color: 'var(--foreground)',
            fontSize: '12px',
            fontWeight: 500,
            cursor: 'pointer',
            fontFamily: 'inherit',
          }}
        >
          <SlidersHorizontal style={{ width: '14px', height: '14px', opacity: 0.7 }} />
          <span className="toolbar-label">Page setup</span>
          <ChevronDown style={{ width: '12px', height: '12px', opacity: 0.5 }} />
        </button>

        {openPageSetup && (
          <Popover width={300} rightAligned maxHeight={440}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '10px',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    color: 'var(--muted-foreground)',
                    marginBottom: '6px',
                  }}
                >
                  Orientation
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '4px' }}>
                  {(['portrait', 'landscape'] as PageOrientation[]).map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => onOrientationChange(value)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        height: '30px',
                        padding: '0 8px',
                        borderRadius: '6px',
                        border: 'none',
                        ...SHADOW_BORDER,
                        backgroundColor: orientation === value ? 'var(--primary)' : 'transparent',
                        color: orientation === value ? 'var(--primary-foreground)' : 'var(--foreground)',
                        fontSize: '12px',
                        textTransform: 'capitalize',
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                      }}
                    >
                      {value === 'portrait' ? (
                        <svg width="10" height="14" viewBox="0 0 10 14" fill="none" style={{ flexShrink: 0 }}>
                          <rect x="0.75" y="0.75" width="8.5" height="12.5" rx="1" stroke="currentColor" strokeWidth="1.2" />
                        </svg>
                      ) : (
                        <svg width="14" height="10" viewBox="0 0 14 10" fill="none" style={{ flexShrink: 0 }}>
                          <rect x="0.75" y="0.75" width="12.5" height="8.5" rx="1" stroke="currentColor" strokeWidth="1.2" />
                        </svg>
                      )}
                      {value}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '10px',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    color: 'var(--muted-foreground)',
                    marginBottom: '6px',
                  }}
                >
                  Page Preset
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '4px' }}>
                  {Object.entries(PAGE_SIZES).map(([key, info]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onPageSizeChange(key as PageSizeKey)}
                      style={{
                        padding: '6px 8px',
                        borderRadius: '6px',
                        border: 'none',
                        ...SHADOW_BORDER,
                        backgroundColor: pageSize === key ? 'var(--primary)' : 'transparent',
                        color: pageSize === key ? 'var(--primary-foreground)' : 'var(--foreground)',
                        fontSize: '12px',
                        textAlign: 'left',
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                      }}
                    >
                      {info.label.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '8px' }}>
                <label
                  style={{
                    display: 'block',
                    fontSize: '10px',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    color: 'var(--muted-foreground)',
                    marginBottom: '6px',
                  }}
                >
                  Margins (Inches)
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
                  {(['top', 'bottom', 'left', 'right'] as (keyof MarginValues)[]).map((m) => (
                    <div
                      key={m}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}
                    >
                      <span
                        style={{
                          textTransform: 'capitalize',
                          fontSize: '12px',
                          color: 'var(--muted-foreground)',
                        }}
                      >
                        {m}:
                      </span>
                      <input
                        type="number"
                        min={0.25}
                        max={3}
                        step={0.25}
                        value={margins[m]}
                        onChange={(e) =>
                          // Kept within the field's own 0.25–3 in: a typed 10 in margin left no text column.
                          onMarginsChange({ ...margins, [m]: Math.min(3, Math.max(0.25, parseFloat(e.target.value) || 0.5)) })
                        }
                        style={{
                          width: '48px',
                          height: '24px',
                          textAlign: 'center',
                          borderRadius: '6px',
                          border: 'none',
                          ...SHADOW_BORDER,
                          backgroundColor: 'var(--background)',
                          color: 'var(--foreground)',
                          fontSize: '12px',
                          outline: 'none',
                          fontFamily: 'inherit',
                        }}
                        onFocus={(e) => Object.assign(e.currentTarget.style, FOCUS_RING)}
                        onBlur={(e) => (e.currentTarget.style.outline = 'none')}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '8px' }}>
                <label
                  style={{
                    display: 'block',
                    fontSize: '10px',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    color: 'var(--muted-foreground)',
                    marginBottom: '6px',
                  }}
                >
                  Paragraph Spacing (PT)
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
                  {[
                    { label: 'Before', value: spaceBefore, setValue: setSpaceBefore },
                    { label: 'After', value: spaceAfter, setValue: setSpaceAfter },
                  ].map((row) => (
                    <div
                      key={row.label}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}
                    >
                      <span style={{ fontSize: '12px', color: 'var(--muted-foreground)' }}>{row.label}:</span>
                      <input
                        type="number"
                        min={0}
                        max={72}
                        step={2}
                        value={row.value}
                        onChange={(e) => {
                          const parsed = Math.min(72, Math.max(0, Number(e.target.value) || 0))
                          const before = row.label === 'Before' ? parsed : spaceBefore
                          const after = row.label === 'After' ? parsed : spaceAfter
                          row.setValue(parsed)
                          // No `.focus()` here: the command applies to the stored
                          // selection, and focusing would blur the number input.
                          editor?.chain().setParagraphSpacing(before, after).run()
                        }}
                        style={{
                          width: '48px',
                          height: '24px',
                          textAlign: 'center',
                          borderRadius: '6px',
                          border: 'none',
                          ...SHADOW_BORDER,
                          backgroundColor: 'var(--background)',
                          color: 'var(--foreground)',
                          fontSize: '12px',
                          outline: 'none',
                          fontFamily: 'inherit',
                        }}
                        onFocus={(e) => Object.assign(e.currentTarget.style, FOCUS_RING)}
                        onBlur={(e) => (e.currentTarget.style.outline = 'none')}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '8px' }}>
                <label
                  style={{
                    display: 'block',
                    fontSize: '10px',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    color: 'var(--muted-foreground)',
                    marginBottom: '6px',
                  }}
                >
                  View
                </label>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginTop: '10px',
                  }}
                >
                  <span style={{ fontSize: '12px', color: 'var(--muted-foreground)' }}>Gridlines</span>
                  <button
                    type="button"
                    onClick={() => onShowGridlinesChange?.(!showGridlines)}
                    style={{
                      height: '24px',
                      padding: '0 12px',
                      borderRadius: '6px',
                      border: 'none',
                      ...SHADOW_BORDER,
                      backgroundColor: showGridlines ? 'var(--primary)' : 'transparent',
                      color: showGridlines ? 'var(--primary-foreground)' : 'var(--foreground)',
                      fontSize: '11px',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                    }}
                  >
                    {showGridlines ? 'On' : 'Off'}
                  </button>
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginTop: '10px',
                  }}
                >
                  <span style={{ fontSize: '12px', color: 'var(--muted-foreground)' }}>Zoom</span>
                  <div style={{ display: 'flex', gap: '4px' }}>
                    {[0.5, 0.75, 1].map((level) => (
                      <button
                        key={level}
                        type="button"
                        onClick={() => onZoomLevelChange?.(level)}
                        style={{
                          height: '24px',
                          padding: '0 10px',
                          borderRadius: '6px',
                          border: 'none',
                          ...SHADOW_BORDER,
                          backgroundColor: zoomLevel === level ? 'var(--primary)' : 'transparent',
                          color: zoomLevel === level ? 'var(--primary-foreground)' : 'var(--foreground)',
                          fontSize: '11px',
                          cursor: 'pointer',
                          fontFamily: 'inherit',
                        }}
                      >
                        {`${Math.round(level * 100)}%`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {/* Header section */}
                <div>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '10px',
                      fontWeight: 600,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      color: 'var(--muted-foreground)',
                      marginBottom: '4px',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={showHeader}
                      onChange={(e) => onShowHeaderChange(e.target.checked)}
                      style={{ width: '12px', height: '12px', accentColor: 'var(--primary)', cursor: 'pointer' }}
                    />
                    Header
                  </label>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      type="text"
                      ref={headerInputRef}
                      value={headerContent}
                      onChange={(e) => onHeaderChange(e.target.value)}
                      disabled={!showHeader}
                      placeholder="Header text…"
                      style={{
                        flex: 1,
                        minWidth: 0,
                        height: '26px',
                        boxSizing: 'border-box',
                        padding: '0 8px',
                        borderRadius: '6px',
                        border: 'none',
                        ...SHADOW_BORDER,
                        backgroundColor: 'var(--background)',
                        color: 'var(--foreground)',
                        fontSize: '12px',
                        outline: 'none',
                        fontFamily: 'inherit',
                        opacity: showHeader ? 1 : 0.45,
                        cursor: showHeader ? 'text' : 'not-allowed',
                      }}
                      onFocus={(e) => Object.assign(e.currentTarget.style, FOCUS_RING)}
                      onBlur={(e) => (e.currentTarget.style.outline = 'none')}
                    />
                    <NumberFormatSelect
                      value={headerNumberFormat}
                      onChange={onHeaderNumberFormatChange}
                      disabled={!showHeader}
                    />
                  </div>
                  <PlacementSelect
                    value={headerPlacement}
                    onChange={onHeaderPlacementChange}
                    disabled={!showHeader}
                  />
                </div>
                {/* Footer section */}
                <div>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '10px',
                      fontWeight: 600,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      color: 'var(--muted-foreground)',
                      marginBottom: '4px',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={showFooter}
                      onChange={(e) => onShowFooterChange(e.target.checked)}
                      style={{ width: '12px', height: '12px', accentColor: 'var(--primary)', cursor: 'pointer' }}
                    />
                    Footer
                  </label>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      type="text"
                      ref={footerInputRef}
                      value={footerContent}
                      onChange={(e) => onFooterChange(e.target.value)}
                      disabled={!showFooter}
                      placeholder="Footer text…"
                      style={{
                        flex: 1,
                        minWidth: 0,
                        height: '26px',
                        boxSizing: 'border-box',
                        padding: '0 8px',
                        borderRadius: '6px',
                        border: 'none',
                        ...SHADOW_BORDER,
                        backgroundColor: 'var(--background)',
                        color: 'var(--foreground)',
                        fontSize: '12px',
                        outline: 'none',
                        fontFamily: 'inherit',
                        opacity: showFooter ? 1 : 0.45,
                        cursor: showFooter ? 'text' : 'not-allowed',
                      }}
                      onFocus={(e) => Object.assign(e.currentTarget.style, FOCUS_RING)}
                      onBlur={(e) => (e.currentTarget.style.outline = 'none')}
                    />
                    <NumberFormatSelect
                      value={footerNumberFormat}
                      onChange={onFooterNumberFormatChange}
                      disabled={!showFooter}
                    />
                  </div>
                  <PlacementSelect
                    value={footerPlacement}
                    onChange={onFooterPlacementChange}
                    disabled={!showFooter}
                  />
                </div>

                {/* Distance from the page edge + title-page differentiation */}
                <div style={{ display: 'flex', gap: '10px' }}>
                  <div
                    style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}
                  >
                    <span style={{ fontSize: '12px', color: 'var(--muted-foreground)' }}>Header at:</span>
                    <input
                      type="number"
                      min={0.25}
                      max={2}
                      step={0.25}
                      value={headerMarginIn}
                      title="Distance from the page's top edge to the header, in inches"
                      onChange={(e) =>
                        onHeaderMarginChange(Math.min(2, Math.max(0.25, parseFloat(e.target.value) || 0.5)))
                      }
                      style={{
                        width: '48px',
                        height: '24px',
                        textAlign: 'center',
                        borderRadius: '6px',
                        border: 'none',
                        ...SHADOW_BORDER,
                        backgroundColor: 'var(--background)',
                        color: 'var(--foreground)',
                        fontSize: '12px',
                        outline: 'none',
                        fontFamily: 'inherit',
                      }}
                      onFocus={(e) => Object.assign(e.currentTarget.style, FOCUS_RING)}
                      onBlur={(e) => (e.currentTarget.style.outline = 'none')}
                    />
                  </div>
                  <div
                    style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}
                  >
                    <span style={{ fontSize: '12px', color: 'var(--muted-foreground)' }}>Footer at:</span>
                    <input
                      type="number"
                      min={0.25}
                      max={2}
                      step={0.25}
                      value={footerMarginIn}
                      title="Distance from the page's bottom edge to the footer, in inches"
                      onChange={(e) =>
                        onFooterMarginChange(Math.min(2, Math.max(0.25, parseFloat(e.target.value) || 0.5)))
                      }
                      style={{
                        width: '48px',
                        height: '24px',
                        textAlign: 'center',
                        borderRadius: '6px',
                        border: 'none',
                        ...SHADOW_BORDER,
                        backgroundColor: 'var(--background)',
                        color: 'var(--foreground)',
                        fontSize: '12px',
                        outline: 'none',
                        fontFamily: 'inherit',
                      }}
                      onFocus={(e) => Object.assign(e.currentTarget.style, FOCUS_RING)}
                      onBlur={(e) => (e.currentTarget.style.outline = 'none')}
                    />
                  </div>
                </div>

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '12px',
                    color: 'var(--muted-foreground)',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={differentFirstPage}
                    onChange={(e) => onDifferentFirstPageChange(e.target.checked)}
                    style={{ width: '12px', height: '12px', accentColor: 'var(--primary)', cursor: 'pointer' }}
                  />
                  Different first page (no header/footer on the title page)
                </label>
              </div>
              {onOpenCaptionSettings && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenPageSetup(false)
                    onOpenCaptionSettings()
                  }}
                  style={{
                    height: '30px',
                    borderRadius: '6px',
                    border: '1px solid var(--border)',
                    background: 'transparent',
                    color: 'var(--foreground)',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Captions…
                </button>
              )}
            </div>
          </Popover>
        )}
      </div>

      <ToolbarOverflowMenu
        disabled={!editor}
        onOpenPersonalization={onOpenPersonalization}
        exportActions={{
          drive: driveActions,
          onWord: () => { if (onExportRequest?.('word')) return; if (editor) downloadDOCX(editor.getHTML(), documentTitle) },
          onPdf: () => {
            if (onExportRequest?.('pdf')) return
            if (editor) {
              exportDocumentPdf(editor.getHTML(), documentTitle, {
                pageSize,
                margins,
                orientation,
                presetCss: findAcademicPreset(activePreset)?.css,
              })
            }
          },
        }}
      />
      </div>
    </div>
  )
}

// ─── Number format selector ─────────────────────────────────────────────────

interface NumberFormatSelectProps {
  value: PageNumberFormat
  onChange: (value: PageNumberFormat) => void
  disabled?: boolean
}

/** Page-number style dropdown: None / 1, 2, 3… / I, II, III… */
function NumberFormatSelect({ value, onChange, disabled }: NumberFormatSelectProps): JSX.Element {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as PageNumberFormat)}
      disabled={disabled}
      title="Page number format"
      style={{
        height: '26px',
        borderRadius: '6px',
        border: 'none',
        ...SHADOW_BORDER,
        backgroundColor: 'var(--background)',
        color: 'var(--foreground)',
        fontSize: '11px',
        outline: 'none',
        fontFamily: 'inherit',
        opacity: disabled ? 0.45 : 1,
        cursor: disabled ? 'not-allowed' : 'pointer',
        padding: '0 4px',
      }}
    >
      <option value="none">None</option>
      <option value="number">1, 2, 3</option>
      <option value="roman">I, II, III</option>
      <option value="manuscript" title="No number on the title page, i, ii, iii up to Chapter 1, then 1, 2, 3">Manuscript (i, ii … then 1, 2 …)</option>
    </select>
  )
}

// ─── Header/footer placement selector ───────────────────────────────────────

interface PlacementSelectProps {
  value: HeaderFooterPlacement
  onChange: (value: HeaderFooterPlacement) => void
  disabled?: boolean
}

/** Segmented control for header/footer placement: Left / Center / Right / Split. */
function PlacementSelect({ value, onChange, disabled = false }: PlacementSelectProps): JSX.Element {
  const options: HeaderFooterPlacement[] = ['left', 'center', 'right', 'split']
  return (
    <div style={{ display: 'flex', gap: '4px', marginTop: '6px' }}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          disabled={disabled}
          title={
            option === 'split'
              ? 'Text left, page number right'
              : `Place all content ${option === 'center' ? 'in the center' : `to the ${option}`}`
          }
          style={{
            flex: 1,
            height: '24px',
            borderRadius: '6px',
            border: 'none',
            ...SHADOW_BORDER,
            backgroundColor: value === option ? 'var(--primary)' : 'transparent',
            color: value === option ? 'var(--primary-foreground)' : 'var(--foreground)',
            fontSize: '11px',
            textTransform: 'capitalize',
            cursor: disabled ? 'not-allowed' : 'pointer',
            fontFamily: 'inherit',
            opacity: disabled ? 0.45 : 1,
          }}
        >
          {option}
        </button>
      ))}
    </div>
  )
}

// ─── Bubble + Floating menus ────────────────────────────────────────────────

/**
 * Heading buttons in the selection and quick-insert menus go through the same
 * style command as the ribbon, so the preset's look applies and a second press
 * returns the block to Normal (never a bare toggleHeading that keeps old marks).
 */
function applyHeadingStyle(editor: Editor, level: 1 | 2): void {
  const format = editor.isActive('heading', { level }) ? 'normal' : `h${level}`
  applyStyleCommand(editor, format, undefined, undefined, getEditorPresetKey(editor))
}

/**
 * Everything the ribbon's buttons and fields reflect, as one string: the marks at the caret (or
 * stored for the next character), the block the caret is in with its attributes, the nodes around
 * it, the kind of selection and whether undo/redo are possible. Typing plain text leaves it the same.
 */
export function toolbarSignature(editor: Editor): string {
  if (editor.isDestroyed) return 'destroyed'
  const { state } = editor
  const { selection } = state
  const $from = selection.$from
  const marks = (state.storedMarks ?? $from.marks()).map((mark) => `${mark.type.name}${JSON.stringify(mark.attrs)}`).join(',')
  const around: string[] = []
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth)
    around.push(depth === $from.depth ? `${node.type.name}${JSON.stringify(node.attrs)}` : node.type.name)
  }
  const kind = selection.empty ? 'caret' : selection instanceof NodeSelection ? `node:${selection.node.type.name}` : 'range'
  let history = ''
  try {
    history = `${editor.can().undo() ? 'u' : ''}${editor.can().redo() ? 'r' : ''}`
  } catch {
    // A collaborative editor without the history commands.
  }
  return `${kind}|${marks}|${around.join('>')}|${history}|${editor.isEditable ? 'e' : ''}`
}

/** Selection toolbar shown above highlighted text (TipTap BubbleMenu). */
function TiptapBubbleMenu({ editor }: { editor: Editor | null }): JSX.Element | null {
  // Its buttons only matter while text is selected; re-rendering on every keystroke made React
  // measure the selection across the whole document each time (slow in a long manuscript).
  useEditorState({
    editor,
    selector: ({ editor: ed, transactionNumber }) => (ed && !ed.state.selection.empty ? transactionNumber : -1),
  })

  if (!editor) return null

  const MENU_STYLE: CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: '2px',
    padding: '4px',
    borderRadius: '8px',
    backgroundColor: 'var(--card)',
    color: 'var(--foreground)',
    ...SHADOW_CARD,
    backdropFilter: 'blur(8px)',
    userSelect: 'none',
  }

  return (
    <BubbleMenu editor={editor} options={BUBBLE_MENU_OPTIONS} shouldShow={bubbleMenuShouldShow}>
      <div style={MENU_STYLE}>
        <ToolButton
          icon={Bold}
          title="Bold"
          active={editor.isActive('bold')}
          onClick={() => editor.chain().focus().toggleBold().run()}
        />
        <ToolButton
          icon={Italic}
          title="Italic"
          active={editor.isActive('italic')}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        />
        <ToolButton
          icon={UnderlineIcon}
          title="Underline"
          active={editor.isActive('underline')}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        />
        <ToolButton
          icon={Strikethrough}
          title="Strikethrough"
          active={editor.isActive('strike')}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        />
        <Divider />
        <ToolButton
          icon={Heading1}
          title="Heading 1"
          active={editor.isActive('heading', { level: 1 })}
          onClick={() => applyHeadingStyle(editor, 1)}
        />
        <ToolButton
          icon={Heading2}
          title="Heading 2"
          active={editor.isActive('heading', { level: 2 })}
          onClick={() => applyHeadingStyle(editor, 2)}
        />
        <ToolButton
          icon={Quote}
          title="Blockquote"
          active={editor.isActive('blockquote')}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        />
        <ToolButton
          icon={Highlighter}
          title="Highlight"
          active={editor.isActive('highlight')}
          onClick={() => editor.chain().focus().toggleHighlight({ color: '#ffff00' }).run()}
        />
        <Divider />
        <ToolButton
          icon={BookOpen}
          title="Find citations"
          ariaLabel="Find published sources for the selected text"
          onClick={() => {
            const { from, to } = editor.state.selection
            const text = editor.state.doc.textBetween(from, to, ' ').trim()
            if (text) requestFindCitations(text)
          }}
        />
        <Divider />
        <ToolButton
          icon={RotateCcw}
          title="Clear formatting"
          onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
        />
      </div>
    </BubbleMenu>
  )
}

/** Floating image options toolbar anchored below the selected image. */
function TiptapImageToolbar({
  editor,
  onFormatApplied,
}: {
  editor: Editor | null
  onFormatApplied?: (action: string, payload?: BehaviorEventPayload) => void
}): JSX.Element | null {
  // Only while a picture is selected (see TiptapBubbleMenu).
  useEditorState({
    editor,
    selector: ({ editor: ed, transactionNumber }) => (ed?.isActive('imageResize') ? transactionNumber : -1),
  })

  if (!editor) return null

  return (
    <BubbleMenu editor={editor} options={IMAGE_MENU_OPTIONS} shouldShow={imageMenuShouldShow}>
      <ImageOptionsToolbar
        editor={editor}
        // Same behaviour events the ribbon's image menu used to send, so learning keeps its image signal.
        onAction={(action) => {
          const context = snapshotImageContext(editor)
          onFormatApplied?.(action, context ? { contextNode: 'image', ...context } : undefined)
        }}
      />
    </BubbleMenu>
  )
}

/** Quick-insert toolbar shown at the start of an empty paragraph. */
function TiptapFloatingMenu({
  editor,
  onFormatApplied,
}: {
  editor: Editor | null
  onFormatApplied?: (action: string, payload?: BehaviorEventPayload) => void
}): JSX.Element | null {
  // Only on an empty line, where the menu shows (see TiptapBubbleMenu).
  useEditorState({
    editor,
    selector: ({ editor: ed, transactionNumber }) =>
      ed && ed.state.selection.empty && ed.state.selection.$from.parent.content.size === 0 ? transactionNumber : -1,
  })

  if (!editor) return null
  const MENU_STYLE: CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: '2px',
    padding: '4px',
    borderRadius: '8px',
    backgroundColor: 'var(--card)',
    color: 'var(--foreground)',
    ...SHADOW_CARD,
    backdropFilter: 'blur(8px)',
    userSelect: 'none',
  }

  return (
    <FloatingMenu editor={editor} options={FLOATING_MENU_OPTIONS} shouldShow={floatingMenuShouldShow}>
      <div style={MENU_STYLE}>
        <ToolButton
          icon={Heading1}
          title="Heading 1"
          onClick={() => {
            applyHeadingStyle(editor, 1)
            onFormatApplied?.('style_h1')
          }}
        />
        <ToolButton
          icon={Heading2}
          title="Heading 2"
          onClick={() => {
            applyHeadingStyle(editor, 2)
            onFormatApplied?.('style_h2')
          }}
        />
        <ToolButton
          icon={List}
          title="Bullet List"
          onClick={() => toggleListInSelectedCells(editor, 'bulletList') || editor.chain().focus().toggleBulletList().run()}
        />
        <ToolButton
          icon={ListOrdered}
          title="Numbered List"
          onClick={() => toggleListInSelectedCells(editor, 'orderedList') || editor.chain().focus().toggleOrderedList().run()}
        />
        <ToolButton
          icon={Quote}
          title="Blockquote"
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        />
        <ToolButton
          icon={TableIcon}
          title="Table"
          onClick={() => {
            editor
              .chain()
              .focus()
              .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
              .run()
            onFormatApplied?.('insert_table', {
              contextNode: 'table',
              tableRows: 3,
              tableCols: 3,
              tableHasHeader: true,
            })
          }}
        />
        <ToolButton
          icon={Code2}
          title="Code Block"
          onClick={() => {
            editor.chain().focus().toggleCodeBlock().run()
            onFormatApplied?.('code_block_insert', { contextNode: 'code_block' })
          }}
        />
        <ToolButton
          icon={HRLine}
          title="Divider"
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
        />
      </div>
    </FloatingMenu>
  )
}

// ─── ProseMirror canvas styles ──────────────────────────────────────────────

/** Academic document styles applied to the ProseMirror canvas. */
const PROSE_STYLES = `
  .ProseMirror {
    outline: none !important;
    min-height: 60vh;
    font-family: 'Times New Roman', Times, serif;
    font-size: 11pt;
    line-height: 1.6;
    background: transparent;
    color: var(--text-primary);
    word-wrap: break-word;
    caret-color: var(--text-primary);
  }
  .ProseMirror span[style*="color:#000000"],
  .ProseMirror span[style*="color: #000000"],
  .ProseMirror span[style*="color:#000"],
  .ProseMirror span[style*="color: #000"],
  .ProseMirror span[style*="color:black"],
  .ProseMirror span[style*="color: rgb(0, 0, 0)"],
  .ProseMirror span[style*="color: rgb(0,0,0)"] { color: inherit; }
  .ProseMirror h1 { font-size: 18pt; font-weight: 700; margin: 0.85em 0 0.35em; letter-spacing: -0.02em; }
  .ProseMirror h1.title { font-size: 20pt; font-weight: 700; margin: 0.75em 0 0.35em; }
  .ProseMirror h2 { font-size: 14.5pt; font-weight: 700; margin: 0.75em 0 0.3em; }
  .ProseMirror h2.subtitle { font-size: 14pt; font-weight: 600; font-style: italic; margin: 0.35em 0 0.5em; }
  .ProseMirror h3, .ProseMirror h4, .ProseMirror h5, .ProseMirror h6 {
    font-size: 12.5pt; font-weight: 700; margin: 0.65em 0 0.25em;
  }
  /* Editor default spacing for typed text. Deliberately NOT !important: an
     imported paragraph carries its own resolved line-height/margins inline
     (Word style chain + docDefaults) and inline styles must win, or every
     import is flattened to this 1.5 spacing. */
  .ProseMirror p { margin-bottom: 0.25em; line-height: 1.5; }
  .ProseMirror p:empty, .ProseMirror p > br:only-child { min-height: 0.6em; display: block; width: 100%; margin-bottom: 0; }
  /* Document title: a heading carrying the title role rather than acting as a
     level 1 section. Size and weight are inherited from the h1 rule; only the
     centring is added here. An active preset supplies its own title rule. */
  .ProseMirror h1[data-doc-role='title'] { text-align: center; }
  .ProseMirror blockquote {
    border-left: 3px solid var(--foreground);
    margin: 0.75em 0;
    padding-left: 1em;
    color: var(--muted-foreground);
    font-style: italic;
  }
  .ProseMirror pre {
    background: var(--secondary);
    border-radius: 6px;
    padding: 0.75em 1em;
    font-family: 'Courier New', monospace;
    font-size: 0.9em;
    overflow-x: auto;
    margin: 0.75em 0;
  }
  .ProseMirror code {
    background: var(--secondary);
    border-radius: 3px;
    padding: 0.15em 0.3em;
    font-family: 'Courier New', monospace;
    font-size: 0.9em;
  }
  .ProseMirror table {
    border-collapse: collapse;
    width: 100%;
    margin: 1.25em 0;
    border: 1px solid var(--border);
    table-layout: fixed;
  }
  .ProseMirror th, .ProseMirror td {
    border: 1px solid var(--border);
    padding: 8px 12px;
    text-align: left;
    min-width: 1em;
    vertical-align: top;
  }
  .ProseMirror th {
    background-color: var(--secondary);
    color: var(--foreground);
    font-weight: 600;
  }
  .ProseMirror th[style*="background-color:#000"],
  .ProseMirror th[style*="background-color: #000"],
  .ProseMirror th[style*="background-color:#1"],
  .ProseMirror th[style*="background-color:#2"],
  .ProseMirror th[style*="background-color:#3"],
  .ProseMirror th[style*="background-color:#4"],
  .ProseMirror th[style*="background-color:black"],
  .ProseMirror th[style*="background-color: rgb(0"],
  .ProseMirror th[style*="background-color:rgba(0"],
  .ProseMirror th[style*="background-color: #0"],
  .ProseMirror th[style*="background-color: #1"],
  .ProseMirror th[style*="background-color: #2"],
  .ProseMirror th[style*="background-color: #3"],
  .ProseMirror th[style*="background-color: #4"],
  .ProseMirror th[style*="background-color:#1F"],
  .ProseMirror th[style*="background-color:#1a"],
  .ProseMirror th[style*="background-color:#2d"],
  .ProseMirror th[style*="background-color:#21"],
  .ProseMirror th[style*="background-color:#2f"] {
    color: #ffffff !important;
  }
  .ProseMirror td[style*="background-color:#000"],
  .ProseMirror td[style*="background-color: #000"],
  .ProseMirror td[style*="background-color:#1"],
  .ProseMirror td[style*="background-color:#2"],
  .ProseMirror td[style*="background-color:#3"],
  .ProseMirror td[style*="background-color:#4"],
  .ProseMirror td[style*="background-color:black"],
  .ProseMirror td[style*="background-color: rgb(0"],
  .ProseMirror td[style*="background-color:rgba(0"],
  .ProseMirror td[style*="background-color: #0"],
  .ProseMirror td[style*="background-color: #1"],
  .ProseMirror td[style*="background-color: #2"],
  .ProseMirror td[style*="background-color: #3"],
  .ProseMirror td[style*="background-color: #4"],
  .ProseMirror td[style*="background-color:#1F"],
  .ProseMirror td[style*="background-color:#1a"],
  .ProseMirror td[style*="background-color:#2d"],
  .ProseMirror td[style*="background-color:#21"],
  .ProseMirror td[style*="background-color:#2f"] {
    color: #ffffff !important;
  }
  .ProseMirror th p, .ProseMirror td p {
    margin: 0;
    line-height: 1.35;
  }
  /* Anchor the prosemirror-tables resize handle to the cell it resizes. */
  .ProseMirror td, .ProseMirror th { position: relative; }
  .ProseMirror .column-resize-handle {
    position: absolute;
    right: -2px;
    top: 0;
    bottom: -2px;
    width: 4px;
    background-color: var(--primary);
    opacity: 0.8;
    pointer-events: none;
    z-index: 12;
  }
  /* Horizontal scroll wrapper prosemirror-tables injects around wide tables. */
  .ProseMirror .tableWrapper { overflow-x: auto; }
  .ProseMirror.resize-cursor { cursor: col-resize; }
  .ProseMirror th[style*="background-color:#000"] p,
  .ProseMirror th[style*="background-color: #000"] p,
  .ProseMirror th[style*="background-color:#1"] p,
  .ProseMirror th[style*="background-color:#2"] p,
  .ProseMirror th[style*="background-color:#3"] p,
  .ProseMirror th[style*="background-color:#4"] p,
  .ProseMirror th[style*="background-color:black"] p,
  .ProseMirror th[style*="background-color: rgb(0"] p,
  .ProseMirror th[style*="background-color:#1F"] p,
  .ProseMirror th[style*="background-color:#1a"] p {
    color: #ffffff !important;
  }
  .ProseMirror img {
    height: auto;
    display: block;
    border-radius: 4px;
    outline: none;
  }
  .ProseMirror hr {
    border: none;
    border-top: 2px solid var(--border);
    margin: 1.5em 0;
  }
  .ProseMirror ul { list-style: disc; padding-left: 1.5em; margin: 0.5em 0; }
  .ProseMirror ol { list-style: decimal; padding-left: 1.5em; margin: 0.5em 0; }
  /* The list's own numbering style (imports: a. A. i. I.) beats the default above. */
  .ProseMirror ol[data-list-type='a'] { list-style-type: lower-alpha; }
  .ProseMirror ol[data-list-type='A'] { list-style-type: upper-alpha; }
  .ProseMirror ol[data-list-type='i'] { list-style-type: lower-roman; }
  .ProseMirror ol[data-list-type='I'] { list-style-type: upper-roman; }
  .ProseMirror li { margin: 0.2em 0; }
  /* An imported list: Word puts no space around it or between its items (each paragraph carries its own). */
  .ProseMirror li[data-flat] { margin-top: 0; margin-bottom: 0; }
  .ProseMirror ul:has(> li[data-flat]), .ProseMirror ol:has(> li[data-flat]) { margin-top: 0; margin-bottom: 0; }
  /* A tab inside underlined text (Word's fill-in line: "No. 0440" then a tab) is underlined to its
     stop. A text underline does not paint across an inline-block, so draw it as a border. */
  .ProseMirror u span[data-tab] { border-bottom: 1px solid currentColor; transform: translateY(0.1em); }
  /* Imported numbered items: the marker sits at the x Word puts it (data-mx, from the page's text
     edge) and the paragraph inside carries the wrap and first-line indents, so the list adds no
     indent or spacing of its own. The number comes from the list's own counter. */
  .ProseMirror ol:has(> li[data-mx]) { list-style: none; padding: 0; margin: 0; }
  .ProseMirror li[data-mx] { list-style: none; position: relative; margin: 0; padding: 0; }
  /* The marker is a zero-width inline box at the start of the item's first line, moved sideways to
     Word's x (--mx, from the text edge, less --mfirst, where that line starts). Being part of the
     line it shares the text's baseline and goes wherever the line goes: a marker pinned to the top of
     the li stayed behind when the paginator moved the first line to the next page, and sat a
     line-gap low because the paragraph's space before collapses through the li. */
  .ProseMirror li[data-mx] > :first-child::before {
    display: inline-block;
    /* Not 0: a zero-width box fits in the zero-width gap beside a page break's float, so the marker
       stayed on the previous page while its text wrapped to the next. Any width keeps them together. */
    width: 0.1px;
    white-space: nowrap;
    text-indent: 0;
    position: relative;
    left: calc(var(--mx) - var(--mfirst, 0px));
    content: var(--pre) counter(list-item, decimal) var(--post);
  }
  .ProseMirror ol[data-list-type='a'] > li[data-mx] > :first-child::before { content: var(--pre) counter(list-item, lower-alpha) var(--post); }
  .ProseMirror ol[data-list-type='A'] > li[data-mx] > :first-child::before { content: var(--pre) counter(list-item, upper-alpha) var(--post); }
  .ProseMirror ol[data-list-type='i'] > li[data-mx] > :first-child::before { content: var(--pre) counter(list-item, lower-roman) var(--post); }
  .ProseMirror ol[data-list-type='I'] > li[data-mx] > :first-child::before { content: var(--pre) counter(list-item, upper-roman) var(--post); }
  /* A number the converter wrote out (it joins several counters, or restarts at a chosen number). */
  .ProseMirror ol > li[data-mx][data-marker] > :first-child::before,
  .ProseMirror ol[data-list-type] > li[data-mx][data-marker] > :first-child::before { content: var(--marker); }
  .ProseMirror p.is-editor-empty:first-child::before {
    content: 'Start writing your document…';
    float: left;
    color: var(--muted-foreground);
    opacity: 0.45;
    pointer-events: none;
    height: 0;
    font-style: italic;
  }
  .ProseMirror ::selection { background: color-mix(in srgb, var(--selection) 60%, transparent); }
  .ProseMirror .ProseMirror-selectednode { outline: 2px solid var(--primary); outline-offset: 2px; }
  /* Suppress the ProseMirror selection outline on images — the library handles its own */
  .ProseMirror [data-resize-image-ui] { outline: none !important; }
  .ProseMirror-selectednode:has([data-resize-image-ui]) { outline: none !important; }
  /* The library's three-icon margin controller is superseded by the floating
     Image Options toolbar — hide it so the two do not stack. */
  .ProseMirror [data-resize-image-ui="position-controller"] { display: none !important; }
  /* Text-wrap modes the library's style sanitizer cannot express (it strips
     clear / position / z-index / opacity from containerStyle): the mode is
     tagged on the img node (the node view writes the attribute lowercased)
     and these rules style the image wrapper. */
  .ProseMirror div:has(> img[wrapmode='break']),
  .ProseMirror div:has(> img[data-wrap-mode='break']) { clear: both; }
  .ProseMirror div:has(> img[wrapmode='behind-text']),
  .ProseMirror div:has(> img[data-wrap-mode='behind-text']) { opacity: 0.82; }
  .ProseMirror div:has(> img[wrapmode='in-front']),
  .ProseMirror div:has(> img[data-wrap-mode='in-front']) {
    position: relative;
    z-index: 30;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18);
  }
  .ProseMirror [data-resize-image-ui="resize-handle"] {
    width: 10px;
    height: 10px;
    background: var(--primary, var(--accent-strong));
    border: 2px solid var(--primary-foreground);
    border-radius: 50%;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
    opacity: 0.9;
  }
  .ProseMirror .grammar-issue {
    text-decoration-skip-ink: none;
    cursor: pointer;
  }
  .ProseMirror .grammar-issue.grammar-straight.grammar-kind-grammar {
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 3px;
    text-decoration-color: var(--error);
  }
  .ProseMirror .grammar-issue.grammar-straight.grammar-kind-spelling {
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 3px;
    text-decoration-color: var(--warning);
  }
  .ProseMirror .grammar-issue.grammar-wavy.grammar-kind-grammar {
    text-decoration: underline wavy var(--error);
  }
  .ProseMirror .grammar-issue.grammar-wavy.grammar-kind-spelling {
    text-decoration: underline wavy var(--warning);
  }
  .ProseMirror .grammar-issue:hover {
    background-color: color-mix(in srgb, var(--error) 8%, transparent);
  }
  .ProseMirror .harper-underline {
    text-decoration: underline;
    text-decoration-skip-ink: none;
    text-decoration-thickness: 2px;
    text-underline-offset: 3px;
    text-decoration-color: var(--grammar);
  }
`

// ─── Canvas component ───────────────────────────────────────────────────────

interface TiptapCanvasProps {
  editor: Editor | null
  onFormatApplied?: (action: string, payload?: BehaviorEventPayload) => void
}

/**
 * Renders the TipTap editor canvas with bubble + floating menus and prose styles.
 * Document.tsx places this inside the paper sheet.
 */
export function TiptapCanvas({ editor, onFormatApplied }: TiptapCanvasProps): JSX.Element {
  return (
    <>
      <style>{PROSE_STYLES}</style>
      <TiptapBubbleMenu editor={editor} />
      <TiptapImageToolbar editor={editor} onFormatApplied={onFormatApplied} />
      <TableBubbleMenu editor={editor} onFormatApplied={onFormatApplied} />
      <TiptapFloatingMenu editor={editor} onFormatApplied={onFormatApplied} />
      {editor && <EditorContent editor={editor} />}
    </>
  )
}

/** Re-export Editor type so consumers import from this single file. */
export type { Editor }
