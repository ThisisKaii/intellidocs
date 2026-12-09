/**
 * How an IEEE reference list sits on the page. The IEEE Reference Guide (II. Style): "Reference
 * numbers are set flush left and form a column of their own, hanging out beyond the body of the
 * reference." So every entry's text starts at the same distance from the margin, and the "[n]"
 * hangs in the space to its left. The print preview and the Word export both lay it out this way.
 */

/** "[12] " at the start of an entry. */
const REFERENCE_NUMBER = /^\s*\[(\d+)\]\s*/

/** True for the heading that opens the reference list: "References", "REFERENCES". */
export function isReferencesHeading(text: string): boolean {
  return /^references$/i.test(text.trim())
}

/** The number an entry starts with, or null when it does not start with "[n]". */
export function referenceNumber(text: string): number | null {
  const match = REFERENCE_NUMBER.exec(text)
  return match ? Number(match[1]) : null
}

/**
 * Width of the number column, in inches: wide enough for the list's largest number at 9pt.
 * "[99]" fits in a quarter inch; "[100]" and up need a little more.
 */
export function referenceColumnInches(largest: number): number {
  return largest >= 100 ? 0.33 : 0.25
}

/**
 * Splits an entry into its "[n]" label and a copy of the element without it, inline formatting kept
 * (the venue stays in italics). Returns null when the entry has no leading number.
 */
export function splitReferenceLabel(el: Element): { label: string; body: Element } | null {
  const match = REFERENCE_NUMBER.exec(el.textContent ?? '')
  if (!match) return null
  const body = el.cloneNode(true) as Element
  let remaining = match[0].length
  // Remove the label's characters from the first text nodes, wherever inline tags put them.
  const walker = body.ownerDocument.createTreeWalker(body, NodeFilter.SHOW_TEXT)
  while (remaining > 0) {
    const node = walker.nextNode()
    if (!node) break
    const text = node.textContent ?? ''
    const cut = Math.min(remaining, text.length)
    node.textContent = text.slice(cut)
    remaining -= cut
  }
  return { label: `[${match[1]}]`, body }
}
