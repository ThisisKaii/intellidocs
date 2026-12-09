import { describe, expect, it } from 'vitest'

import { buildIeeeLayoutHtml } from '../IeeePrintPreview'
import { referenceColumnInches, splitReferenceLabel } from '../ieeeReferenceLayout'

describe('IEEE reference list layout', () => {
  it('splits the number off an entry and keeps its inline formatting', () => {
    const p = document.createElement('p')
    p.innerHTML = '[12] A. Author, “Title,” <em>IEEE Trans. Softw. Eng.</em>, 2020.'
    const split = splitReferenceLabel(p)
    expect(split?.label).toBe('[12]')
    expect(split?.body.innerHTML).toBe('A. Author, “Title,” <em>IEEE Trans. Softw. Eng.</em>, 2020.')
    expect(p.textContent?.startsWith('[12]')).toBe(true)
  })

  it('widens the number column only from [100]', () => {
    expect(referenceColumnInches(99)).toBe(0.25)
    expect(referenceColumnInches(100)).toBeGreaterThan(0.25)
  })

  it('puts each number in its own hanging column in the print preview', () => {
    const html = buildIeeeLayoutHtml(
      '<h1>I. Introduction</h1><p>[1] is cited here.</p><h1>References</h1><p>[1] A. Author, “T,” 2020.</p><p>[2] B. Author, “U,” 2021.</p>'
    )
    const host = document.createElement('div')
    host.innerHTML = html
    const refs = host.querySelectorAll('p.ieee-ref')
    expect(refs).toHaveLength(2)
    expect(refs[0].querySelector('.ieee-ref-num')?.textContent).toBe('[1]')
    expect(refs[0].textContent).toBe('[1]A. Author, “T,” 2020.')
    // Body text that happens to start with "[1]" is not a reference.
    expect(host.querySelectorAll('.ieee-ref-num')).toHaveLength(2)
  })
})
