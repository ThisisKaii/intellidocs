import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Previewer } from 'pagedjs'
import { Printer, X } from 'lucide-react'
import katex from 'katex'
import { groupBySpan } from './ieeeSpan'
import { abstractEndIndex, frontMatterEndIndex, groupAuthorLines } from './ieeeFrontMatter'
import { isReferencesHeading, referenceColumnInches, referenceNumber, splitReferenceLabel } from './ieeeReferenceLayout'

interface IeeePrintPreviewProps {
  /** The document's HTML as stored by the editor. */
  html: string
  /** Called when the user closes the preview. */
  onClose: () => void
}

/** Print rules: only the preview survives, and each Paged.js sheet is one printed page. */
const PRINT_CSS = `
@media print {
  body > *:not(#ieee-print-preview) { display: none !important; }
  #ieee-print-preview { position: static !important; display: block !important; background: none !important; overflow: visible !important; padding: 0 !important; }
  #ieee-print-preview .ieee-preview-panel, #ieee-print-preview .ieee-preview-scroll {
    position: static !important; display: block !important; width: auto !important; height: auto !important;
    max-height: none !important; overflow: visible !important; box-shadow: none !important; border-radius: 0 !important; background: none !important; border: none !important;
  }
  #ieee-print-preview .ieee-preview-bar { display: none !important; }
  #ieee-print-preview .pagedjs_pages { margin: 0 !important; padding: 0 !important; }
  #ieee-print-preview .pagedjs_page { margin: 0 !important; box-shadow: none !important; }
}`

/** On-screen sheet look for Paged.js pages. */
const SCREEN_CSS = `
#ieee-print-preview .pagedjs_pages { display: flex; flex-direction: column; align-items: center; gap: 16px; padding: 24px 0; }
#ieee-print-preview .pagedjs_page { background: #fff; box-shadow: 0 2px 12px rgba(0,0,0,.35); flex: none; }`

/** The exact IEEE layout: Letter, 0.75/1/0.625in margins, 10pt Times, two justified columns. */
const IEEE_PAGE_CSS = `
@page { size: 8.5in 11in; margin: 0.75in 0.625in 1in 0.625in; }
html, body { margin: 0; }
.ieee-doc { font-family: "Times New Roman", Times, serif; font-size: 10pt; line-height: 1.15; color: #000; text-align: justify; }
.ieee-doc .ieee-front { column-span: all; text-align: center; }
.ieee-doc .ieee-front p { margin: 0 0 6pt; }
.ieee-doc .ieee-front h1 { font-size: 24pt; font-weight: 400; font-variant: normal; text-transform: none; margin: 0 0 12pt; }
/* Authors sit side by side, three to a row, as in the IEEE template; a short last row is centred. */
.ieee-doc .ieee-authors { display: flex; flex-wrap: wrap; justify-content: center; row-gap: 10pt; margin: 0 0 14pt; }
.ieee-doc .ieee-author { flex: 0 0 33.333%; box-sizing: border-box; padding: 0 4pt; }
.ieee-doc .ieee-author p { margin: 0; }
.ieee-doc .ieee-front + .ieee-body { margin-top: 6pt; }
.ieee-doc .ieee-body { columns: 2; column-gap: 0.25in; column-fill: auto; }
/* Abstract and Index Terms open the first column: 9pt bold, justified. */
.ieee-doc .ieee-body p.ieee-abstract { font-size: 9pt; font-weight: 700; text-indent: 0.2in; margin: 0 0 6pt; }
/* A heading never ends a column: it stays with the text it introduces. */
.ieee-doc .ieee-body h1, .ieee-doc .ieee-body h2, .ieee-doc .ieee-body h3 { break-after: avoid; }
/* A heading at the top of a column keeps no space above it, so both columns start level. */
.ieee-doc .ieee-body > :first-child { margin-top: 0; }
/* Level 1 is set in small caps, as the Word export writes it. */
.ieee-doc .ieee-body h1 { font-size: 10pt; font-weight: 400; font-variant: small-caps; text-transform: none; text-align: center; margin: 12pt 0 4pt; }
.ieee-doc .ieee-body h2 { font-size: 10pt; font-weight: 400; font-style: italic; text-align: left; margin: 8pt 0 3pt; }
.ieee-doc .ieee-body h3 { font-size: 10pt; font-weight: 400; font-style: italic; text-align: left; margin: 6pt 0 2pt; }
/* The Word export puts 3pt after a paragraph; the preview matches it so the two agree. */
.ieee-doc .ieee-body p { margin: 0 0 3pt; text-indent: 0.2in; }
.ieee-doc .ieee-body [data-caption-kind] { font-size: 8pt; text-align: center; text-indent: 0; }
/* References: "[n]" flush left in a column of its own, the entry hanging beside it (IEEE Reference Guide,
   II. Style), at the Word export's 9pt. */
.ieee-doc .ieee-body p.ieee-ref { font-size: 9pt; text-indent: 0; padding-left: var(--ieee-ref-column, 0.25in); margin: 0 0 2pt; }
.ieee-doc .ieee-ref-num { display: inline-block; width: var(--ieee-ref-column, 0.25in); margin-left: calc(-1 * var(--ieee-ref-column, 0.25in)); }
/* A table, figure or equation the author runs across both columns, with its caption. */
.ieee-doc .ieee-span { column-span: all; margin: 6pt 0; }
.ieee-doc .ieee-span p[data-caption-kind] { margin: 0 0 3pt; }
/* Paged.js marks every block it splits and then justifies the last line of each; a centred or left-set
   block must keep its own alignment. */
.ieee-doc h1[data-align-last-split-element], .ieee-doc h2[data-align-last-split-element], .ieee-doc h3[data-align-last-split-element],
.ieee-doc [data-caption-kind][data-align-last-split-element], .ieee-doc .ieee-front [data-align-last-split-element] { text-align-last: auto !important; }
/* It marks a split container too, and text-align-last is inherited: every heading and short line in a
   split body would be stretched across the column. The containers hold no text of their own. */
.ieee-doc[data-align-last-split-element], .ieee-doc .ieee-body[data-align-last-split-element], .ieee-doc .ieee-front[data-align-last-split-element] { text-align-last: auto !important; }
.ieee-doc [data-type='block-math'] { position: relative; margin: 6pt 0; text-indent: 0; }
.ieee-doc [data-type='block-math'] .katex-display { margin: 0; }
.ieee-doc [data-type='block-math'][data-number]::after { content: '(' attr(data-number) ')'; position: absolute; right: 0; top: 50%; transform: translateY(-50%); }
.ieee-doc img { max-width: 100%; height: auto; }
.ieee-doc table { width: 100%; border-collapse: collapse; font-size: 8pt; }
.ieee-doc td, .ieee-doc th { border: 1px solid #000; padding: 2pt; }`

/**
 * Draws every equation in the copy. The editor's saved HTML holds an equation as its LaTeX in an
 * attribute (the editor draws it with KaTeX when it shows the document), so the preview draws it too.
 */
function renderEquations(container: HTMLElement): void {
  container.querySelectorAll<HTMLElement>('[data-type="inline-math"], [data-type="block-math"]').forEach((el) => {
    const latex = el.getAttribute('data-latex') ?? ''
    try {
      katex.render(latex, el, { displayMode: el.getAttribute('data-type') === 'block-math' })
    } catch {
      el.textContent = latex
    }
  })
}

/**
 * The full-width front matter: the title, then the authors side by side, one
 * cell per author (each author's lines end at their e-mail or ORCID line).
 */
function frontHtml(front: Element[]): string {
  const titleCount = front.length > 0 && /^H[1-6]$/.test(front[0].tagName) ? 1 : 0
  const title = front.slice(0, titleCount).map((el) => el.outerHTML).join('')
  const lines = front.slice(titleCount)
  const groups = groupAuthorLines(lines.map((el) => el.textContent ?? ''))
  if (groups.length < 2) return title + lines.map((el) => el.outerHTML).join('')
  const cells = groups
    .map((group) => `<div class="ieee-author">${group.map((i) => lines[i].outerHTML).join('')}</div>`)
    .join('')
  return `${title}<div class="ieee-authors">${cells}</div>`
}

/**
 * Marks the entries under the References heading and puts each "[n]" in a span of its own, so the
 * numbers form a column and the entries hang beside them.
 */
function markReferences(blocks: Element[]): void {
  let inReferences = false
  blocks.forEach((el) => {
    const level = /^H([1-6])$/.exec(el.tagName)
    if (level) {
      if (level[1] === '1') inReferences = isReferencesHeading(el.textContent ?? '')
      return
    }
    if (!inReferences || el.tagName !== 'P') return
    const split = splitReferenceLabel(el)
    if (!split) return
    const number = el.ownerDocument.createElement('span')
    number.className = 'ieee-ref-num'
    number.textContent = split.label
    el.replaceChildren(number, ...Array.from(split.body.childNodes))
    el.classList.add('ieee-ref')
  })
}

/**
 * Splits document HTML into the full-width front matter (title and authors) and
 * the two-column body, which opens with the Abstract and Index Terms, wrapped in
 * the IEEE layout.
 */
export function buildIeeeLayoutHtml(html: string): string {
  const container = document.createElement('div')
  container.innerHTML = html
  renderEquations(container)
  const blocks = Array.from(container.children)
  const summary = blocks.map((el) => ({
    isHeading: /^H[1-6]$/.test(el.tagName),
    isTitle: el.getAttribute('data-doc-role') === 'title',
    text: el.textContent ?? '',
  }))
  const frontEnd = frontMatterEndIndex(summary)
  // The Abstract and Index Terms open the first column in their own style.
  const abstractEnd = abstractEndIndex(summary, frontEnd)
  blocks.slice(frontEnd, abstractEnd).forEach((el) => {
    if (el.tagName === 'P') el.classList.add('ieee-abstract')
  })
  markReferences(blocks.slice(frontEnd))
  const front = frontHtml(blocks.slice(0, frontEnd))
  // Blocks marked full width (with their captions) run across both columns; the rest flow in two.
  const body = groupBySpan(blocks.slice(frontEnd))
    .map((group) => {
      const markup = group.elements.map((el) => el.outerHTML).join('')
      return group.full ? `<div class="ieee-span">${markup}</div>` : markup
    })
    .join('')
  const column = referenceColumnInches(Math.max(0, ...blocks.map((el) => referenceNumber(el.textContent ?? '') ?? 0)))
  return `<div class="ieee-doc" style="--ieee-ref-column: ${column}in"><div class="ieee-front">${front}</div><div class="ieee-body">${body}</div></div>`
}

/**
 * Read-only exact IEEE layout rendered by Paged.js, with a print / save-as-PDF
 * button. It never touches the editor document; it only displays a copy.
 */
export function IeeePrintPreview({ html, onClose }: IeeePrintPreviewProps): JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<string>('Rendering…')

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let cancelled = false
    // A private render target per run, so a superseded (or StrictMode-doubled)
    // render can never add pages to the one on screen.
    const target = document.createElement('div')
    host.appendChild(target)
    const previewer = new Previewer()
    previewer
      .preview(buildIeeeLayoutHtml(html), [{ 'ieee-page.css': IEEE_PAGE_CSS }], target)
      .then((flow) => {
        // The columns of the last page are balanced, as the IEEE template asks.
        const fragments = target.querySelectorAll<HTMLElement>('.ieee-body')
        const last = fragments[fragments.length - 1]
        if (last) last.style.columnFill = 'balance'
        if (!cancelled) setStatus(`${flow.total} page${flow.total === 1 ? '' : 's'}`)
      })
      .catch(() => {
        if (!cancelled) setStatus('Preview failed')
      })
    return () => {
      cancelled = true
      target.remove()
    }
  }, [html])

  // Escape closes the preview, as a dialog does.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div
      id="ieee-print-preview"
      role="dialog"
      aria-modal="true"
      aria-label="IEEE print preview"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      style={{
        position: 'fixed', inset: 0, zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(0, 0, 0, 0.45)', padding: '16px',
      }}
    >
      <style>{SCREEN_CSS + PRINT_CSS}</style>
      <div
        className="ieee-preview-panel"
        style={{
          display: 'flex', flexDirection: 'column', width: 'min(96vw, 1100px)', height: '92vh',
          borderRadius: '16px', overflow: 'hidden', background: 'var(--canvas-bg, #e5e7eb)',
          boxShadow: '0 24px 64px rgba(0,0,0,0.35)', border: '1px solid var(--border, #ddd)',
        }}
      >
        <div
          className="ieee-preview-bar"
          style={{
            position: 'sticky', top: 0, zIndex: 2, display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0,
            padding: '8px 16px', background: 'var(--card, #fff)', borderBottom: '1px solid var(--border, #ddd)',
          }}
        >
          <strong>IEEE print preview</strong>
          <span data-testid="ieee-preview-status">{status}</span>
          <span style={{ flex: 1 }} />
          <button type="button" onClick={() => window.print()} title="Print or save as PDF" style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <Printer size={14} /> Print / PDF
          </button>
          <button type="button" onClick={onClose} title="Close preview" aria-label="Close preview" style={{ display: 'flex', alignItems: 'center' }}>
            <X size={14} />
          </button>
        </div>
        <div ref={hostRef} className="ieee-preview-scroll" style={{ flex: 1, minHeight: 0, overflow: 'auto' }} />
      </div>
    </div>,
    document.body
  )
}
