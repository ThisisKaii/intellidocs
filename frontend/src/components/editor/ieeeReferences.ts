import type { Mark, Node as ProseMirrorNode } from '@tiptap/pm/model'
import { EditorState } from '@tiptap/pm/state'

import { captionText } from './captionNumbering'
import { normalizeHeadingName } from './ieeeScaffold'

/**
 * IEEE references for an IEEE copy.
 *
 * A thesis written in APA cites by author and year ("(Mathur et al., 2023)", "Raheja et al. (2023)")
 * and lists its sources alphabetically. IEEE numbers each source by its first citation in the text
 * ("[1]", "Raheja et al. [2]") and lists them in that order, written the IEEE way:
 * initials before the family name, the title in quotes, the venue in italics, then vol., no., pp.
 * and year. A copy whose list is already numbered ("[1] ...") is left as it is, and so is any
 * citation that names no source in the list.
 */

/** One parsed source of the reference list. */
export interface ParsedReference {
  /** Family names, in order; a group author ("OpenAI") is one name. */
  families: string[]
  /** Authors as IEEE writes them: "P. Mathur". */
  authors: string[]
  year: string
  title: string
  /** Journal or proceedings name, set in italics. */
  venue: string
  kind: 'journal' | 'conference' | 'other'
  volume?: string
  issue?: string
  pages?: string
  articleNumber?: string
  doi?: string
  url?: string
}

/** "Mathur, P., Jain, R., & Gu, J. (2023). Rest": the authors, the year and what follows. */
const ENTRY = /^\s*(.+?)\s*\((\d{4}[a-z]?|n\.d\.)\)\.\s*(.+)$/
/** Initials such as "P.", "V. I.", "T.-L." or a suffix "Jr.". */
const INITIALS = /^(?:[A-Z][a-z]?\.(?:\s*-?\s*)?)+$|^(?:Jr|Sr|II|III|IV)\.?$/
/** "Venue, 37(2), 1914–1922." or "Venue, 21, Article 172." after the title. */
const JOURNAL_TAIL = /^(.+?),\s*(\d+)(?:\(([^)]+)\))?(?:,\s*(?:Article\s+(\S+?)|(\d+(?:\s*[–-]\s*\d+)?)))?\.?$/
/** "In Proceedings of X (pp. 4083–4091). Publisher." */
const PROCEEDINGS = /^In\s+(.+?)(?:\s*\(pp?\.\s*([^)]+)\))?\.(?:\s+[^.]+\.)?$/

/** Splits the APA author list into family names and IEEE-ordered names. */
function parseAuthors(text: string): { families: string[]; authors: string[] } {
  const tokens = text
    .replace(/\.\s*$/, '.')
    .replace(/,?\s*&\s*/g, ', ')
    .split(/,\s*/)
    .map((token) => token.trim())
    .filter(Boolean)
  const families: string[] = []
  const authors: string[] = []
  for (const token of tokens) {
    if (INITIALS.test(token) && families.length > 0) {
      const last = authors.length - 1
      // "Jr." stays after the name: "A. Alvarez, Jr."
      authors[last] = /^(?:Jr|Sr|II|III|IV)\.?$/.test(token)
        ? `${authors[last]}, ${token}`
        : `${token.replace(/\s*-\s*/g, '-').replace(/\.(?=[A-Z])/g, '. ')} ${authors[last]}`
      continue
    }
    const family = token.replace(/\.$/, '')
    families.push(family)
    authors.push(family)
  }
  return { families, authors }
}

/** Parses one APA reference entry; null when it is not in that form. */
export function parseApaReference(text: string): ParsedReference | null {
  const entry = ENTRY.exec(text.replace(/\s+/g, ' '))
  if (!entry) return null
  const { families, authors } = parseAuthors(entry[1])
  if (families.length === 0) return null

  let rest = entry[3].trim()
  const link = /\s*(https?:\/\/\S+?)\.?$/.exec(rest)
  let doi: string | undefined
  let url: string | undefined
  if (link) {
    rest = rest.slice(0, link.index).trim()
    const doiMatch = /doi\.org\/(.+)$/i.exec(link[1])
    if (doiMatch) doi = doiMatch[1]
    else url = link[1]
  }

  const base = { families, authors, year: entry[2] }
  // Proceedings: "Title. In Proceedings of ... (pp. 1–14). Publisher."
  const inAt = rest.search(/[.?!]\s+In\s+/)
  if (inAt !== -1) {
    const title = rest.slice(0, inAt + 1).trim()
    const proceedings = PROCEEDINGS.exec(rest.slice(inAt + 1).trim())
    if (proceedings) {
      return { ...base, kind: 'conference', title, venue: proceedings[1].trim(), pages: proceedings[2]?.trim(), doi, url }
    }
  }

  // Journal: the last sentence is "Venue, vol(issue), pages."; everything before it is the title.
  // The last sentence that reads as a venue wins, so a title with a "?" in it stays whole.
  const sentences = [...rest.matchAll(/[.?!](?=\s+\S)/g)].map((match) => (match.index ?? 0) + 1)
  for (const cut of [...sentences].reverse()) {
    const tail = JOURNAL_TAIL.exec(rest.slice(cut).trim())
    if (tail) {
      return {
        ...base,
        kind: 'journal',
        title: rest.slice(0, cut).trim(),
        venue: tail[1].trim(),
        volume: tail[2],
        issue: tail[3],
        articleNumber: tail[4],
        pages: tail[5],
        doi,
        url,
      }
    }
  }

  // Anything else ("GPT-4 technical report. arXiv."): the first sentence is the title, the rest the source.
  const first = sentences[0]
  const title = first === undefined ? rest : rest.slice(0, first).trim()
  const venue = first === undefined ? '' : rest.slice(first).trim().replace(/\.$/, '')
  return { ...base, kind: 'other', title, venue, doi, url }
}

/** "A, B, and C"; more than six authors are cut to the first with "et al.", as IEEE does. */
function ieeeAuthorList(authors: string[]): string {
  if (authors.length > 6) return `${authors[0]} et al.`
  if (authors.length <= 2) return authors.join(' and ')
  return `${authors.slice(0, -1).join(', ')}, and ${authors[authors.length - 1]}`
}

/** A title with its closing full stop moved inside IEEE's quotes as a comma: “Title,”. */
function quotedTitle(title: string): string {
  const bare = title.replace(/\.$/, '')
  return /[?!]$/.test(bare) ? `“${bare}”` : `“${bare},”`
}

/** One IEEE entry as runs of text, the venue in italics: [before, venue, after]. */
export function formatIeeeReference(ref: ParsedReference, number: number): [string, string, string] {
  const before = `[${number}] ${ieeeAuthorList(ref.authors)}, ${quotedTitle(ref.title)} ${ref.kind === 'conference' ? 'in ' : ''}`
  const parts: string[] = []
  const pages = ref.pages?.replace(/\s*-\s*/g, '–')
  if (ref.kind === 'journal') {
    if (ref.volume) parts.push(`vol. ${ref.volume}`)
    if (ref.issue) parts.push(`no. ${ref.issue}`)
    if (ref.articleNumber) parts.push(`Art. no. ${ref.articleNumber}`)
    if (pages) parts.push(`${pages.includes('–') ? 'pp.' : 'p.'} ${pages}`)
    parts.push(ref.year)
  } else if (ref.kind === 'conference') {
    parts.push(ref.year)
    if (pages) parts.push(`${pages.includes('–') ? 'pp.' : 'p.'} ${pages}`)
  } else {
    parts.push(ref.year)
  }
  if (ref.doi) parts.push(`doi: ${ref.doi}`)
  let after = `${ref.venue ? ', ' : ''}${parts.join(', ')}.`
  if (!ref.doi && ref.url) after += ` [Online]. Available: ${ref.url}`
  return [before, ref.venue, after]
}

/** "(Mathur et al., 2023; Raheja et al., 2023)": one or more author-year citations in brackets. */
const PARENTHETICAL = /\(([^()]*?\b\d{4}[a-z]?)\)/g
/** "Mathur et al. (2023)", "Rechkemmer and Yin (2022)", "OpenAI (2023)": the name and the bracketed year. */
const NARRATIVE = /([A-Z][\p{L}’'-]+)(?:\s+et\s+al\.|\s+(?:and|&)\s+[A-Z][\p{L}’'-]+)?\s+\((\d{4}[a-z]?)\)/gu

/** The lookup key of a source: its first author's family name and the year. */
function keyOf(family: string, year: string): string {
  return `${family.toLowerCase()}|${year}`
}

/** "Mathur et al., 2023" → its key, or null when it is not an author-year citation. */
function citationKey(cite: string): string | null {
  const match = /^\s*(?:e\.g\.,?\s*|see\s+)?([A-Z][\p{L}’'-]+)(?:\s+et\s+al\.|\s+(?:and|&)\s+[A-Z][\p{L}’'-]+)?,?\s+(\d{4}[a-z]?)\s*$/u.exec(cite)
  return match ? keyOf(match[1], match[2]) : null
}

/** "[1], [3]" or a run written "[1]–[3]". */
function bracketList(numbers: number[]): string {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b)
  const out: string[] = []
  for (let i = 0; i < sorted.length; i += 1) {
    let j = i
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j += 1
    out.push(j - i >= 2 ? `[${sorted[i]}]–[${sorted[j]}]` : sorted.slice(i, j + 1).map((n) => `[${n}]`).join(', '))
    i = j
  }
  return out.join(', ')
}

interface Edit {
  from: number
  to: number
  text: string
}

/**
 * Turns an APA reference list and its author-year citations into IEEE numbered references.
 * Returns the new document (the input is not changed).
 */
export function applyIeeeReferencesToDoc(doc: ProseMirrorNode): ProseMirrorNode {
  // The References section: the level 1 heading and the entries up to the next level 1 heading.
  let headingPos = -1
  let end = doc.content.size
  doc.forEach((node, offset) => {
    if (node.type.name !== 'heading' || Number(node.attrs['level']) !== 1) return
    if (headingPos === -1 && normalizeHeadingName(node.textContent) === 'references') headingPos = offset
    else if (headingPos !== -1 && offset > headingPos && end === doc.content.size) end = offset
  })
  if (headingPos === -1) return doc

  const entries: { pos: number; node: ProseMirrorNode; ref: ParsedReference }[] = []
  let alreadyNumbered = false
  // Entries are the section's top-level paragraphs; a list is left as it is.
  doc.forEach((node, pos) => {
    if (pos <= headingPos || pos >= end || node.type.name !== 'paragraph') return
    const text = node.textContent.trim()
    if (!text) return
    if (/^\[\d+\]/.test(text)) alreadyNumbered = true
    const ref = parseApaReference(text)
    if (ref) entries.push({ pos, node, ref })
  })
  if (alreadyNumbered || entries.length === 0) return doc

  const byKey = new Map<string, number>()
  entries.forEach((entry, index) => {
    const key = keyOf(entry.ref.families[0], entry.ref.year)
    if (!byKey.has(key)) byKey.set(key, index)
  })

  // Number the sources by their first citation in the text; sources never cited follow in list order.
  const numberOf = new Map<number, number>()
  const cite = (key: string | null): number | null => {
    if (key === null) return null
    const index = byKey.get(key)
    if (index === undefined) return null
    if (!numberOf.has(index)) numberOf.set(index, numberOf.size + 1)
    return numberOf.get(index) ?? null
  }

  const edits: Edit[] = []
  doc.nodesBetween(0, headingPos, (node, pos) => {
    if (!node.isTextblock) return true
    const text = captionText(node)
    const found: { index: number; length: number; make: () => string | null }[] = []
    for (const match of text.matchAll(PARENTHETICAL)) {
      const keys = match[1].split(/\s*;\s*/).map(citationKey)
      if (keys.length === 0 || keys.some((key) => key === null || !byKey.has(key))) continue
      found.push({
        index: match.index ?? 0,
        length: match[0].length,
        make: () => bracketList(keys.map((key) => cite(key) ?? 0)),
      })
    }
    for (const match of text.matchAll(NARRATIVE)) {
      const key = keyOf(match[1], match[2])
      if (!byKey.has(key)) continue
      const yearAt = (match.index ?? 0) + match[0].lastIndexOf('(')
      if (found.some((f) => yearAt >= f.index && yearAt < f.index + f.length)) continue
      found.push({ index: yearAt, length: match[2].length + 2, make: () => `[${cite(key)}]` })
    }
    // Numbers are handed out in reading order.
    found.sort((a, b) => a.index - b.index)
    for (const item of found) {
      const replacement = item.make()
      if (replacement) edits.push({ from: pos + 1 + item.index, to: pos + 1 + item.index + item.length, text: replacement })
    }
    return false
  })

  entries.forEach((_, index) => {
    if (!numberOf.has(index)) numberOf.set(index, numberOf.size + 1)
  })

  const state = EditorState.create({ doc })
  const tr = state.tr
  edits.sort((a, b) => b.from - a.from)
  for (const edit of edits) tr.insertText(edit.text, edit.from, edit.to)

  // The list, rewritten in citation order where the entries stood.
  const schema = doc.type.schema
  const italic = schema.marks.italic
  const italicMark: Mark[] = italic ? [italic.create()] : []
  const ordered = entries
    .map((entry, index) => ({ entry, number: numberOf.get(index) ?? index + 1 }))
    .sort((a, b) => a.number - b.number)
    .map(({ entry, number }) => {
      const [before, venue, after] = formatIeeeReference(entry.ref, number)
      const content = [schema.text(before)]
      if (venue) content.push(schema.text(venue, italicMark))
      content.push(schema.text(after))
      return entry.node.type.create(entry.node.attrs, content)
    })
  const from = tr.mapping.map(entries[0].pos)
  const last = entries[entries.length - 1]
  const to = tr.mapping.map(last.pos + last.node.nodeSize)
  // Only the entries are replaced; anything between them that is not an entry goes with them.
  tr.replaceWith(from, to, ordered)

  return state.apply(tr).doc
}
