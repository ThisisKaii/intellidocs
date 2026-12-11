import { describe, expect, it } from 'vitest'
import { Schema, type Node as PMNode } from '@tiptap/pm/model'
import { compareVersions } from './snapshotChanges'

const schema = new Schema({
  nodes: { doc: { content: 'block+' }, paragraph: { group: 'block', content: 'text*' }, text: {} },
  marks: { strong: {} },
})
const p = (text: string, bold = false): PMNode =>
  schema.node('paragraph', null, text ? [schema.text(text, bold ? [schema.marks.strong.create()] : [])] : [])
const doc = (...paragraphs: PMNode[]): PMNode => schema.node('doc', null, paragraphs)

describe('compareVersions', () => {
  it('finds nothing when the versions are the same', () => {
    const changes = compareVersions(doc(p('One.'), p('Two.')), doc(p('One.'), p('Two.')))
    expect(changes.marks).toEqual([])
  })

  it('marks the words added and removed inside an edited paragraph, at their place in the newer version', () => {
    const newer = doc(p('Intro.'), p('The quick brown fox jumps.'))
    const changes = compareVersions(doc(p('Intro.'), p('The slow brown fox jumps.')), newer)
    expect(changes.edited).toBe(1)
    const added = changes.marks.find((mark) => mark.kind === 'word-add')
    const removed = changes.marks.find((mark) => mark.kind === 'word-del')
    expect(added && added.kind === 'word-add' && newer.textBetween(added.from, added.to)).toBe('quick')
    expect(removed && removed.kind === 'word-del' && removed.text).toBe('slow')
  })

  it('marks a new paragraph as added and a dropped one as removed', () => {
    const changes = compareVersions(doc(p('Keep.'), p('Gone for good, nothing alike.')), doc(p('Keep.'), p('A brand new paragraph here.')))
    expect(changes.added).toBe(1)
    expect(changes.removed).toBe(1)
    expect(changes.marks.some((mark) => mark.kind === 'block-del' && mark.text === 'Gone for good, nothing alike.')).toBe(true)
  })

  it('marks a paragraph whose wording stayed but formatting changed', () => {
    const changes = compareVersions(doc(p('Same words.')), doc(p('Same words.', true)))
    expect(changes.formatted).toBe(1)
    expect(changes.marks[0].kind).toBe('block-format')
  })
})
