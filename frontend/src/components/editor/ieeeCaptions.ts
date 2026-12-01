import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { EditorState } from '@tiptap/pm/state'

import { captionText, findCaptions, type CaptionKind } from './captionNumbering'
import { toRoman } from './ieeeNumbering'

/**
 * IEEE captions and figure/table references for an IEEE copy.
 *
 * A thesis carried into IEEE format keeps its own captions ("Figure 12: Conceptual Framework",
 * "Table 7") and its own numbers, which run through chapters and appendices the copy no longer
 * has. IEEE numbers the paper's figures 1, 2, 3 ("Fig. 3. Title", below the figure) and its
 * tables I, II, III ("TABLE III" above the table, the title on the next line), and the text
 * refers to them the same way ("Fig. 3", "Table III").
 */

/**
 * "Figure 12: " / "Figure 12. " / "Figure 12 - ": the source's separator after a caption label.
 * Spaces and tabs only: a line break after the label is where a table's title already starts.
 */
const SEPARATOR = /^[ \t]*[.:–—-]?[ \t]*/

/**
 * A figure or table reference in running text: "Figure 12", "Fig. 12", "Figures 3 and 4",
 * "Tables 39–43", "Table 7". Numbers are Arabic, as a thesis writes them.
 */
const REFERENCE = /\b(Figures?|Figs?\.|Tables?)\s+(\d+)(?:(\s*(?:,|and|to|through|[–-])\s*)(\d+))?\b/g

/** Where a sentence starts: the start of the block, or after ". ", "? ", "! " (with closing quotes or brackets). */
function startsSentence(text: string, index: number): boolean {
  return /(?:^|[.!?]["'”’)\]]*\s+)$/.test(text.slice(0, index))
}

/** The IEEE word for a reference: "Fig." / "Figs.", or "Figure" / "Figures" at the start of a sentence; "Table" / "Tables". */
function referenceWord(word: string, plural: boolean, sentenceStart: boolean): string {
  if (/^tab/i.test(word)) return plural ? 'Tables' : 'Table'
  if (sentenceStart) return plural ? 'Figures' : 'Figure'
  return plural ? 'Figs.' : 'Fig.'
}

interface CaptionPlan {
  /** Old number (as the source wrote it) to the copy's new label number, per kind. */
  numbers: Record<CaptionKind, Map<string, string>>
}

/**
 * Rewrites every caption to IEEE style and renumbers it in the copy's order, then points the
 * text's references at the new numbers. A reference to a figure or table the copy does not have
 * is left as it was. Returns the new document (the input is not changed).
 */
export function applyIeeeCaptionsToDoc(doc: ProseMirrorNode): ProseMirrorNode {
  const entries = findCaptions(doc)
  if (entries.length === 0) return doc

  const plan: CaptionPlan = { numbers: { figure: new Map(), table: new Map() } }
  const seen: Record<CaptionKind, Set<string>> = { figure: new Set(), table: new Set() }
  const counts: Record<CaptionKind, number> = { figure: 0, table: 0 }
  /** Each caption's new number, in the copy's order. */
  const newNumbers = new Map<number, string>()
  for (const entry of entries) {
    counts[entry.kind] += 1
    const next = entry.kind === 'figure' ? String(counts.figure) : toRoman(counts.table)
    newNumbers.set(entry.pos, next)
    // A number the source used twice (numbers restarting per chapter) cannot be told apart in the text.
    if (seen[entry.kind].has(entry.number)) plan.numbers[entry.kind].delete(entry.number)
    else plan.numbers[entry.kind].set(entry.number, next)
    seen[entry.kind].add(entry.number)
  }

  const state = EditorState.create({ doc })
  const tr = state.tr
  const schema = doc.type.schema
  const hardBreak = schema.nodes.hardBreak ?? schema.nodes.hard_break
  const captionPositions = new Set(entries.map((entry) => entry.pos))

  // References first, from the end, so earlier positions stay valid; caption blocks are skipped.
  const edits: { from: number; to: number; text: string }[] = []
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    if (captionPositions.has(pos)) return false
    const text = captionText(node)
    for (const match of text.matchAll(REFERENCE)) {
      const kind: CaptionKind = /^tab/i.test(match[1]) ? 'table' : 'figure'
      const first = plan.numbers[kind].get(match[2])
      const second = match[4] === undefined ? undefined : plan.numbers[kind].get(match[4])
      if (first === undefined || (match[4] !== undefined && second === undefined)) continue
      const index = match.index ?? 0
      const word = referenceWord(match[1], match[4] !== undefined || /s\.?$/i.test(match[1]), startsSentence(text, index))
      const replacement = `${word} ${first}${match[4] !== undefined ? `${match[3]}${second}` : ''}`
      if (replacement !== match[0]) edits.push({ from: pos + 1 + index, to: pos + 1 + index + match[0].length, text: replacement })
    }
    return false
  })

  // Captions: "Fig. 3. Title" and "TABLE III" with the title on the next line, tagged as captions.
  for (const entry of entries) {
    const number = newNumbers.get(entry.pos) ?? entry.number
    const label = entry.kind === 'figure' ? `Fig. ${number}` : `TABLE ${number}`
    const text = captionText(entry.node)
    const rest = text.slice(entry.label.length)
    const separator = SEPARATOR.exec(rest)?.[0] ?? ''
    const title = rest.slice(separator.length)
    const from = entry.pos + 1
    const to = from + entry.label.length + separator.length
    if (entry.kind === 'figure') {
      edits.push({ from, to, text: title ? `${label}. ` : `${label}.` })
    } else {
      edits.push({ from, to, text: label })
      // A title on the label's own line moves to the next line, as IEEE sets it.
      if (title && !title.startsWith('\n') && hardBreak) edits.push({ from: to, to, text: '\n' })
    }
  }

  edits.sort((a, b) => b.from - a.from || b.to - a.to)
  for (const edit of edits) {
    if (edit.text === '\n' && hardBreak) tr.insert(edit.from, hardBreak.create())
    else tr.insertText(edit.text, edit.from, edit.to)
  }

  // Tag each caption so the editor styles and renumbers it with the document's IEEE caption settings,
  // and drop the thesis's bold and underline (a UCLM title is both): IEEE captions are plain.
  const plainMarks = ['bold', 'underline'].map((name) => schema.marks[name]).filter((mark) => mark !== undefined)
  for (const entry of entries) {
    const mapped = tr.mapping.map(entry.pos)
    const node = tr.doc.nodeAt(mapped)
    if (!node) continue
    for (const mark of plainMarks) tr.removeMark(mapped + 1, mapped + node.nodeSize - 1, mark)
    if (node.type.spec.attrs && 'captionKind' in node.type.spec.attrs) {
      tr.setNodeMarkup(mapped, undefined, { ...node.attrs, captionKind: entry.kind })
    }
  }

  return tr.docChanged ? state.apply(tr).doc : doc
}
