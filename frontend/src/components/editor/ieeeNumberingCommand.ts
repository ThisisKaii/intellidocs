import type { Editor } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { EditorState, type Transaction } from '@tiptap/pm/state'

import {
  applyIeeeNumberingToTexts,
  leadingNumberLength,
  type IeeeHeadingLevel,
  type IeeeHeadingText,
} from './ieeeNumbering'

/** A heading located in the document, with its absolute content range. */
interface LocatedHeading extends IeeeHeadingText {
  from: number
  to: number
}

const HEADING_LEVELS: ReadonlySet<number> = new Set([1, 2, 3])

/** The marker the IEEE restructure puts above content it could not place (see ieeeScaffold). */
const UNMAPPED_HEADING = 'unmapped content'

/**
 * Collects every level 1-3 heading in the document, in document order, up to
 * and including an "Unmapped Content" marker. Content kept under that marker
 * is not part of the paper's sections, so its headings keep their own text.
 */
function collectHeadings(doc: ProseMirrorNode): LocatedHeading[] {
  const found: LocatedHeading[] = []
  let stopped = false

  doc.descendants((node, pos) => {
    if (stopped) {
      return false
    }
    if (node.type.name !== 'heading') {
      return true
    }
    if (node.textContent.trim().toLowerCase() === UNMAPPED_HEADING) {
      stopped = true
    }

    const level = node.attrs['level']
    if (typeof level !== 'number' || !HEADING_LEVELS.has(level)) {
      return true
    }

    const docRole = node.attrs['docRole']
    found.push({
      level: level as IeeeHeadingLevel,
      text: node.textContent,
      unnumbered: docRole === 'title',
      from: pos + 1,
      to: pos + 1 + node.content.size,
    })
    return false
  })

  return found
}

/** Build a transaction that adds IEEE section labels to headings in `doc`, or null if already up to date. */
function buildIeeeNumberingTransaction(doc: ProseMirrorNode, tr: Transaction): boolean {
  const headings = collectHeadings(doc)
  if (headings.length === 0) {
    return false
  }

  const nextTexts = applyIeeeNumberingToTexts(headings)
  let changed = false

  for (let index = headings.length - 1; index >= 0; index -= 1) {
    const heading = headings[index]
    const next = nextTexts[index]
    if (next === heading.text.trim()) {
      continue
    }

    const oldLabelLength = leadingNumberLength(heading.text)
    const nextLabelLength = leadingNumberLength(next)
    const nextLabel = next.slice(0, nextLabelLength)
    if (heading.text.slice(0, oldLabelLength) === nextLabel) {
      continue
    }

    if (nextLabel === '') {
      tr.delete(heading.from, heading.from + oldLabelLength)
    } else {
      tr.insertText(nextLabel, heading.from, heading.from + oldLabelLength)
    }
    changed = true
  }

  return changed
}

/**
 * Renumbers the document's headings to IEEE convention.
 *
 * Only each heading's leading label ("I. ", "A. ", "1) ") is replaced, so bold,
 * italic and links inside the heading survive. Edits are applied from the last
 * heading to the first, because an edit that changes a label's length would
 * otherwise shift the positions of every heading after it.
 *
 * Existing numbers are stripped first, so running this twice is a no-op.
 * Returns true when any heading changed, which lets the caller skip a no-op
 * transaction and its behavior event.
 */
export function applyIeeeNumbering(editor: Editor): boolean {
  const tr = editor.state.tr
  if (!buildIeeeNumberingTransaction(editor.state.doc, tr)) {
    return false
  }

  editor.view.dispatch(tr)
  return true
}

/** Purely returns a renumbered copy of an offscreen ProseMirror document without touching any editor. */
export function applyIeeeNumberingToDoc(doc: ProseMirrorNode): ProseMirrorNode {
  const state = EditorState.create({ doc })
  const tr = state.tr
  if (!buildIeeeNumberingTransaction(doc, tr)) {
    return doc
  }
  return state.apply(tr).doc
}
