import { describe, expect, it } from 'vitest'

import { authorColor, isAuthorColor } from './authorColors'
import { diffToHtml } from './htmlDiff'
import { versionAuthors } from '@/components/editor/HistoryPanel'
import type { DocumentVersion } from '@/services/api'

describe('author colours in history', () => {
  it('gives the same person the same colour every time', () => {
    expect(authorColor('user-a')).toBe(authorColor('user-a'))
    expect(isAuthorColor(authorColor('user-b'))).toBe(true)
  })

  it('highlights a version’s changes in its author’s colour', () => {
    const color = authorColor('user-a')
    const html = diffToHtml('<p>one two</p>', '<p>one three</p>', color)
    expect(html).toContain(`class="diff-del diff-by-author" style="--author: ${color}">two`)
    expect(html).toContain(`class="diff-add diff-by-author" style="--author: ${color}">three`)
  })

  it('never writes a colour it did not hand out', () => {
    const html = diffToHtml('<p>a</p>', '<p>b</p>', 'red;background:url(x)')
    expect(html).not.toContain('style=')
  })

  it('lists the person who saved a version first', () => {
    const version = {
      edited_by: 'b',
      contributor_names: [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Ben' }],
    } as DocumentVersion
    expect(versionAuthors(version).map((p) => p.name)).toEqual(['Ben', 'Ana'])
  })
})

describe('comparison context', () => {
  it('keeps the change in view and folds long unchanged stretches into one ellipsis', () => {
    const words = Array.from({ length: 60 }, (_, i) => `w${i}`).join(' ')
    const html = diffToHtml(`<p>${words}</p>`, `<p>${words} added</p>`, undefined, 3)
    expect(html.startsWith('<span class="diff-gap">…</span> w57 w58 w59')).toBe(true)
    expect(html).toContain('<span class="diff-add">added</span>')
    expect(html.match(/diff-gap/g)).toHaveLength(1)
  })
})
