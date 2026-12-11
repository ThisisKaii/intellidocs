import { describe, expect, it } from 'vitest'
import { diffBlocks, htmlBlocks } from './blockDiff'

const paragraphs = (count: number, prefix = 'Paragraph'): string =>
  Array.from({ length: count }, (_, i) => `<p>${prefix} ${i + 1} says something unchanged about the study.</p>`).join('')

describe('htmlBlocks', () => {
  it('keeps headings, paragraphs, list items and table rows apart', () => {
    const blocks = htmlBlocks('<h2>Methods</h2><p>One.</p><ul><li>First</li><li>Second</li></ul><table><tr><td>A</td><td>B</td></tr></table>')
    expect(blocks).toEqual([
      { kind: 'heading', level: 2, text: 'Methods' },
      { kind: 'paragraph', level: 0, text: 'One.' },
      { kind: 'item', level: 0, text: 'First' },
      { kind: 'item', level: 0, text: 'Second' },
      { kind: 'row', level: 0, text: 'A | B' },
    ])
  })
})

describe('diffBlocks', () => {
  it('shows only the edited paragraph of a long document, not the whole text', () => {
    const older = `<h1>Introduction</h1>${paragraphs(40)}`
    const newer = older.replace('Paragraph 20 says something unchanged', 'Paragraph 20 says something revised')
    const diff = diffBlocks(older, newer)
    expect(diff.hunks).toHaveLength(1)
    expect(diff.edited).toBe(1)
    const [hunk] = diff.hunks
    expect(hunk.blocks).toHaveLength(1)
    expect(hunk.blocks[0].segments.filter((s) => s.type === 'del').map((s) => s.text.trim())).toEqual(['unchanged'])
    expect(hunk.blocks[0].segments.filter((s) => s.type === 'add').map((s) => s.text.trim())).toEqual(['revised'])
    expect(hunk.before?.text).toContain('Paragraph 19')
    expect(hunk.after?.text).toContain('Paragraph 21')
    expect(hunk.heading).toBe('Introduction')
    expect(hunk.anchor).toContain('Paragraph 20 says something revised')
  })

  it('reports an added paragraph and a removed one as wholes, in separate places', () => {
    const older = paragraphs(10)
    const newer = older
      .replace('<p>Paragraph 3 says', '<p>A brand new finding about the respondents.</p><p>Paragraph 3 says')
      .replace(/<p>Paragraph 8 says[^<]*<\/p>/, '')
    const diff = diffBlocks(older, newer)
    expect(diff.hunks).toHaveLength(2)
    expect(diff.added).toBe(1)
    expect(diff.removed).toBe(1)
    expect(diff.hunks[0].blocks[0]).toMatchObject({ change: 'add', segments: [{ text: 'A brand new finding about the respondents.', type: 'add' }] })
    expect(diff.hunks[1].blocks[0].change).toBe('del')
  })

  it('finds nothing when only the formatting changed', () => {
    expect(diffBlocks('<p>Same <b>words</b> here.</p>', '<p>Same <i>words</i> here.</p>').hunks).toHaveLength(0)
  })

  it('handles a long manuscript quickly', () => {
    const older = paragraphs(3000)
    const newer = older.replace('Paragraph 1500 says', 'Paragraph 1500 now says')
    const started = performance.now()
    const diff = diffBlocks(older, newer)
    expect(performance.now() - started).toBeLessThan(2000)
    expect(diff.hunks).toHaveLength(1)
  })
})
