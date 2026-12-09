import { describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Heading from '@tiptap/extension-heading'

import { getBlueprint } from '../documentBlueprints'
import { applyIeeeCaptionsToDoc } from '../ieeeCaptions'
import { buildIeeeHtmlFromDoc, buildIeeeHtmlFromHtml, convertToIeee } from '../ieeeConvertCommand'
import {
  applyIeeeNumberingToTexts,
  computeIeeeNumbers,
  isUnnumberedIeeeHeading,
  leadingNumberLength,
  stripIeeeNumber,
} from '../ieeeNumbering'
import { applyIeeeNumbering } from '../ieeeNumberingCommand'
import {
  buildScaffold,
  canonicalSectionName,
  mergeRunIn,
  removeRunInLabel,
  renderScaffoldHtml,
  type SourceSection,
} from '../ieeeScaffold'

/** Headings with the title role, as the real editor defines them. */
const RoleHeading = Heading.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      docRole: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute('data-doc-role'),
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.docRole ? { 'data-doc-role': String(attributes.docRole) } : {},
      },
    }
  },
})

/** An editor with the schema the IEEE commands expect. */
function createEditor(content: string): Editor {
  return new Editor({ extensions: [StarterKit.configure({ heading: false }), RoleHeading], content })
}

/** Text of every heading in the editor, in order. */
function headingTexts(editor: Editor): string[] {
  const texts: string[] = []
  editor.state.doc.forEach((node) => {
    if (node.type.name === 'heading') texts.push(node.textContent)
  })
  return texts
}

const section = (heading: string | null, html: string, isTitle = false): SourceSection => ({ heading, html, isTitle })

describe('IEEE heading numbering text rules', () => {
  it('numbers levels with Roman numerals, letters and numerals, resetting lower tiers', () => {
    expect(
      computeIeeeNumbers([{ level: 1 }, { level: 2 }, { level: 2 }, { level: 3 }, { level: 1 }, { level: 2 }])
    ).toEqual(['I.', 'A.', 'B.', '1)', 'II.', 'A.'])
  })

  it('strips real number labels but never a word that only looks like one', () => {
    expect(stripIeeeNumber('I. Introduction')).toBe('Introduction')
    expect(stripIeeeNumber('B. Objectives')).toBe('Objectives')
    expect(stripIeeeNumber('1) Background:')).toBe('Background:')
    expect(stripIeeeNumber('1.2 Scope')).toBe('Scope')
    expect(stripIeeeNumber('Mix. Results')).toBe('Mix. Results')
    expect(leadingNumberLength('IV. Results')).toBe(4)
  })

  it('leaves the title, abstract, references and appendices unnumbered', () => {
    expect(isUnnumberedIeeeHeading('References:')).toBe(true)
    expect(isUnnumberedIeeeHeading('Appendix A: Proofs')).toBe(true)
    expect(isUnnumberedIeeeHeading('Bibliography')).toBe(true)
    const texts = applyIeeeNumberingToTexts([
      { level: 1, text: 'My Paper', unnumbered: true },
      { level: 1, text: 'Abstract' },
      { level: 1, text: 'Introduction' },
      { level: 1, text: 'References' },
    ])
    expect(texts).toEqual(['My Paper', 'Abstract', 'I. Introduction', 'References'])
  })

  it('is idempotent', () => {
    const once = applyIeeeNumberingToTexts([{ level: 1, text: 'Introduction' }, { level: 2, text: 'Scope' }])
    const twice = applyIeeeNumberingToTexts(once.map((text, i) => ({ level: (i === 0 ? 1 : 2) as 1 | 2, text })))
    expect(twice).toEqual(once)
  })
})

describe('applyIeeeNumbering in the editor', () => {
  it('numbers every heading correctly even though each label shifts the positions after it', () => {
    const editor = createEditor('<h1>Intro</h1><p>a</p><h1>Method</h1><p>b</p><h1>Results</h1><p>c</p><h1>Conclusion</h1>')
    expect(applyIeeeNumbering(editor)).toBe(true)
    const headings = headingTexts(editor)
    expect(headings).toEqual(['I. Intro', 'II. Method', 'III. Results', 'IV. Conclusion'])
  })

  it('keeps bold text inside a heading and does nothing on a second run', () => {
    const editor = createEditor('<h1><strong>Bold</strong> intro</h1><h1>Next</h1>')
    applyIeeeNumbering(editor)
    expect(editor.getHTML()).toContain('<strong>I. Bold</strong> intro')
    const html = editor.getHTML()
    expect(applyIeeeNumbering(editor)).toBe(false)
    expect(editor.getHTML()).toBe(html)
  })
})

describe('IEEE scaffold rules', () => {
  it('folds common alternative section names into the IEEE slots', () => {
    expect(canonicalSectionName('Methodology')).toBe('methodology')
    expect(canonicalSectionName('II. Results')).toBe('results and discussion')
    expect(canonicalSectionName('Keywords')).toBe('index terms')
    expect(canonicalSectionName('Introduction')).toBe('introduction')
  })

  it('reads thesis chapter headings as their IEEE section', () => {
    expect(canonicalSectionName('CHAPTER I: INTRODUCTION')).toBe('introduction')
    expect(canonicalSectionName('Chapter 2 - Review of Related Literature')).toBe('related literature')
    expect(canonicalSectionName('CHAPTER III. METHODOLOGY')).toBe('methodology')
    expect(canonicalSectionName('CHAPTER IV: RESULTS AND DISCUSSION')).toBe('results and discussion')
    expect(canonicalSectionName('CHAPTER V: CONCLUSION AND RECOMMENDATIONS')).toBe('conclusion')
    expect(canonicalSectionName('CHAPTER I')).toBe('chapter i')
  })

  it('puts the Abstract label in the first paragraph instead of nesting paragraphs', () => {
    expect(mergeRunIn('<strong><em>Abstract</em></strong>—', '<p>Text one.</p><p>Text two.</p>')).toBe(
      '<p><strong><em>Abstract</em></strong>— Text one.</p><p>Text two.</p>'
    )
    expect(mergeRunIn('L', '<img src="x">')).toBe('<p>L</p><img src="x">')
  })

  it('removes an existing run-in label so it is not doubled', () => {
    expect(removeRunInLabel('<p><strong><em>Abstract</em></strong>— Body.</p>')).toBe('<p>Body.</p>')
    expect(removeRunInLabel('<p>Index Terms: a, b</p>')).toBe('<p>a, b</p>')
    expect(removeRunInLabel('<p>Plain text</p>')).toBe('<p>Plain text</p>')
    // As the importer writes it: the label in a styled span, alone or with the terms.
    expect(removeRunInLabel('<p><span style="font-weight:bold">Keywords:</span> AI, editing</p>')).toBe('<p> AI, editing</p>'.replace('> ', '>'))
    expect(removeRunInLabel('<p><span style="color:#000">Keywords: AI, editing</span></p>')).toBe('<p><span style="color:#000">AI, editing</span></p>')
  })

  it('drops the blank body placeholder after a filled heading and the extra author lines after a filled author block', () => {
    const blueprint = getBlueprint('ieee')
    const result = buildScaffold(
      [
        section(null, '<p>Alice Smith</p>'),
        section('Introduction', '<h1>Introduction</h1><p>Real intro.</p>'),
      ],
      blueprint
    )
    const html = renderScaffoldHtml(result, blueprint, () => '<p data-blank></p>')
    expect(html).toContain('Alice Smith')
    expect(html).toContain('Real intro.')
    expect(html.match(/data-blank/g)?.length ?? 0).toBeLessThan(blueprint.sections.length)
    expect(html).not.toContain('Explain the problem')
  })

  it('keeps unmatched sections under Unmapped Content', () => {
    const blueprint = getBlueprint('ieee')
    const result = buildScaffold([section('Weird Extra', '<h1>Weird Extra</h1><p>Keep me.</p>')], blueprint)
    expect(renderScaffoldHtml(result, blueprint, () => '')).toContain('Unmapped Content')
    expect(result.leftovers).toHaveLength(1)
  })
})

describe('convertToIeee in the editor', () => {
  it('maps a messy document onto the IEEE structure without losing or duplicating content', () => {
    const editor = createEditor(
      '<p>Alice Smith</p><h1>Introduction</h1><p>Intro text.</p><h2>Prior Approaches</h2><p>Sub text.</p>' +
        '<h1>Methodology</h1><p>Method text.</p><h1>Weird Extra</h1><p>Extra text.</p>'
    )
    expect(convertToIeee(editor)).toBe(true)
    const text = editor.getText()
    for (const kept of ['Alice Smith', 'Intro text.', 'Prior Approaches', 'Sub text.', 'Method text.', 'Weird Extra', 'Extra text.']) {
      expect(text).toContain(kept)
      expect(text.split(kept).length - 1).toBe(1)
    }
    expect(text).not.toContain('Explain the problem')
    expect(text).not.toContain('Author Name')
    const headings = headingTexts(editor)
    expect(headings.some((h) => h.startsWith('I. Introduction'))).toBe(true)
    expect(headings.some((h) => h.includes('Methodology'))).toBe(true)
  })

  it('maps a thesis manuscript onto the IEEE sections, dropping the chapter labels', () => {
    const editor = createEditor(
      '<h1>Portal Study</h1><p>Abstract—We study portals.</p>' +
        '<h1>CHAPTER I: INTRODUCTION</h1><p>Intro text.</p>' +
        '<h1>CHAPTER II: REVIEW OF RELATED LITERATURE</h1><p>Lit text.</p>' +
        '<h1>CHAPTER III: METHODOLOGY</h1><p>Method text.</p>' +
        '<h1>CHAPTER IV: RESULTS AND DISCUSSION</h1><p>Result text.</p>' +
        '<h1>CHAPTER V: CONCLUSION AND RECOMMENDATIONS</h1><p>End text.</p><h1>REFERENCES</h1><p>[1] A.</p>'
    )
    convertToIeee(editor)
    const headings = headingTexts(editor)
    expect(headings).toContain('I. INTRODUCTION')
    expect(headings).toContain('II. REVIEW OF RELATED LITERATURE')
    expect(headings).toContain('III. METHODOLOGY')
    expect(headings.some((h) => /^IV\. RESULTS AND DISCUSSION$/.test(h))).toBe(true)
    expect(headings.some((h) => /CONCLUSION AND RECOMMENDATIONS$/.test(h))).toBe(true)
    expect(headings).not.toContain('Unmapped Content')
    expect(headings.some((h) => /chapter/i.test(h))).toBe(false)
  })

  it('keeps a first heading called Introduction as a section, not the paper title', () => {
    const editor = createEditor('<h1>Introduction</h1><p>Intro text.</p>')
    convertToIeee(editor)
    const headings = headingTexts(editor)
    expect(headings.some((h) => h.startsWith('I. Introduction'))).toBe(true)
  })

  /** A thesis shaped like the real imported manuscript (headings, labels and front matter as the importer makes them). */
  const THESIS =
    '<hr><h3>INTELLIDOCS: A SMART EDITOR</h3><p></p><p>A Capstone Project</p><p>In partial fulfillment</p><p></p>' +
    '<p>By: Amamence, Marjun A.</p><p>Asingua, Joshua</p><p></p><p></p><h4>Ms. Gian S. Mahusay</h4><p>Adviser</p><p>December 2026</p>' +
    '<h3>APPROVAL SHEET</h3><p>This study is recommended.</p><h3>GIAN S. MAHUSAY</h3><h3>JANETTE Q. TANQUIS, DIT</h3>' +
    '<h3>ABSTRACT</h3><p>We built an editor.</p><p>It learns habits.</p><p>Keywords: editing, learning</p>' +
    '<h3>ACKNOWLEDGEMENT</h3><p>Thanks to all.</p><h3>DEDICATION</h3><p>To our parents.</p>' +
    '<h1>TABLE OF CONTENTS</h1><p>CHAPTER I: INTRODUCTION 1</p><p>CONCLUSION 171</p><h1>LIST OF TABLES</h1><p>Table 1 10</p>' +
    '<h1>CHAPTER I INTRODUCTION</h1><p>Intro text.</p><h4>Objectives of the Study</h4><p>Objective text.</p><h3>DEFINITION OF TERMS</h3><p>Terms.</p>' +
    '<h1>CHAPTER II</h1><p>REVIEW OF RELATED LITERATURE AND STUDIES</p><p>Lit text.</p><h4>DocEdit</h4><p>DocEdit text.</p>' +
    '<h1>CHAPTER III RESEARCH METHODOLOGY</h1><p>Method text.</p><h1>Implementation/Deployment Phase</h1><p>Deploy text.</p>' +
    '<h1>CHAPTER IV</h1><h1>PRESENTATION, ANALYSIS AND INTERPRETATION OF DATA</h1><p>Result text.</p>' +
    '<p>CONCLUSION</p><p>Conclusion text.</p><p>RECOMMENDATIONS</p><p>Recommendation text.</p>' +
    '<h3>REFERENCES</h3><p>[1] A. Author.</p>' +
    '<h1>CURRICULUM VITAE</h1><p>Name: Marjun</p><h4>Educational Attainment</h4><p>School.</p>' +
    '<p>APPENDIX A</p><h1>TRANSMITTAL LETTER</h1><p>Dear Dean.</p><h1>APPENDIX C</h1><h3>SURVEY QUESTIONNAIRE</h3><p>Q1.</p>'

  it('makes an IEEE copy of a thesis that holds only the paper', () => {
    const editor = createEditor(THESIS)
    const html = buildIeeeHtmlFromDoc(editor.state.doc, editor.schema) ?? ''
    const out = createEditor(html)
    const text = out.getText()
    const headings = headingTexts(out)

    // The title page gives the title and the authors; the rest of it is left out.
    expect(headings[0]).toBe('INTELLIDOCS: A SMART EDITOR')
    expect(text).toContain('Amamence, Marjun A.')
    expect(text).toContain('Asingua, Joshua')
    expect(text).not.toContain('By:')
    for (const gone of ['A Capstone Project', 'Mahusay', 'APPROVAL SHEET', 'TANQUIS', 'Thanks to all', 'To our parents',
      'TABLE OF CONTENTS', 'LIST OF TABLES', 'CURRICULUM VITAE', 'Educational Attainment', 'APPENDIX', 'Dear Dean', 'Q1.',
      'Unmapped Content', 'Paper Title', 'Author Name', 'Problem Statement', 'Experimental Setup', 'Explain the problem']) {
      expect(text).not.toContain(gone)
    }
    // Abstract and keywords fill their run-in slots, and every chapter lands in its section, in order.
    // IEEE sets the abstract as one paragraph: the source's two are joined.
    expect(text).toMatch(/Abstract—\s*We built an editor\. It learns habits\./)
    expect(text).toMatch(/Index Terms—\s*editing, learning/)
    expect(headings).toEqual([
      'INTELLIDOCS: A SMART EDITOR',
      'I. INTRODUCTION',
      'Objectives of the Study',
      '1) DEFINITION OF TERMS',
      'II. REVIEW OF RELATED LITERATURE AND STUDIES',
      'DocEdit',
      'III. RESEARCH METHODOLOGY',
      'A. Implementation/Deployment Phase',
      'IV. PRESENTATION, ANALYSIS AND INTERPRETATION OF DATA',
      'V. CONCLUSION',
      'VI. RECOMMENDATIONS',
      'REFERENCES',
    ])
    for (const kept of ['Intro text.', 'Lit text.', 'DocEdit text.', 'Method text.', 'Deploy text.', 'Result text.',
      'Conclusion text.', 'RECOMMENDATIONS', 'Recommendation text.', '[1] A. Author.']) {
      expect(text.split(kept).length - 1).toBe(1)
    }
  })

  it('keeps the thesis-only parts under Unmapped Content when restructuring in place, without numbering them', () => {
    const editor = createEditor(THESIS)
    convertToIeee(editor)
    const text = editor.getText()
    const headings = headingTexts(editor)
    for (const kept of ['Thanks to all', 'To our parents', 'This study is recommended.', 'Dear Dean', 'Q1.', 'Name: Marjun']) {
      expect(text.split(kept).length - 1).toBe(1)
    }
    const marker = headings.indexOf('Unmapped Content')
    expect(marker).toBeGreaterThan(headings.indexOf('References'))
    // Headings kept under the marker keep their own text: no "VI." or "1)" added.
    expect(headings.slice(marker + 1)).toContain('CURRICULUM VITAE')
    expect(headings.slice(marker + 1).some((h) => /^(?:[IVX]+\.|[A-Z]\.|\d\))\s/.test(h))).toBe(false)
    // The Acknowledgement no longer rides along inside the abstract.
    expect(text.indexOf('Thanks to all')).toBeGreaterThan(text.indexOf('Unmapped Content'))
  })

  it('builds IEEE HTML non-destructively without mutating the source editor', () => {
    const sourceHtml = '<h1>My Thesis</h1><h1>CHAPTER I: INTRODUCTION</h1><p>Thesis intro.</p><h1>Methodology</h1><p>Steps.</p>'
    const editor = createEditor(sourceHtml)
    const beforeHtml = editor.getHTML()

    const ieeeHtml = buildIeeeHtmlFromDoc(editor.state.doc, editor.schema)
    expect(ieeeHtml).not.toBeNull()
    expect(ieeeHtml).toContain('I. INTRODUCTION')
    expect(ieeeHtml).toContain('Methodology')
    expect(ieeeHtml).toContain('Thesis intro.')
    // Original editor content must remain untouched.
    expect(editor.getHTML()).toBe(beforeHtml)

    const fromRaw = buildIeeeHtmlFromHtml(sourceHtml, editor.schema)
    expect(fromRaw).toBe(ieeeHtml)
  })
})

describe('IEEE captions in a copy', () => {
  /** The text of each block, line breaks as "\n". */
  function blocks(editor: Editor): string[] {
    const out: string[] = []
    editor.state.doc.forEach((node) => out.push(node.textBetween(0, node.content.size, '\n', '\n')))
    return out
  }

  it('renumbers captions in the paper order as "Fig. 1." and "TABLE I", and the text follows', () => {
    const editor = createEditor(
      '<p>Figure 5 shows the framework, and the results are in Figure 9 and Table 7.</p>' +
        '<p>Figure 5: <strong><u>Conceptual Framework</u></strong></p>' +
        '<p>Table 3</p><p>SCORING POINTS</p>' +
        '<p>Table 7: Survey Results</p>' +
        '<p>Figure 9. Results</p>' +
        '<p>Tables 3 and 7 list the scores; Figure 40 is in the appendix.</p>' +
        '<p>Figure 1. Framework ........ 23</p>'
    )
    const out = applyIeeeCaptionsToDoc(editor.state.doc)
    const result = createEditor('')
    result.commands.setContent(out.toJSON())
    expect(blocks(result)).toEqual([
      // A sentence that opens with a figure keeps "Figure" (IEEE style); elsewhere it is "Fig.".
      'Figure 1 shows the framework, and the results are in Fig. 2 and Table II.',
      'Fig. 1. Conceptual Framework',
      'TABLE I',
      'SCORING POINTS',
      // IEEE sets a table's title on the line under its label.
      'TABLE II\nSurvey Results',
      'Fig. 2. Results',
      // A figure the copy does not have keeps its reference; a list-of-figures line is not a caption.
      'Tables I and II list the scores; Figure 40 is in the appendix.',
      'Figure 1. Framework ........ 23',
    ])
    // The thesis's bold, underlined caption title is plain in IEEE.
    expect(result.getHTML()).not.toMatch(/<(strong|u)>/)
  })

  it('leaves a document without captions as it was', () => {
    const editor = createEditor('<p>No figures here.</p>')
    expect(applyIeeeCaptionsToDoc(editor.state.doc)).toBe(editor.state.doc)
  })

  it('is part of the IEEE copy, and not of restructuring in place', () => {
    const source = '<h1>CHAPTER I INTRODUCTION</h1><p>See Figure 4.</p><p>Figure 4: Workflow</p>'
    const editor = createEditor(source)
    const copy = buildIeeeHtmlFromDoc(editor.state.doc, editor.schema) ?? ''
    expect(copy).toContain('Fig. 1. Workflow')
    expect(copy).toContain('See Fig. 1.')
    convertToIeee(editor)
    expect(editor.getText()).toContain('Figure 4: Workflow')
  })
})
