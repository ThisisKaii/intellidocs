import { isAuthorColor } from './authorColors'

export interface DiffToken {
  text: string
  type: 'same' | 'add' | 'del'
}

/** Split HTML into word tokens, ignoring tags. */
function tokenize(html: string): string[] {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
}

/** Longest-common-subsequence diff between two html strings at word granularity. */
export function diffWords(originalHtml: string, revisedHtml: string): DiffToken[] {
  const a = tokenize(originalHtml)
  const b = tokenize(revisedHtml)

  const n = a.length
  const m = b.length
  const table: number[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i][j] =
        a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1])
    }
  }

  const out: DiffToken[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ text: a[i], type: 'same' })
      i++
      j++
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      out.push({ text: a[i], type: 'del' })
      i++
    } else {
      out.push({ text: b[j], type: 'add' })
      j++
    }
  }
  while (i < n) out.push({ text: a[i++], type: 'del' })
  while (j < m) out.push({ text: b[j++], type: 'add' })
  return out
}

/** A run of unchanged words left out of a comparison. */
type ShownToken = DiffToken | { text: ''; type: 'gap' }

/**
 * Keeps only the changes and `context` unchanged words on each side of them, so a small change in a
 * long document is in view at once; each stretch left out becomes one "…". A comparison with no
 * change at all is kept whole.
 */
function withContext(tokens: DiffToken[], context: number): ShownToken[] {
  const changed = tokens.map((token) => token.type !== 'same')
  if (!changed.includes(true)) return tokens
  const near = (index: number): boolean => {
    for (let k = Math.max(0, index - context); k <= Math.min(tokens.length - 1, index + context); k += 1) {
      if (changed[k]) return true
    }
    return false
  }
  const out: ShownToken[] = []
  tokens.forEach((token, index) => {
    if (near(index)) out.push(token)
    else if (out[out.length - 1]?.type !== 'gap') out.push({ text: '', type: 'gap' })
  })
  return out
}

/** Escape text so diff words are never re-parsed as markup. */
function escapeDiffText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Word diff of a saved snapshot against the current document as safe HTML: words only in
 * the current text are `diff-add`, words only in the snapshot are `diff-del`. Both inputs
 * must be the full document HTML; comparing against a shortened summary would show
 * everything past the cut-off as deleted.
 */
export function diffToHtml(snapshotHtml: string, currentHtml: string, authorColor?: string, context?: number): string {
  // With the author's colour (from authorColors), the changes are highlighted in it, as Google Docs
  // shows who made them; only a colour from that palette is ever written into the markup.
  const by = authorColor && isAuthorColor(authorColor) ? ` diff-by-author" style="--author: ${authorColor}` : ''
  const tokens = diffWords(snapshotHtml, currentHtml)
  return (context === undefined ? tokens : withContext(tokens, context))
    .map((token) => {
      if (token.type === 'gap') return '<span class="diff-gap">…</span>'
      if (token.type === 'add') return `<span class="diff-add${by}">${escapeDiffText(token.text)}</span>`
      if (token.type === 'del') return `<span class="diff-del${by}">${escapeDiffText(token.text)}</span>`
      return escapeDiffText(token.text)
    })
    .join(' ')
}
