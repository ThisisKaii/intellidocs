import { describe, expect, it } from 'vitest'
import { abstractEndIndex, frontMatterEndIndex, groupAuthorLines, type FrontMatterBlock } from '../ieeeFrontMatter'

const title = (text: string): FrontMatterBlock => ({ isHeading: true, isTitle: true, text })
const heading = (text: string): FrontMatterBlock => ({ isHeading: true, isTitle: false, text })
const para = (text: string): FrontMatterBlock => ({ isHeading: false, isTitle: false, text })

describe('frontMatterEndIndex', () => {
  it('spans only the title and authors: the Abstract opens the first column', () => {
    const blocks = [title('Paper'), para('A. Author'), para('Abstract—We study…'), para('Index Terms—editors'), heading('I. Introduction'), para('Body')]
    expect(frontMatterEndIndex(blocks)).toBe(2)
    expect(abstractEndIndex(blocks, 2)).toBe(4)
  })

  it('treats an Abstract heading the same way and keeps its paragraphs in the column run', () => {
    const blocks = [title('Paper'), para('A. Author'), heading('Abstract'), para('We study…'), para('More abstract.'), heading('I. Introduction'), para('Body')]
    expect(frontMatterEndIndex(blocks)).toBe(2)
    expect(abstractEndIndex(blocks, 2)).toBe(5)
  })

  it('ends before the first non-title heading when there is no abstract', () => {
    const blocks = [title('Paper'), para('A. Author'), heading('I. Introduction'), para('Body')]
    expect(frontMatterEndIndex(blocks)).toBe(2)
    expect(abstractEndIndex(blocks, 2)).toBe(2)
  })

  it('never takes body text that starts with "Abstract" for the abstract', () => {
    const blocks = [title('Paper'), para('A. Author'), heading('I. Introduction'), para('Abstract syntax trees are…')]
    expect(frontMatterEndIndex(blocks)).toBe(2)
  })

  it('has no front matter when the document has no headings beyond the title', () => {
    expect(frontMatterEndIndex([title('Paper'), para('Body')])).toBe(0)
    expect(frontMatterEndIndex([])).toBe(0)
  })
})

describe('groupAuthorLines', () => {
  it('starts a new author after each e-mail or ORCID line', () => {
    const lines = ['1st Ana Cruz', 'dept. of CS', 'UCLM', 'Cebu, Philippines', 'ana@uclm.edu', '2nd Ben Go', 'UCLM', 'ORCID 0000-0002-1825-0097']
    expect(groupAuthorLines(lines)).toEqual([[0, 1, 2, 3, 4], [5, 6, 7]])
  })

  it('keeps an author block without contact lines as one group', () => {
    expect(groupAuthorLines(['Ada Lovelace', 'Analytical University'])).toEqual([[0, 1]])
    expect(groupAuthorLines([])).toEqual([])
  })
})
