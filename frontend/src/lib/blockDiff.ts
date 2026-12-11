import { diffArrays, diffWords } from 'diff'

/**
 * What changed between two versions of a document, paragraph by paragraph: only the paragraphs
 * that changed (with one unchanged paragraph on each side for context), never the whole text.
 *
 * The old comparison flattened both documents into one run of words and lined them up word by word:
 * the paragraphs were lost, so a change showed as words floating in the whole document, and a long
 * manuscript made the word table enormous. Here the paragraphs are matched first (jsdiff's Myers
 * diff, fast on long documents) and only a changed paragraph is compared word by word.
 */

export type BlockKind = 'heading' | 'paragraph' | 'item' | 'row' | 'figure'

export interface Block {
  kind: BlockKind
  /** Heading level (1–6); 0 for everything else. */
  level: number
  text: string
}

export interface Segment {
  text: string
  type: 'same' | 'add' | 'del'
}

export interface ChangedBlock {
  kind: BlockKind
  level: number
  /** Added or removed as a whole, or edited inside (its words compared). */
  change: 'add' | 'del' | 'edit'
  segments: Segment[]
}

export interface Hunk {
  /** The unchanged paragraph just before the change, for context. */
  before: Block | null
  blocks: ChangedBlock[]
  after: Block | null
  /** The nearest heading above the change, to say where it is. */
  heading: string | null
  /** Text of a paragraph of the newer document at the change, to find its page in the editor. */
  anchor: string | null
}

export interface BlockDiff {
  hunks: Hunk[]
  added: number
  removed: number
  edited: number
}

const CONTAINERS = new Set(['BODY', 'DIV', 'SECTION', 'ARTICLE', 'MAIN', 'UL', 'OL', 'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'BLOCKQUOTE', 'FIGURE', 'HEADER', 'FOOTER', 'ASIDE', 'NAV'])

/** Text with runs of whitespace (and non-breaking spaces) made single spaces. */
function clean(text: string): string {
  return text.replace(/[ \s]+/g, ' ').trim()
}

/** The paragraphs of an HTML document, in order: headings, paragraphs, list items, table rows, pictures. */
export function htmlBlocks(html: string): Block[] {
  const blocks: Block[] = []
  if (!html) return blocks
  const body = new DOMParser().parseFromString(html, 'text/html').body

  const push = (kind: BlockKind, level: number, text: string): void => {
    const value = clean(text)
    if (value) blocks.push({ kind, level, text: value })
  }

  const walk = (element: Element): void => {
    for (const node of Array.from(element.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) {
        push('paragraph', 0, node.textContent ?? '')
        continue
      }
      if (node.nodeType !== Node.ELEMENT_NODE) continue
      const child = node as Element
      const tag = child.tagName
      const heading = /^H([1-6])$/.exec(tag)
      if (heading) push('heading', Number(heading[1]), child.textContent ?? '')
      else if (tag === 'TR') push('row', 0, Array.from(child.children).map((cell) => clean(cell.textContent ?? '')).join(' | '))
      else if (tag === 'LI') {
        // A list item's own text; a list nested in it follows as its own items.
        const own = Array.from(child.childNodes).filter((part) => !(part instanceof Element && (part.tagName === 'UL' || part.tagName === 'OL')))
        push('item', 0, own.map((part) => part.textContent ?? '').join(' '))
        child.querySelectorAll(':scope > ul, :scope > ol').forEach((list) => walk(list))
      } else if (tag === 'IMG') push('figure', 0, `[Picture${child.getAttribute('alt') ? `: ${child.getAttribute('alt')}` : ''}]`)
      else if (CONTAINERS.has(tag)) walk(child)
      else if (tag === 'HR' || tag === 'BR' || tag === 'STYLE' || tag === 'SCRIPT') continue
      else {
        // A paragraph (or any other block); a picture inside it counts as its own block.
        push('paragraph', 0, child.textContent ?? '')
        child.querySelectorAll('img').forEach((image) => push('figure', 0, `[Picture${image.getAttribute('alt') ? `: ${image.getAttribute('alt')}` : ''}]`))
      }
    }
  }
  walk(body)
  return blocks
}

/** How much of two paragraphs is the same, 0–1: an edit when high, a replacement when low. */
function overlap(segments: Segment[]): number {
  let same = 0
  let total = 0
  for (const segment of segments) {
    const length = segment.text.trim().length
    total += length
    if (segment.type === 'same') same += length
  }
  return total === 0 ? 1 : same / total
}

function wordSegments(before: string, after: string): Segment[] {
  return diffWords(before, after).map((change) => ({
    text: change.value,
    type: change.added ? 'add' : change.removed ? 'del' : 'same',
  }))
}

const whole = (block: Block, change: 'add' | 'del'): ChangedBlock => ({
  kind: block.kind,
  level: block.level,
  change,
  segments: [{ text: block.text, type: change }],
})

/** The changed paragraphs between two documents, grouped where they are next to each other. */
export function diffBlocks(olderHtml: string, newerHtml: string): BlockDiff {
  const a = htmlBlocks(olderHtml)
  const b = htmlBlocks(newerHtml)
  const changes = diffArrays(a.map((block) => block.text), b.map((block) => block.text))

  // The nearest heading at or above each paragraph of either document.
  const headingsOf = (blocks: Block[]): Array<string | null> => {
    let current: string | null = null
    return blocks.map((block) => (block.kind === 'heading' ? (current = block.text) : current))
  }
  const headingA = headingsOf(a)
  const headingB = headingsOf(b)

  const result: BlockDiff = { hunks: [], added: 0, removed: 0, edited: 0 }
  let i = 0 // position in a
  let j = 0 // position in b
  let k = 0
  while (k < changes.length) {
    const change = changes[k]
    const count = change.count ?? 0
    if (!change.added && !change.removed) {
      i += count
      j += count
      k += 1
      continue
    }
    // One run of changes: the removals and additions between two unchanged stretches.
    const removedBlocks: Block[] = []
    const addedBlocks: Block[] = []
    const startA = i
    const startB = j
    while (k < changes.length && (changes[k].added || changes[k].removed)) {
      const run = changes[k]
      const n = run.count ?? 0
      if (run.removed) {
        removedBlocks.push(...a.slice(i, i + n))
        i += n
      } else {
        addedBlocks.push(...b.slice(j, j + n))
        j += n
      }
      k += 1
    }

    // A removed paragraph and the added one in its place are one edit when they share most words.
    const blocks: ChangedBlock[] = []
    const pairs = Math.min(removedBlocks.length, addedBlocks.length)
    const leftoverRemoved: Block[] = []
    const leftoverAdded: Block[] = []
    for (let p = 0; p < pairs; p += 1) {
      const segments = wordSegments(removedBlocks[p].text, addedBlocks[p].text)
      if (overlap(segments) >= 0.4) {
        blocks.push({ kind: addedBlocks[p].kind, level: addedBlocks[p].level, change: 'edit', segments })
        result.edited += 1
      } else {
        leftoverRemoved.push(removedBlocks[p])
        leftoverAdded.push(addedBlocks[p])
      }
    }
    leftoverRemoved.push(...removedBlocks.slice(pairs))
    leftoverAdded.push(...addedBlocks.slice(pairs))
    for (const block of leftoverRemoved) blocks.push(whole(block, 'del'))
    for (const block of leftoverAdded) blocks.push(whole(block, 'add'))
    result.removed += leftoverRemoved.length
    result.added += leftoverAdded.length

    const firstChanged = addedBlocks[0] ?? null
    result.hunks.push({
      before: startB > 0 ? b[startB - 1] : null,
      blocks,
      after: j < b.length ? b[j] : null,
      heading:
        (firstChanged?.kind === 'heading' ? firstChanged.text : null) ??
        (addedBlocks.length > 0 ? headingB[startB] : null) ??
        (startB > 0 ? headingB[startB - 1] : null) ??
        (removedBlocks.length > 0 ? headingA[startA] : null),
      anchor: firstChanged?.text ?? (startB > 0 ? b[startB - 1].text : j < b.length ? b[j].text : null),
    })
  }
  return result
}
