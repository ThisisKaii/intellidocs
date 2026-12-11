import type { CSSProperties } from 'react'
import type { BlockDiff, Block, ChangedBlock, Hunk, Segment } from '@/lib/blockDiff'
import { isAuthorColor } from '@/lib/authorColors'

/** A long run of changes (a pasted chapter) shows this many paragraphs, then a count of the rest. */
const MAX_BLOCKS = 12
const DEFAULT_BAR = '#1a73e8'

interface ChangeListProps {
  diff: BlockDiff
  /** The colour of the person who made the changes (from authorColors); blue otherwise. */
  color?: string
  /** The page each change is on in the document now, when it could be found (one per hunk). */
  pages?: Array<number | null>
  /** 'panel': compact, in the History side panel. 'page': each changed page on its own sheet. */
  variant: 'panel' | 'page'
}

function SegmentText({ segment }: { segment: Segment }): JSX.Element {
  if (segment.type === 'add') return <ins className="diff-add diff-by-author">{segment.text}</ins>
  if (segment.type === 'del') return <del className="diff-del diff-by-author">{segment.text}</del>
  return <>{segment.text}</>
}

function blockStyle(kind: ChangedBlock['kind'] | Block['kind'], level: number, variant: 'panel' | 'page'): CSSProperties {
  if (kind !== 'heading') return { margin: 0 }
  const size = variant === 'page' ? Math.max(1, 1.5 - level * 0.12) : 0.8125
  return { margin: 0, fontWeight: 700, fontSize: `${size}rem` }
}

/** An unchanged paragraph beside a change, cut to two lines. */
function Context({ block, variant }: { block: Block; variant: 'panel' | 'page' }): JSX.Element {
  return (
    <p className="change-context" style={{ ...blockStyle(block.kind, block.level, variant), WebkitLineClamp: 2 }}>
      {block.text}
    </p>
  )
}

function HunkBody({ hunk, variant }: { hunk: Hunk; variant: 'panel' | 'page' }): JSX.Element {
  const shown = hunk.blocks.slice(0, MAX_BLOCKS)
  const hidden = hunk.blocks.length - shown.length
  return (
    <div className="change-hunk">
      {hunk.before && <Context block={hunk.before} variant={variant} />}
      {/* The change bar: a line in the margin beside the changed paragraphs, as Word draws one. */}
      <div className="change-bar" data-testid="change-bar">
        {shown.map((block, index) => (
          <p key={index} className={`change-block change-${block.change}`} style={blockStyle(block.kind, block.level, variant)}>
            {block.segments.map((segment, s) => (
              <SegmentText key={s} segment={segment} />
            ))}
          </p>
        ))}
        {hidden > 0 && <p className="change-more">…and {hidden} more changed paragraph{hidden === 1 ? '' : 's'}</p>}
      </div>
      {hunk.after && <Context block={hunk.after} variant={variant} />}
    </div>
  )
}

function where(hunk: Hunk, page: number | null | undefined): string {
  const parts = [page ? `Page ${page}` : null, hunk.heading].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'Change'
}

/**
 * Only what changed, never the whole document: each change with one unchanged paragraph on either
 * side, a change bar in the margin, and where it is (page and nearest heading).
 */
export function ChangeList({ diff, color, pages, variant }: ChangeListProps): JSX.Element {
  const bar = color && isAuthorColor(color) ? color : DEFAULT_BAR
  const style = { '--author': bar } as CSSProperties
  const summary = [
    diff.edited ? `${diff.edited} edited` : null,
    diff.added ? `${diff.added} added` : null,
    diff.removed ? `${diff.removed} removed` : null,
  ].filter(Boolean).join(', ')
  const changedPages = Array.from(new Set((pages ?? []).filter((page): page is number => Boolean(page)))).sort((x, y) => x - y)

  if (variant === 'panel') {
    return (
      <div className="change-list change-list-panel" style={style} data-testid="change-list">
        <p className="change-summary">
          {diff.hunks.length} change{diff.hunks.length === 1 ? '' : 's'} · {summary} paragraph{diff.edited + diff.added + diff.removed === 1 ? '' : 's'}
          {changedPages.length > 0 && <> · page{changedPages.length === 1 ? '' : 's'} {changedPages.join(', ')}</>}
        </p>
        {diff.hunks.map((hunk, index) => (
          <section key={index}>
            <p className="change-where">{where(hunk, pages?.[index])}</p>
            <HunkBody hunk={hunk} variant="panel" />
          </section>
        ))}
      </div>
    )
  }

  // One sheet per changed page: the changes on the same page share it; a change whose page is not
  // known (its text is no longer in the document) gets its own sheet, labelled by its heading.
  const sheets: Array<{ page: number | null; hunks: Hunk[] }> = []
  diff.hunks.forEach((hunk, index) => {
    const page = pages?.[index] ?? null
    const last = sheets[sheets.length - 1]
    if (page !== null && last?.page === page) last.hunks.push(hunk)
    else sheets.push({ page, hunks: [hunk] })
  })
  return (
    <div className="change-list change-list-page" style={style} data-testid="change-list">
      <p className="change-summary">
        {diff.hunks.length} change{diff.hunks.length === 1 ? '' : 's'} ({summary} paragraph{diff.edited + diff.added + diff.removed === 1 ? '' : 's'})
        {changedPages.length > 0 ? <> on page{changedPages.length === 1 ? '' : 's'} {changedPages.join(', ')}</> : null}. Unchanged pages are left out.
      </p>
      {sheets.map((sheet, index) => (
        <article key={index} className="change-sheet" data-testid="change-sheet">
          <p className="change-sheet-label">{sheet.page ? `Page ${sheet.page}` : where(sheet.hunks[0], null)}</p>
          {sheet.hunks.map((hunk, h) => (
            <div key={h}>
              {sheet.page && hunk.heading && <p className="change-where">{hunk.heading}</p>}
              <HunkBody hunk={hunk} variant="page" />
            </div>
          ))}
        </article>
      ))}
    </div>
  )
}
