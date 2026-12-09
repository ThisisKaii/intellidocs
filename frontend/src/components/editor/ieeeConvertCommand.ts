import type { Editor } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { DOMParser as ProseMirrorDOMParser, DOMSerializer } from '@tiptap/pm/model'

import { buildBlueprintHtml, getBlueprint } from './documentBlueprints'
import {
  buildScaffold,
  canonicalSectionName,
  isThesisOnlyName,
  renderScaffoldHtml,
  slotMatchName,
  stripChapterPrefix,
  type ScaffoldOptions,
  type SourceSection,
} from './ieeeScaffold'
import { applyIeeeCaptionsToDoc } from './ieeeCaptions'
import { applyIeeeReferencesToDoc } from './ieeeReferences'
import { applyIeeeNumbering, applyIeeeNumberingToDoc } from './ieeeNumberingCommand'

/** HTML for a single top-level node, using the editor's own schema. */
function serializeBlock(
  serializer: DOMSerializer,
  node: ProseMirrorNode
): string {
  const holder = document.createElement('div')
  holder.appendChild(serializer.serializeNode(node))
  return holder.innerHTML
}

/** Section names the IEEE blueprint has a slot for, after alias folding. */
function knownIeeeSectionNames(): Set<string> {
  const names = new Set<string>()
  for (const slot of getBlueprint('ieee').sections) {
    const name = slotMatchName(slot)
    if (name) names.add(name)
  }
  return names
}

/** A heading that is only a thesis chapter label, with the chapter's name on the next line: "CHAPTER II". */
const BARE_CHAPTER = /^\s*chapter\s+(?:[ivxlcdm]+|\d+)\s*[:.\-–—]?\s*$/i
/** Any heading that opens with a thesis chapter label. */
const CHAPTER_LABEL = /^\s*chapter\s+(?:[ivxlcdm]+|\d+)\b/i
/** The "By:" line of a thesis title page, where the author names start. */
const BY_LINE = /^\s*by\s*:?\s*/i
/** Longest standalone paragraph read as a section label ("CONCLUSION" set as a bold centred line). */
const LABEL_MAX_WORDS = 6

/** True when a block shows something: text, a picture or a table. */
function hasContent(node: ProseMirrorNode): boolean {
  if (node.textContent.trim() !== '') return true
  let found = false
  node.descendants((child) => {
    if (found) return false
    if (child.type.name === 'image' || child.type.name === 'table') found = true
    return !found
  })
  return found || node.type.name === 'image' || node.type.name === 'table'
}

/** A copy of a heading or paragraph showing only `text` (inline marks are dropped; the block's own attributes stay). */
function withText(node: ProseMirrorNode, schema: Editor['schema'], text: string, level?: number): ProseMirrorNode {
  const trimmed = text.trim()
  const content = trimmed ? schema.text(trimmed) : undefined
  if (level !== undefined && schema.nodes.heading) {
    const attrs = node.type.name === 'heading' ? { ...node.attrs, level } : { level }
    return schema.nodes.heading.create(attrs, content)
  }
  return node.type.create(node.attrs, content)
}

/**
 * Groups a document into sections.
 *
 * A new section starts at every level 1 heading and at any lower-level heading
 * whose name is one the IEEE blueprint has a slot for. Other lower-level
 * headings stay inside their parent section, so a subsection such as "Prior
 * Approaches" travels with the section it belongs to.
 *
 * Content before the first heading becomes a section with no heading, which is
 * how the author block is carried across. A heading marked as the document
 * title becomes a section of its own. A first heading is taken as the title
 * only when nothing visible precedes it and its name is not an IEEE section
 * name, so a document that opens with "Introduction" keeps that as a section.
 *
 * A thesis (a document with "CHAPTER I"-style headings) gets extra rules:
 * - its title page is marked thesis-only, except the names after "By:", which
 *   become the author block;
 * - a bare "CHAPTER II" heading takes its name from the next line;
 * - a heading at the same level as the open section closes it, so the
 *   Acknowledgement after the Abstract is a section of its own;
 * - parts only a thesis has (approval sheet, acknowledgement, dedication,
 *   contents, lists, curriculum vitae, appendices...) are marked thesis-only,
 *   and so is everything after them until the next IEEE section or chapter;
 * - any other level 1 heading inside a chapter stays in that chapter, one level down.
 *
 * In any document, a short paragraph that is just an IEEE section name
 * ("CONCLUSION" typed as a bold line) starts that section.
 */
export function splitIntoSections(
  doc: ProseMirrorNode,
  schema: Editor['schema']
): SourceSection[] {
  const serializer = DOMSerializer.fromSchema(schema)
  const known = knownIeeeSectionNames()
  const sections: SourceSection[] = []
  const nodes: ProseMirrorNode[] = []
  doc.forEach((node) => nodes.push(node))
  const isThesis = nodes.some((node) => node.type.name === 'heading' && CHAPTER_LABEL.test(node.textContent))

  let heading: string | null = null
  let level: 1 | 2 | 3 | undefined
  let parts: string[] = []
  let thesisOnly = false
  /** Inside a run of thesis-only parts, which lasts until the next IEEE section or chapter. */
  let dropping = false
  let inTitlePage = false
  /** Collecting the author names after a title page's "By:" line. */
  let inAuthors = false
  /** The open section is a bare chapter label waiting for its name. */
  let bareChapter: ProseMirrorNode | null = null
  let seenContent = false
  /** Section names already opened, so a repeat inside a chapter stays in it. */
  const usedNames = new Set<string>()

  const flush = (): void => {
    if (parts.length > 0) {
      sections.push({ heading, isTitle: false, html: parts.join(''), level, ...(thesisOnly ? { thesisOnly: true } : {}) })
    }
    heading = null
    level = undefined
    parts = []
    thesisOnly = false
  }

  const open = (name: string | null, block: string, headingLevel: 1 | 2 | 3 | undefined, onlyThesis: boolean): void => {
    flush()
    heading = name
    if (name) usedNames.add(canonicalSectionName(name))
    level = headingLevel
    parts = [block]
    thesisOnly = onlyThesis
  }

  /** Starts a section for a heading (or a label paragraph turned into one). */
  const startHeading = (node: ProseMirrorNode, name: string, headingLevel: 1 | 2 | 3): void => {
    inTitlePage = false
    inAuthors = false
    // "CHAPTER I: INTRODUCTION" is titled "INTRODUCTION"; done on the node, since the label may span several runs.
    const shown = isThesis && CHAPTER_LABEL.test(node.textContent) ? withText(node, schema, stripChapterPrefix(node.textContent)) : node
    open(node.textContent, serializeBlock(serializer, shown), headingLevel, false)
    dropping = false
    if (isThesis && isThesisOnlyName(name)) {
      thesisOnly = true
      dropping = true
    }
  }

  nodes.forEach((node) => {
    const text = node.textContent.trim()

    // A bare "CHAPTER II" takes its name from the next line with text.
    if (bareChapter) {
      if (!hasContent(node)) {
        parts.push(serializeBlock(serializer, node))
        return
      }
      if (text.length <= 150) {
        const named = withText(bareChapter, schema, text)
        heading = text
        usedNames.add(canonicalSectionName(text))
        parts[0] = serializeBlock(serializer, named)
        bareChapter = null
        dropping = false
        thesisOnly = false
        return
      }
      bareChapter = null
    }

    if (node.type.name !== 'heading') {
      // An "Abstract—…" or "Index Terms—…" paragraph starts its own section, so it
      // fills its IEEE slot instead of being filed with the author block.
      const runIn = /^(abstract|index terms|keywords?)\s*[—–:-]/i.exec(text)
      if (runIn) {
        inTitlePage = false
        inAuthors = false
        dropping = false
        open(runIn[1], serializeBlock(serializer, node), undefined, false)
        seenContent = true
        return
      }

      // "CONCLUSION" set as a bold centred paragraph is the Conclusion section.
      const words = text.split(/\s+/).filter(Boolean).length
      const labelName = words > 0 && words <= LABEL_MAX_WORDS ? canonicalSectionName(text) : ''
      if (labelName && known.has(labelName) && !(isThesis && usedNames.has(labelName)) && labelName !== 'abstract' && labelName !== 'index terms' && schema.nodes.heading) {
        startHeading(withText(node, schema, text, 1), labelName, 1)
        seenContent = true
        return
      }
      if (isThesis && labelName && isThesisOnlyName(labelName) && !inTitlePage) {
        // "APPENDIX A" as a plain line: the start of thesis-only matter.
        open(text, serializeBlock(serializer, node), undefined, true)
        dropping = true
        seenContent = true
        return
      }

      // The names after a title page's "By:" are the authors.
      if (inTitlePage && BY_LINE.test(text) && !inAuthors) {
        flush()
        inAuthors = true
        const names = text.replace(BY_LINE, '')
        heading = null
        thesisOnly = false
        if (names) parts.push(serializeBlock(serializer, withText(node, schema, names)))
        seenContent = true
        return
      }
      if (inAuthors) {
        if (text) {
          parts.push(serializeBlock(serializer, node))
          return
        }
        // The first empty line ends the names; the rest of the title page is thesis-only.
        inAuthors = false
        flush()
        thesisOnly = true
      }

      if (hasContent(node)) seenContent = true
      parts.push(serializeBlock(serializer, node))
      return
    }

    const headingLevel = Math.min(Math.max(Number(node.attrs['level']) || 1, 1), 3) as 1 | 2 | 3
    const block = serializeBlock(serializer, node)
    const name = canonicalSectionName(node.textContent)

    const titleRole =
      node.attrs['docRole'] === 'title' ||
      (!seenContent && sections.length === 0 && heading === null && !known.has(name) && !CHAPTER_LABEL.test(text))
    seenContent = true
    if (titleRole) {
      // Blocks before the title that show nothing (a section break, empty lines) are not an author block.
      if (heading === null && !thesisOnly) parts = []
      flush()
      sections.push({ heading: node.textContent, isTitle: true, html: block })
      // A thesis title page runs on under the title: it is kept apart from the paper.
      if (isThesis) {
        inTitlePage = true
        thesisOnly = true
      }
      return
    }

    if (isThesis && BARE_CHAPTER.test(text)) {
      inTitlePage = false
      inAuthors = false
      open(node.textContent, block, headingLevel, false)
      dropping = false
      bareChapter = node
      return
    }

    // In a thesis, an IEEE name already used ("1. Introduction" as a step in the user guide) is part of its chapter.
    const reused = isThesis && known.has(name) && usedNames.has(name)
    if ((known.has(name) && !reused) || (isThesis && (CHAPTER_LABEL.test(text) || isThesisOnlyName(name)))) {
      startHeading(node, name, headingLevel)
      return
    }

    // Unknown headings on a thesis title page (the adviser's name) belong to the title page.
    if (inTitlePage) {
      if (inAuthors) {
        inAuthors = false
        flush()
        thesisOnly = true
      }
      parts.push(block)
      return
    }

    if (isThesis && heading !== null && !thesisOnly) {
      // Inside a chapter: a level 1 heading that is not a chapter is one of its parts, one level down.
      if (headingLevel === 1) {
        parts.push(serializeBlock(serializer, withText(node, schema, node.textContent, 2)))
        return
      }
      if (level !== undefined && headingLevel <= level) {
        open(node.textContent, block, headingLevel, dropping)
        return
      }
      parts.push(block)
      return
    }

    const startsSection =
      headingLevel === 1 || heading === null || (isThesis && level !== undefined && headingLevel <= level)
    if (startsSection) {
      open(node.textContent, block, headingLevel, dropping)
      return
    }

    parts.push(block)
  })

  flush()
  return sections
}

/**
 * Restructures the open document into the IEEE blueprint.
 *
 * Replaces the document's content with the IEEE structure, carrying across any
 * section whose heading matches an IEEE slot by name and leaving the rest
 * blank. Source content that matches nothing, thesis-only parts included, is
 * kept at the end under an "Unmapped Content" heading rather than discarded,
 * because this rewrites the author's own document. Headings are then
 * renumbered to IEEE convention.
 *
 * This is destructive to the document's layout, so callers should confirm
 * before invoking it. Returns false when the document is empty.
 */
export function convertToIeee(editor: Editor): boolean {
  const sections = splitIntoSections(editor.state.doc, editor.schema)
  if (sections.length === 0) {
    return false
  }

  const ieee = getBlueprint('ieee')
  const result = buildScaffold(sections, ieee)
  const html = renderScaffoldHtml(result, ieee, buildBlueprintHtml)

  editor.commands.setContent(html)
  applyIeeeNumbering(editor)
  return true
}

/** Options for building IEEE HTML: the scaffold's, plus captions. */
export interface IeeeBuildOptions extends ScaffoldOptions {
  /** Rewrite captions as "Fig. 1." / "TABLE I", numbered in the paper's order, and the text's references with them. */
  ieeeCaptions?: boolean
  /** Turn an APA reference list and its author-year citations into IEEE numbered references ([1] in order of citation). */
  ieeeReferences?: boolean
}

/**
 * How a new IEEE copy is built: the source stays untouched, so the copy holds
 * only the paper. Thesis-only parts and IEEE sections the source has nothing
 * for are left out, and captions, figure references and the reference list take IEEE's form.
 */
export const IEEE_COPY_OPTIONS: IeeeBuildOptions = {
  dropThesisParts: true,
  omitBlankSections: true,
  ieeeCaptions: true,
  ieeeReferences: true,
}

/**
 * Non-destructively restructures a ProseMirror document into IEEE format with
 * Roman/letter section numbering applied, returning serialized HTML.
 * Returns null when the document is empty.
 */
export function buildIeeeHtmlFromDoc(
  doc: ProseMirrorNode,
  schema: Editor['schema'],
  options: IeeeBuildOptions = IEEE_COPY_OPTIONS
): string | null {
  const sections = splitIntoSections(doc, schema)
  if (sections.length === 0) {
    return null
  }

  const ieee = getBlueprint('ieee')
  const result = buildScaffold(sections, ieee, options)
  const rawHtml = renderScaffoldHtml(result, ieee, buildBlueprintHtml, options)

  const container = document.createElement('div')
  container.innerHTML = rawHtml
  const parsed = ProseMirrorDOMParser.fromSchema(schema).parse(container)
  const numbered = applyIeeeNumberingToDoc(parsed)
  const captioned = options.ieeeCaptions ? applyIeeeCaptionsToDoc(numbered) : numbered
  const finished = options.ieeeReferences ? applyIeeeReferencesToDoc(captioned) : captioned

  const out = document.createElement('div')
  out.appendChild(DOMSerializer.fromSchema(schema).serializeFragment(finished.content))
  return out.innerHTML
}

/**
 * Parses an HTML string using the editor's schema and returns the IEEE-restructured
 * and numbered HTML without mutating any open editor.
 */
export function buildIeeeHtmlFromHtml(
  html: string,
  schema: Editor['schema'],
  options: IeeeBuildOptions = IEEE_COPY_OPTIONS
): string | null {
  const container = document.createElement('div')
  container.innerHTML = html
  const doc = ProseMirrorDOMParser.fromSchema(schema).parse(container)
  return buildIeeeHtmlFromDoc(doc, schema, options)
}
