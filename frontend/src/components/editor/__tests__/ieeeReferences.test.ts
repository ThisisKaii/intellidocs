import { describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'

import { buildIeeeHtmlFromDoc } from '../ieeeConvertCommand'
import { applyIeeeReferencesToDoc, formatIeeeReference, parseApaReference } from '../ieeeReferences'

function createEditor(content: string): Editor {
  return new Editor({ extensions: [StarterKit], content })
}

/** Entries as the manuscript writes them (APA 7). */
const MATHUR =
  'Mathur, P., Jain, R., Gu, J., Dernoncourt, F., Manocha, D., & Morariu, V. I. (2023). DocEdit: Language-guided document editing. Proceedings of the AAAI Conference on Artificial Intelligence, 37(2), 1914–1922. https://doi.org/10.1609/aaai.v37i2.25282'
const RAHEJA =
  'Raheja, V., Kumar, D., Koo, R., & Kang, D. (2023). CoEdIT: Text editing by task-specific instruction tuning. In Findings of the Association for Computational Linguistics: EMNLP 2023 (pp. 5274–5291). Association for Computational Linguistics. https://doi.org/10.18653/v1/2023.findings-emnlp.350'
const OPENAI = 'OpenAI. (2023). GPT-4 technical report. arXiv. https://arxiv.org/abs/2303.08774'
const DAVID =
  'David, I., & Gelbard, R. (2023). Does agile methodology fit all characteristics of software projects? Review and analysis. Empirical Software Engineering, 28(4), Article 105. https://doi.org/10.1007/s10664-023-10334-7'
const SAMORTIN =
  'Samortin, M., Corcuera, L., Alvarez, A., Jr., & Palmero, H. (2022). Education and the pandemic: Examining students’ remote learning experiences in the Philippines. International Journal of Scholars in Education, 5(1), 1–13. https://doi.org/10.52134/ueader.1064312'
const CLOTWORTHY =
  'Clotworthy, A., Davies, M., Cadman, T. J., Bengtsson, J., Andersen, T. O., Kadawathagedara, M., Vinther, J. L., Nguyen, T.-L., & Varga, T. V. (2023). Saving time and money in biomedical publishing: The case for free-format submissions with minimal requirements. BMC Medicine, 21, Article 172. https://doi.org/10.1186/s12916-023-02882-y'

const line = (ref: string, n: number): string => formatIeeeReference(parseApaReference(ref)!, n).join('')

describe('IEEE reference entries', () => {
  it('writes a journal article the IEEE way', () => {
    expect(line(MATHUR, 1)).toBe(
      '[1] P. Mathur, R. Jain, J. Gu, F. Dernoncourt, D. Manocha, and V. I. Morariu, “DocEdit: Language-guided document editing,” ' +
        'Proceedings of the AAAI Conference on Artificial Intelligence, vol. 37, no. 2, pp. 1914–1922, 2023, doi: 10.1609/aaai.v37i2.25282.'
    )
  })

  it('writes a proceedings paper with "in" and the pages after the year', () => {
    expect(line(RAHEJA, 2)).toBe(
      '[2] V. Raheja, D. Kumar, R. Koo, and D. Kang, “CoEdIT: Text editing by task-specific instruction tuning,” in ' +
        'Findings of the Association for Computational Linguistics: EMNLP 2023, 2023, pp. 5274–5291, doi: 10.18653/v1/2023.findings-emnlp.350.'
    )
  })

  it('keeps a group author and gives a plain link as [Online]', () => {
    expect(line(OPENAI, 3)).toBe('[3] OpenAI, “GPT-4 technical report,” arXiv, 2023. [Online]. Available: https://arxiv.org/abs/2303.08774')
  })

  it('handles a question title, an article number, a suffix and more than six authors', () => {
    expect(line(DAVID, 4)).toBe(
      '[4] I. David and R. Gelbard, “Does agile methodology fit all characteristics of software projects? Review and analysis,” ' +
        'Empirical Software Engineering, vol. 28, no. 4, Art. no. 105, 2023, doi: 10.1007/s10664-023-10334-7.'
    )
    expect(line(SAMORTIN, 5)).toMatch(/^\[5\] M\. Samortin, L\. Corcuera, A\. Alvarez, Jr\., and H\. Palmero, “Education/)
    expect(line(CLOTWORTHY, 6)).toMatch(/^\[6\] A\. Clotworthy et al\., “Saving time/)
    expect(line(CLOTWORTHY, 6)).toContain('BMC Medicine, vol. 21, Art. no. 172, 2023')
  })
})

describe('IEEE references in a copy', () => {
  const PAPER =
    '<h1>Introduction</h1>' +
    '<p>Editors follow commands (Raheja et al., 2023; Mathur et al., 2023). OpenAI (2023) describes GPT-4.</p>' +
    '<p>Mathur et al. (2023) edit documents. An unlisted source (Nobody, 2020) stays.</p>' +
    '<h1>References</h1>' +
    `<p>${MATHUR}</p><p>${OPENAI}</p><p>${RAHEJA}</p><p>${DAVID}</p>`

  it('numbers the sources by first citation and lists them in that order', () => {
    const editor = createEditor(PAPER)
    const out = applyIeeeReferencesToDoc(editor.state.doc)
    const blocks: string[] = []
    out.forEach((node) => blocks.push(node.textContent))
    expect(blocks[1]).toBe('Editors follow commands [1], [2]. OpenAI [3] describes GPT-4.')
    expect(blocks[2]).toBe('Mathur et al. [2] edit documents. An unlisted source (Nobody, 2020) stays.')
    expect(blocks.slice(4).map((text) => text.slice(0, 14))).toEqual([
      '[1] V. Raheja,',
      '[2] P. Mathur,',
      '[3] OpenAI, “G',
      '[4] I. David a',
    ])
  })

  it('sets the venue in italics', () => {
    const out = applyIeeeReferencesToDoc(createEditor(PAPER).state.doc)
    const italic: string[] = []
    out.descendants((node) => {
      if (node.isText && node.marks.some((mark) => mark.type.name === 'italic')) italic.push(node.text ?? '')
    })
    expect(italic).toContain('Proceedings of the AAAI Conference on Artificial Intelligence')
  })

  it('leaves a list that is already numbered alone', () => {
    const doc = createEditor('<h1>Intro</h1><p>As shown in [1].</p><h1>References</h1><p>[1] A. Author, “T,” 2020.</p>').state.doc
    expect(applyIeeeReferencesToDoc(doc)).toBe(doc)
  })

  it('is part of an IEEE copy', () => {
    const editor = createEditor(
      '<h1>Introduction</h1><p>See Raheja et al. (2023).</p><h1>Methodology</h1><p>Steps.</p>' +
        `<h1>Results and Discussion</h1><p>Found.</p><h1>References</h1><p>${RAHEJA}</p>`
    )
    const html = buildIeeeHtmlFromDoc(editor.state.doc, editor.schema) ?? ''
    expect(html).toContain('See Raheja et al. [1].')
    expect(html).toContain('[1] V. Raheja')
  })
})
