import { diffArrays, diffWords } from 'diff'
import type { Node as PMNode } from '@tiptap/pm/model'

/**
 * What one version changed compared with the version before it, as places in the newer document:
 * the words added (highlighted), the words and paragraphs removed (shown struck out where they were),
 * whole paragraphs added, and paragraphs whose wording stayed but whose formatting changed.
 *
 * The paragraphs are matched first (jsdiff's Myers diff on their text), then a changed paragraph is
 * compared word by word, as in blockDiff.ts; here the result is ProseMirror positions, so the viewer
 * can mark the change on the page itself instead of listing it apart from the page.
 */

export interface Unit {
  /** Position before the node. */
  pos: number
  node: PMNode
  /** The text compared: a paragraph's text, or a marker for a picture. */
  text: string
}

export type ChangeMark =
  | { kind: 'block-add'; pos: number; end: number }
  | { kind: 'block-format'; pos: number; end: number }
  | { kind: 'block-edit'; pos: number; end: number }
  | { kind: 'word-add'; from: number; to: number }
  | { kind: 'word-del'; at: number; text: string }
  /** `at` is the end of the paragraph before the removed one (or the start of the first paragraph, `after` false). */
  | { kind: 'block-del'; at: number; text: string; after: boolean }

export interface VersionChanges {
  marks: ChangeMark[]
  added: number
  removed: number
  edited: number
  formatted: number
}

const clean = (text: string): string => text.replace(/[\u00a0\s]+/g, ' ').trim()

/** The paragraphs (and pictures) of a document, in order, skipping empty ones. */
export function units(doc: PMNode): Unit[] {
  const out: Unit[] = []
  doc.descendants((node, pos) => {
    if (node.isTextblock) {
      const text = clean(node.textContent)
      if (text) out.push({ pos, node, text })
      else {
        // An empty paragraph can still hold a picture.
        node.forEach((child) => {
          if (child.type.name.toLowerCase().includes('image')) out.push({ pos, node, text: pictureKey(child) })
        })
      }
      return false
    }
    if (node.isBlock && node.isAtom) {
      out.push({ pos, node, text: node.type.name.toLowerCase().includes('image') ? pictureKey(node) : `[${node.type.name}]` })
      return false
    }
    return true
  })
  return out
}

function pictureKey(node: PMNode): string {
  const src = String(node.attrs.src ?? '')
  return `[Picture ${src.length > 64 ? `${src.slice(0, 24)}…${src.slice(-24)}` : src}]`
}

/** The document position of a text offset inside a paragraph (offsets count text only, as textContent does). */
export function positionAt(unit: Unit, offset: number): number {
  const start = unit.pos + 1
  let seen = 0
  let found: number | null = null
  unit.node.forEach((child, childOffset) => {
    if (found !== null || !child.isText) return
    const length = child.text?.length ?? 0
    if (offset <= seen + length) found = start + childOffset + (offset - seen)
    seen += length
  })
  return found ?? start + unit.node.content.size
}

/** The formatting of a paragraph without its text: its attributes and the marks on its words. Ids are left out. */
function formatting(node: PMNode): string {
  const attrs = (value: Record<string, unknown>): Record<string, unknown> =>
    Object.fromEntries(Object.entries(value).filter(([key]) => !/id$/i.test(key)))
  const marks: string[] = []
  node.forEach((child) => {
    marks.push(child.marks.map((mark) => `${mark.type.name}${JSON.stringify(attrs(mark.attrs))}`).join(','))
  })
  return `${node.type.name}${JSON.stringify(attrs(node.attrs))}|${marks.join(';')}`
}

/** How much of two paragraphs is the same, 0–1: an edit when high, a replacement when low. */
function overlap(parts: Array<{ value: string; added?: boolean; removed?: boolean }>): number {
  let same = 0
  let total = 0
  for (const part of parts) {
    const length = part.value.trim().length
    total += length
    if (!part.added && !part.removed) same += length
  }
  return total === 0 ? 1 : same / total
}

/** The changes from `older` to `newer`, placed in `newer`. */
export function compareVersions(older: PMNode, newer: PMNode): VersionChanges {
  const a = units(older)
  const b = units(newer)
  const result: VersionChanges = { marks: [], added: 0, removed: 0, edited: 0, formatted: 0 }
  const runs = diffArrays(a.map((unit) => unit.text), b.map((unit) => unit.text))
  let i = 0
  let j = 0
  let k = 0
  // Where a removed paragraph is shown: just after the paragraph that came before it (so on that
  // paragraph's page), or before the first paragraph when it was the first.
  const anchor = (index: number): { at: number; after: boolean } =>
    index > 0 ? { at: b[index - 1].pos + b[index - 1].node.nodeSize, after: true } : { at: b.length ? b[0].pos : 0, after: false }

  while (k < runs.length) {
    const run = runs[k]
    const count = run.count ?? 0
    if (!run.added && !run.removed) {
      for (let n = 0; n < count; n += 1) {
        const before = a[i + n]
        const after = b[j + n]
        if (formatting(before.node) !== formatting(after.node)) {
          result.marks.push({ kind: 'block-format', pos: after.pos, end: after.pos + after.node.nodeSize })
          result.formatted += 1
        }
      }
      i += count
      j += count
      k += 1
      continue
    }
    const removed: Unit[] = []
    const added: Unit[] = []
    const startB = j
    while (k < runs.length && (runs[k].added || runs[k].removed)) {
      const n = runs[k].count ?? 0
      if (runs[k].removed) {
        removed.push(...a.slice(i, i + n))
        i += n
      } else {
        added.push(...b.slice(j, j + n))
        j += n
      }
      k += 1
    }
    const pairs = Math.min(removed.length, added.length)
    const leftover: Unit[] = []
    for (let p = 0; p < pairs; p += 1) {
      const oldUnit = removed[p]
      const newUnit = added[p]
      const isText = newUnit.node.isTextblock && oldUnit.node.isTextblock && !newUnit.text.startsWith('[Picture')
      const parts = isText ? diffWords(oldUnit.node.textContent, newUnit.node.textContent) : []
      if (isText && overlap(parts) >= 0.4) {
        result.edited += 1
        result.marks.push({ kind: 'block-edit', pos: newUnit.pos, end: newUnit.pos + newUnit.node.nodeSize })
        let offset = 0
        for (const part of parts) {
          if (part.added) {
            if (part.value.trim()) result.marks.push({ kind: 'word-add', from: positionAt(newUnit, offset), to: positionAt(newUnit, offset + part.value.length) })
            offset += part.value.length
          } else if (part.removed) {
            if (part.value.trim()) result.marks.push({ kind: 'word-del', at: positionAt(newUnit, offset), text: part.value })
          } else {
            offset += part.value.length
          }
        }
      } else {
        leftover.push(oldUnit)
        result.marks.push({ kind: 'block-add', pos: newUnit.pos, end: newUnit.pos + newUnit.node.nodeSize })
        result.added += 1
      }
    }
    for (const unit of added.slice(pairs)) {
      result.marks.push({ kind: 'block-add', pos: unit.pos, end: unit.pos + unit.node.nodeSize })
      result.added += 1
    }
    // Removed paragraphs are shown, struck out, before what replaced them (or what follows them now).
    const removedAll = [...leftover, ...removed.slice(pairs)]
    const where = anchor(startB)
    for (const unit of removedAll) {
      result.marks.push({ kind: 'block-del', at: where.at, after: where.after, text: unit.text })
      result.removed += 1
    }
  }
  return result
}

/** A position inside each mark's text, for finding its page (the edge of a paragraph can sit on the page before). */
export function markPosition(mark: ChangeMark): number {
  if (mark.kind === 'word-add') return mark.from
  if (mark.kind === 'word-del') return mark.at
  if (mark.kind === 'block-del') return mark.after ? mark.at - 1 : mark.at + 1
  return mark.pos + 1
}
