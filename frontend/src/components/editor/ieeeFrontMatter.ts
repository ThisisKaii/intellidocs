/**
 * Where an IEEE paper's front matter ends: as in the IEEE conference template,
 * only the title and the author block run across both columns. The Abstract and
 * Index Terms open the first column, and everything after flows in two columns.
 * Shared by the two-column draft view (ProseMirror doc), the print preview (HTML)
 * and the Word export.
 */
export interface FrontMatterBlock {
  isHeading: boolean
  /** A heading carrying the document-title role. */
  isTitle: boolean
  text: string
}

const INDEX_TERMS = /^\s*(index terms|keywords?)\b/i
const ABSTRACT = /^\s*abstract\b/i
/** An e-mail address or an ORCID iD: the line that closes one author's block. */
const AUTHOR_CONTACT = /[^\s@]+@[^\s@]+\.[^\s@]+|orcid|\b\d{4}-\d{4}-\d{4}-\d{3}[\dX]\b/i

/** True for the Abstract or Index Terms block (a heading or a run-in paragraph). */
export function isAbstractBlock(text: string): boolean {
  return ABSTRACT.test(text) || INDEX_TERMS.test(text)
}

/**
 * Exclusive end index of the full-width front matter. Rules, in order:
 *  1. up to the Abstract or Index Terms block, whichever comes first (looked
 *     for only before the first section, so body text is never mistaken for it);
 *  2. else up to the first heading that is not the title;
 *  3. else nothing is front matter.
 */
export function frontMatterEndIndex(blocks: FrontMatterBlock[]): number {
  const firstHeading = blocks.findIndex((block, i) => i > 0 && block.isHeading && !block.isTitle)
  const searchEnd = firstHeading >= 0 ? firstHeading + 1 : blocks.length
  const label = blocks.slice(0, searchEnd).findIndex((block) => isAbstractBlock(block.text))
  if (label >= 0) return label
  return firstHeading >= 0 ? firstHeading : 0
}

/**
 * Exclusive end index of the Abstract and Index Terms run that opens the first
 * column, starting at `start` (the front matter's end): through the Index Terms
 * block when there is one, else through the Abstract and the paragraphs after it
 * up to the next heading. Returns `start` when the body opens with neither.
 */
export function abstractEndIndex(blocks: FrontMatterBlock[], start: number): number {
  if (start >= blocks.length || !isAbstractBlock(blocks[start].text)) return start
  const indexTerms = blocks.findIndex((block, i) => i >= start && INDEX_TERMS.test(block.text))
  if (indexTerms >= 0) return indexTerms + 1
  let end = start + 1
  while (end < blocks.length && !blocks[end].isHeading && !isAbstractBlock(blocks[end].text)) end += 1
  return end
}

/**
 * Splits the author lines (the front matter after the title) into one group per
 * author, as the IEEE template sets them side by side: each author's block ends
 * at its e-mail or ORCID line. Returns a single group when no line carries
 * contact details, so an unstructured author block stays one centred stack.
 */
export function groupAuthorLines(lines: string[]): number[][] {
  const groups: number[][] = []
  let current: number[] = []
  lines.forEach((line, index) => {
    current.push(index)
    if (AUTHOR_CONTACT.test(line)) {
      groups.push(current)
      current = []
    }
  })
  if (groups.length === 0) return lines.length > 0 ? [current] : []
  // Lines after the last contact line belong to the last author.
  if (current.length > 0) groups[groups.length - 1].push(...current)
  return groups
}
