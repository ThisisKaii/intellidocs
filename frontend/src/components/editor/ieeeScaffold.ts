import type { BlueprintSection, DocumentBlueprint } from './documentBlueprints'
import { stripIeeeNumber } from './ieeeNumbering'

/** Escapes text for safe interpolation into a generated HTML string. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Restructures an existing document into the IEEE blueprint's shape.
 *
 * Matching is deliberately conservative: a source section is carried into an
 * IEEE slot only when its heading name equals that slot's name after removing
 * numbering. Nothing is moved on a guess. Slot content that has no source is
 * left blank for the author to fill in.
 */

/** One contiguous run of the source document. */
export interface SourceSection {
  /**
   * Heading text that opened this section, or null for front matter that
   * appears before any heading (author block, abstract, and so on).
   */
  heading: string | null
  /** True when this run is the document title rather than a section. */
  isTitle: boolean
  /** Serialized HTML for the run's blocks, including its heading. */
  html: string
  /** Level of the heading that opened the run, when it has one. */
  level?: 1 | 2 | 3
  /**
   * A part only a thesis has (title page, approval sheet, acknowledgement,
   * contents, lists, curriculum vitae, appendices). Never matched to a slot;
   * an IEEE copy leaves it out.
   */
  thesisOnly?: boolean
}

/** How the scaffold treats what the source does not map onto the paper. */
export interface ScaffoldOptions {
  /** Leave thesis-only parts out instead of keeping them under Unmapped Content. */
  dropThesisParts?: boolean
  /** Leave out IEEE sections the source has nothing for, instead of adding them blank. */
  omitBlankSections?: boolean
}

/** One output slot in the IEEE structure. */
export interface ScaffoldSlot {
  section: BlueprintSection
  /** Source HTML carried into this slot, or null when nothing matched. */
  content: string | null
  /** True for a slot that is not rendered because another slot absorbed its content (extra author lines). */
  skip?: boolean
}

export interface ScaffoldResult {
  slots: ScaffoldSlot[]
  /**
   * Source sections that matched no slot. Returned so the caller can keep them
   * rather than silently dropping the author's writing.
   */
  leftovers: SourceSection[]
}

/** A thesis chapter label at the start of a heading: "CHAPTER I:", "Chapter 3 -", "CHAPTER IV." */
const CHAPTER_PREFIX = /^\s*chapter\s+(?:[ivxlcdm]+|\d+)\b\s*[:.\-\u2013\u2014]?\s*/i

/**
 * Drops a thesis chapter label, so "CHAPTER I: INTRODUCTION" is matched (and titled) as
 * "INTRODUCTION". A heading that is only a chapter label is left as it is.
 */
export function stripChapterPrefix(text: string): string {
  const rest = text.replace(CHAPTER_PREFIX, '')
  return rest.trim().length > 0 ? rest : text
}

/**
 * Reduces a name to a comparable form: numbering removed, trailing punctuation
 * dropped, lowercased, and internal whitespace collapsed. `I. Introduction` and
 * `Introduction` both become `introduction`, and `Background:` becomes
 * `background`.
 */
export function normalizeHeadingName(name: string): string {
  return stripIeeeNumber(stripChapterPrefix(name))
    .replace(/[:.\s]+$/, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Other names authors use for an IEEE section. A source heading with one of
 * these names fills the matching IEEE slot, so "Research Methodology" lands in
 * "Methods" instead of being filed under Unmapped Content.
 */
const SECTION_ALIASES: Readonly<Record<string, string>> = {
  method: 'methods',
  methodology: 'methods',
  'proposed method': 'methods',
  'experimental setup': 'methods',
  'research methodology': 'methods',
  'proposed methodology': 'methods',
  results: 'results and discussion',
  discussion: 'results and discussion',
  'results and analysis': 'results and discussion',
  conclusions: 'conclusion',
  recommendation: 'recommendations',
  'conclusion and future work': 'conclusion',
  keywords: 'index terms',
  'key words': 'index terms',
  'related works': 'related literature',
  'literature review': 'related literature',
  'review of related literature': 'related literature',
  'review of related literature and studies': 'related literature',
  'related literature and studies': 'related literature',
  'related work': 'related literature',
  'the problem and its background': 'introduction',
  'the problem and its setting': 'introduction',
  'research design and methodology': 'methods',
  'methodology of the study': 'methods',
  'results and discussions': 'results and discussion',
  'presentation, analysis, and interpretation of data': 'results and discussion',
  'presentation, analysis and interpretation of data': 'results and discussion',
  'conclusion and recommendations': 'conclusion',
  'conclusions and recommendations': 'conclusion',
  'summary, conclusions, and recommendations': 'conclusion',
  'summary, conclusions and recommendations': 'conclusion',
  'summary of findings, conclusions, and recommendations': 'conclusion',
  'summary of findings, conclusions and recommendations': 'conclusion',
  experiments: 'methods',
  reference: 'references',
  bibliography: 'references',
}

/** Section names only a thesis has; an IEEE paper has no place for them. */
const THESIS_ONLY_NAMES: ReadonlySet<string> = new Set([
  'approval sheet',
  'acknowledgement',
  'acknowledgements',
  'acknowledgment',
  'acknowledgments',
  'dedication',
  'table of contents',
  'list of tables',
  'list of figures',
  'list of appendices',
  'list of abbreviations',
  'curriculum vitae',
  'transmittal letter',
  'letter of transmittal',
  'research environment',
  'certificate of originality',
  // A UCLM capstone part with no place in an IMRaD paper.
  'translational research',
  'certification',
  'endorsement',
])

/** True for a (normalized) section name only a thesis has, such as "approval sheet" or "appendix c". */
export function isThesisOnlyName(name: string): boolean {
  return THESIS_ONLY_NAMES.has(name) || /^appendi(?:x|ces)\b/.test(name)
}

/** The name a section is matched under: normalized, with common alternative names folded in. */
export function canonicalSectionName(name: string): string {
  const normalized = normalizeHeadingName(name)
  return SECTION_ALIASES[normalized] ?? normalized
}

/**
 * The name an IEEE slot matches against.
 *
 * Headings use their placeholder text. Paragraph slots may carry a run-in
 * label separated by an em dash, as in `Abstract—A concise summary`; the label
 * before the dash is the name. Returns null for slots that should never pull
 * content in, such as the author and affiliation lines.
 */
export function slotMatchName(section: BlueprintSection): string | null {
  if (section.block === 'heading') {
    return normalizeHeadingName(section.placeholder)
  }

  if (section.block === 'paragraph') {
    const label = /^([^—:]+)[—:]/.exec(section.placeholder)
    return label ? normalizeHeadingName(label[1]) : null
  }

  return null
}

/**
 * Assigns source sections to IEEE slots, then reports which source sections
 * were left over.
 *
 * The title slot matches a section marked as the title. Every other slot
 * matches a source section whose heading has the same name. Each source
 * section can fill at most one slot.
 */
export function buildScaffold(
  sections: readonly SourceSection[],
  blueprint: DocumentBlueprint,
  options: ScaffoldOptions = {}
): ScaffoldResult {
  const claimed = new Set<number>()
  // Thesis-only parts fill no slot; an IEEE copy drops them altogether.
  const unusable = (source: SourceSection): boolean => Boolean(source.thesisOnly)
  if (options.dropThesisParts) {
    sections.forEach((source, index) => {
      if (source.thesisOnly) claimed.add(index)
    })
  }

  const slots: ScaffoldSlot[] = blueprint.sections.map((section) => {
    let matchIndex = -1

    if (section.block === 'title') {
      matchIndex = sections.findIndex((source, index) => !claimed.has(index) && source.isTitle && !unusable(source))
    } else {
      const target = slotMatchName(section)
      if (target !== null) {
        matchIndex = sections.findIndex((source, index) => {
          if (claimed.has(index) || source.heading === null || source.isTitle || unusable(source)) {
            return false
          }
          return canonicalSectionName(source.heading) === target
        })
      }
    }

    if (matchIndex === -1) {
      return { section, content: null }
    }

    claimed.add(matchIndex)
    return { section, content: sections[matchIndex].html }
  })

  // Content that came before any heading (an author block written as plain
  // paragraphs) fills the first author line; the other author lines are not
  // repeated as placeholders.
  const frontMatterIndex = sections.findIndex(
    (source, index) => !claimed.has(index) && source.heading === null && !source.isTitle && !unusable(source)
  )
  if (frontMatterIndex !== -1) {
    const firstAuthor = slots.findIndex((slot) => slot.section.group === 'author_block' && slot.content === null)
    if (firstAuthor !== -1) {
      claimed.add(frontMatterIndex)
      slots[firstAuthor] = { section: slots[firstAuthor].section, content: sections[frontMatterIndex].html }
      slots.forEach((slot, index) => {
        if (index !== firstAuthor && slot.section.group === 'author_block' && slot.content === null) {
          slots[index] = { ...slot, skip: true }
        }
      })
    }
  }

  const leftovers = sections.filter((_, index) => !claimed.has(index))

  return { slots, leftovers }
}

/**
 * Removes a leading heading element from carried HTML.
 *
 * Used when a source *section* (which includes its heading) fills a slot that
 * expects only body text, such as a source `Abstract` heading filling IEEE's
 * run-in `Abstract—` paragraph. Without this the carried heading would appear
 * as a stray level 1 heading inside the paragraph.
 */
export function stripLeadingHeading(html: string): string {
  return html.replace(/^\s*<h[1-6][^>]*>[\s\S]*?<\/h[1-6]>\s*/i, '').trim()
}

/**
 * Rewrites carried HTML as a title-role heading, so the IEEE title slot styles
 * it as the paper title rather than as a numbered section.
 */
export function coerceToTitleHeading(html: string): string {
  const inner = /^\s*<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>\s*$/i.exec(html)
  const body = inner ? inner[1] : html
  return `<h1 data-doc-role="title">${body}</h1>`
}

/**
 * Rewrites the leading heading of carried HTML to a specific level.
 *
 * A source section's heading keeps whatever level it had in the source, but
 * the slot it fills has its own level. A source `Background` at level 1
 * filling IEEE's level 3 `1) Background:` slot must become a level 3 heading,
 * or it would be numbered and styled as a top-level section.
 */
export function coerceHeadingLevel(html: string, level: 1 | 2 | 3, title?: string): string {
  const match = /^\s*<h([1-6])([^>]*)>([\s\S]*?)<\/h\1>/i.exec(html)
  if (!match) {
    return html
  }

  // The section's own subheadings move down with it, so "DocEdit" under a chapter that becomes
  // subsection "C. Related Literature" stays below it instead of standing beside it.
  const shift = level - Number(match[1])
  const rest =
    shift > 0
      ? html
          .slice(match[0].length)
          .replace(/<(\/?)h([1-6])(?=[\s>])/gi, (_tag: string, slash: string, n: string): string =>
            `<${slash}h${Math.min(Number(n) + shift, 6)}`
          )
      : html.slice(match[0].length)
  if (title !== undefined) {
    // An IMRaD section takes its IEEE name ("PRESENTATION, ANALYSIS AND INTERPRETATION OF DATA" becomes
    // "RESULTS AND DISCUSSION"), in capitals when the source heading was written in capitals.
    const sourceText = match[3].replace(/<[^>]*>/g, '')
    const shown = /[a-z]/.test(sourceText) || !/[A-Z]/.test(sourceText) ? title : title.toUpperCase()
    return `<h${level}${match[2]}>${escapeHtml(shown)}</h${level}>${rest}`
  }
  // An IEEE section is titled by its name alone: "CHAPTER I: INTRODUCTION" becomes "INTRODUCTION"
  // (numbered "I." afterwards). Leading inline tags such as <strong> are kept.
  const inner = match[3].replace(/^((?:<[^>]+>)*)([^<]*)/, (_whole: string, tags: string, text: string): string =>
    tags + stripChapterPrefix(text)
  )
  return `<h${level}${match[2]}>${inner}</h${level}>${rest}`
}

/** IMRaD(C) sections: a converted paper titles them by their IEEE name, whatever the source called them. */
const IMRAD_SECTIONS: ReadonlySet<string> = new Set([
  'introduction',
  'related literature',
  'methods',
  'results and discussion',
  'conclusion',
  'recommendations',
  'references',
])

/** The sections every IMRaD paper has; only the conclusion (and its recommendations) may be left out. */
const REQUIRED_SECTIONS: ReadonlySet<string> = new Set(['introduction', 'methods', 'results and discussion', 'references'])

/** The IEEE name a filled slot's heading takes, or undefined to keep the source's own heading. */
export function imradTitle(section: BlueprintSection): string | undefined {
  const name = slotMatchName(section)
  return name !== null && IMRAD_SECTIONS.has(name) ? stripIeeeNumber(section.placeholder) : undefined
}

/** Marker heading placed above source content that matched no IEEE slot. */
export const UNMAPPED_MARKER = 'Unmapped Content'

/**
 * Builds the bold-italic run-in label a filled paragraph slot must keep.
 *
 * IEEE prints the abstract and index terms as a run-in heading inside the
 * paragraph (`Abstract—A concise summary...`). Stripping the source heading
 * removes that label, so it is rebuilt here from the slot's own placeholder.
 * Returns null for paragraph slots with no run-in label, which must not gain one.
 */
export function runInLabel(section: BlueprintSection): string | null {
  if (section.block !== 'paragraph') {
    return null
  }

  const match = /^([^—]+)—/.exec(section.placeholder)
  if (!match) {
    return null
  }

  return `<strong><em>${escapeHtml(match[1].trim())}</em></strong>\u2014`
}

/**
 * Removes an existing "Abstract—" / "Index Terms—" run-in label from the first
 * paragraph of carried text, so the label rebuilt for the slot is never doubled.
 * The label may sit inside any inline tags (an imported `<span style>Keywords:</span>`);
 * only its text goes, the tags stay balanced.
 */
export function removeRunInLabel(html: string): string {
  let out = html.replace(
    /^(\s*<p[^>]*>)((?:\s*<[a-z][^>]*>)*)\s*(?:abstract|index terms|keywords?)((?:\s*<\/[a-z]+>)*)\s*[\u2014\u2013:-]\s*((?:<\/[a-z]+>)*)\s*/i,
    '$1$2$3$4'
  )
  // Inline tags the label leaves empty ("<strong><em></em></strong>") go too.
  const emptyPair = /^(\s*<p[^>]*>(?:<[a-z][^>]*>)*)<([a-z]+)\b[^>]*>\s*<\/\2>/i
  while (emptyPair.test(out)) out = out.replace(emptyPair, '$1')
  return out
}

/**
 * Joins a run of plain paragraphs into one, as IEEE sets the abstract: one
 * self-contained paragraph. Empty paragraphs are dropped. Body text that holds
 * anything other than paragraphs (a list, a table, a picture) is returned as is.
 */
export function joinParagraphs(bodyHtml: string): string {
  const paragraph = /\s*<p(?:\s[^>]*)?>([\s\S]*?)<\/p>\s*/giy
  const texts: string[] = []
  let match: RegExpExecArray | null
  let end = 0
  while ((match = paragraph.exec(bodyHtml)) !== null) {
    if (match[1].replace(/<[^>]*>/g, '').trim() !== '') texts.push(match[1].trim())
    end = paragraph.lastIndex
  }
  if (end !== bodyHtml.length || texts.length < 2) return bodyHtml
  return `<p>${texts.join(' ')}</p>`
}

/**
 * Puts a run-in label at the start of the first paragraph of carried body text,
 * so "Abstract—" and the abstract text share one paragraph. Anything after the
 * first paragraph (more paragraphs, images, tables) stays outside it, and
 * nothing is ever wrapped inside another paragraph.
 */
export function mergeRunIn(label: string, bodyHtml: string, style: string = ''): string {
  const styleAttr = style ? ` style="${style}"` : ''
  const first = /^\s*<p([^>]*)>([\s\S]*?)<\/p>/i.exec(bodyHtml)
  if (!first) {
    return `<p${styleAttr}>${label}</p>${bodyHtml}`
  }
  return `<p${styleAttr}>${label} ${first[2]}</p>${bodyHtml.slice(first[0].length)}`
}

/**
 * Builds the final HTML for a scaffold: IEEE sections in order, then any
 * source sections that matched nothing.
 *
 * Blank slots are rendered through the blueprint so they carry the same dashed
 * guides as a newly created IEEE document. A blank subsection slot (such as
 * "B. Objectives") is left out when its section was filled from the source,
 * since the carried section already holds its own parts; with
 * `omitBlankSections`, blank top-level sections are left out too. Leftovers
 * are kept verbatim under an unnumbered marker so the author's writing is
 * never silently discarded.
 */
export function renderScaffoldHtml(
  result: ScaffoldResult,
  blueprint: DocumentBlueprint,
  renderBlank: (blueprint: DocumentBlueprint) => string,
  options: ScaffoldOptions = {}
): string {
  let parentFilled = false
  let skipBody = false
  const blocks = result.slots.map((slot, index) => {
    if (slot.skip) {
      return ''
    }

    const isBodyPlaceholder =
      slot.section.block === 'paragraph' && !slot.section.group && slotMatchName(slot.section) === null
    if (slot.section.block === 'heading') {
      skipBody = false
      if (slot.section.level === 1) parentFilled = slot.content !== null
    }

    if (slot.content === null) {
      if (slot.section.block === 'heading') {
        const sub = (slot.section.level ?? 1) > 1
        // IMRaD's own sections stay even when blank, as guides to fill in; the conclusion is optional.
        const required = REQUIRED_SECTIONS.has(slotMatchName(slot.section) ?? '')
        if ((sub && parentFilled) || (!sub && options.omitBlankSections && !required)) {
          skipBody = true
          return ''
        }
      }
      if (isBodyPlaceholder && skipBody) {
        return ''
      }
      // The blueprint's body placeholder after a heading is dropped when the
      // heading's own section already carried its text across.
      const previous = result.slots[index - 1]
      if (isBodyPlaceholder && previous?.section.block === 'heading' && previous.content !== null) {
        return ''
      }
      return renderBlank({ ...blueprint, sections: [slot.section] })
    }

    if (slot.section.block === 'title') {
      return coerceToTitleHeading(slot.content)
    }

    if (slot.section.block === 'paragraph') {
      const label = runInLabel(slot.section)
      const body = removeRunInLabel(stripLeadingHeading(slot.content))
      // IEEE sets the abstract and index terms in 9pt.
      if (label === null) return body
      // The abstract is one paragraph in IEEE, however many the source used.
      const joined = slotMatchName(slot.section) === 'abstract' ? joinParagraphs(body) : body
      return mergeRunIn(label, joined, 'font-size: 9pt')
    }

    if (slot.section.block === 'heading' && slot.section.level) {
      return coerceHeadingLevel(slot.content, slot.section.level, imradTitle(slot.section))
    }

    return slot.content
  })

  if (result.leftovers.length > 0) {
    blocks.push(`<h1>${UNMAPPED_MARKER}</h1>`)
    result.leftovers.forEach((leftover) => blocks.push(leftover.html))
  }

  return blocks.join('')
}
