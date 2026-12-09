import { describe, expect, it } from 'vitest'
import { writeFileSync } from 'node:fs'
import JSZip from 'jszip'

import { buildIeeeDocxBlob } from '../ieeeExport'

const SAMPLE_HTML = `
<h1 data-doc-role="title">Deep Learning for Slide Recognition</h1>
<p>Ada Lovelace</p>
<p>Analytical University, London, UK</p>
<p><strong><em>Abstract</em></strong>—We present a method for recognising slides.</p>
<p><strong><em>Index Terms</em></strong>—recognition, slides, learning.</p>
<h1>I. Introduction</h1>
<p>Slides are everywhere [1]. This body text should be justified in two columns.</p>
<h2>A. Problem Statement</h2>
<p>We state the problem.</p>
<h3>1) Background:</h3>
<p>Prior art.</p>
<p data-caption-kind="figure">Figure 1. A caption written by the author.</p>
<h1>References</h1>
<p>[1] A. Author, "A title," Journal, vol. 1, 2020.</p>
`

/** Unzips a generated docx Blob and returns word/document.xml. */
async function documentXml(blob: Blob): Promise<string> {
  const zip = await JSZip.loadAsync(await blob.arrayBuffer())
  return zip.file('word/document.xml')!.async('string')
}

describe('buildIeeeDocxBlob', () => {
  it('writes Letter page, IEEE margins and a continuous two-column section', async () => {
    const blob = await buildIeeeDocxBlob(SAMPLE_HTML, 'Sample')
    const xml = await documentXml(blob)

    expect(xml).toContain('w:w="12240"')
    expect(xml).toContain('w:top="1080"')
    expect(xml).toContain('w:bottom="1440"')
    expect(xml).toContain('w:left="900"')
    expect(xml).toContain('w:right="900"')
    expect(xml).toContain('w:type w:val="continuous"')
    expect(xml).toMatch(/<w:cols [^>]*w:num="2"/)
    expect(xml).toMatch(/<w:cols [^>]*w:space="360"/)
    expect(xml).toContain('I. Introduction')
    expect(xml).toContain('1) Background:')
    expect(xml).toContain('Figure 1. A caption written by the author.')

    const out = process.env.IEEE_SAMPLE_OUT
    if (out) writeFileSync(out, Buffer.from(await blob.arrayBuffer()))
  })

  it('opens the first column with the Abstract and Index Terms and sets the authors side by side', async () => {
    const html =
      '<h1 data-doc-role="title">Paper</h1>' +
      '<p>1st Ana Cruz</p><p>UCLM</p><p>ana@uclm.edu</p>' +
      '<p>2nd Ben Go</p><p>UCLM</p><p>ben@uclm.edu</p>' +
      '<p><strong><em>Abstract</em></strong>—Short abstract.</p>' +
      '<p><strong><em>Index Terms</em></strong>—a, b, c.</p>' +
      '<h1>I. Introduction</h1><p>Body.</p>'
    const xml = await documentXml(await buildIeeeDocxBlob(html, 'Authors'))
    const sections = xml.split('<w:sectPr')
    // The full-width first section holds the title and an author table, not the abstract.
    expect(sections[0]).toContain('Ana Cruz')
    expect(sections[0]).toContain('<w:tbl>')
    expect(sections[0]).not.toContain('Short abstract.')
    // The two-column section opens with the abstract, then the body.
    expect(sections[1]).toContain('Short abstract.')
    expect(sections[1].indexOf('Short abstract.')).toBeLessThan(sections[1].indexOf('I. Introduction'))
    // A closing continuous section balances the last page.
    expect(sections).toHaveLength(4)
  })
})


describe('IEEE reference list in the Word export', () => {
  it('sets "[n]" flush left with a tab to a hanging indent, so the entries form a column', async () => {
    const xml = await documentXml(await buildIeeeDocxBlob(SAMPLE_HTML, 'Sample'))
    const entry = /<w:p>(?:(?!<\/w:p>).)*A\. Author(?:(?!<\/w:p>).)*<\/w:p>/s.exec(xml)?.[0] ?? ''
    expect(entry).toContain('<w:ind w:left="360" w:hanging="360"/>')
    expect(entry).toMatch(/<w:tab w:val="left" w:pos="360"\/>/)
    expect(entry).toMatch(/<w:t xml:space="preserve">\[1\]<\/w:t>.*<w:tab\/>.*A\. Author/s)
    expect(entry).not.toContain('[1] A.')
  })
})
