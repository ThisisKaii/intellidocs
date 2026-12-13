import { checkpointDocumentVersion, getDocumentVersion, getDocumentVersions, restoreDocumentVersion, snapshotDocumentVersion } from '../documentModel'
import type { Document } from '../../types/index'

/**
 * Who may read and restore a document's history: its owner and its editors, whether they were
 * invited or joined through an edit link. A collaborator who joined by link used to get 403.
 */

type Row = Record<string, unknown>
const db: Record<string, Row[]> = { documents: [], document_shares: [], document_versions: [] }
const writes: { updates: Array<{ table: string; payload: Row; filters: Row }>; inserts: Array<{ table: string; payload: Row }> } = {
  updates: [],
  inserts: [],
}

/** A chainable query that honours eq/in filters, enough for the access checks and version reads. */
function makeQuery(table: string): Record<string, unknown> {
  const filters: Row = {}
  const lists: Record<string, unknown[]> = {}
  let update: Row | null = null
  const rows = (): Row[] =>
    (db[table] ?? []).filter(
      (row) =>
        Object.entries(filters).every(([key, value]) => row[key] === value) &&
        Object.entries(lists).every(([key, values]) => values.includes(row[key])),
    )
  const query: Record<string, unknown> = {}
  for (const name of ['select', 'order', 'limit', 'or', 'gte', 'delete', 'upsert']) query[name] = jest.fn(() => query)
  query.eq = jest.fn((key: string, value: unknown) => {
    filters[key] = value
    return query
  })
  query.in = jest.fn((key: string, values: unknown[]) => {
    lists[key] = values
    return query
  })
  query.update = jest.fn((payload: Row) => {
    update = payload
    return query
  })
  query.insert = jest.fn((payload: Row) => {
    writes.inserts.push({ table, payload })
    return { then: (resolve: (value: { error: null }) => unknown) => resolve({ error: null }) }
  })
  const one = async () => {
    const match = rows()[0]
    if (!match) return { data: null, error: { code: 'PGRST116', message: 'no rows' } }
    if (update) {
      writes.updates.push({ table, payload: update, filters: { ...filters } })
      Object.assign(match, update)
    }
    return { data: match, error: null }
  }
  query.single = jest.fn(one)
  query.maybeSingle = jest.fn(async () => ({ data: rows()[0] ?? null, error: null }))
  query.then = (resolve: (value: { data: Row[]; error: null; count: number }) => unknown) => resolve({ data: rows(), error: null, count: rows().length })
  return query
}

jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn(() => ({ from: jest.fn((table: string) => makeQuery(table)) })) }))
/** The throttle store: version times and the hash of each document's last saved text. */
const redisStore = new Map<string, string>()
jest.mock('../../utils/redisClient', () => ({
  getRedisClient: jest.fn(async () => ({
    get: async (key: string) => redisStore.get(key) ?? null,
    set: async (key: string, value: string) => { redisStore.set(key, value); return 'OK' },
    del: async () => 1,
  })),
}))
jest.mock('../userModel', () => ({ assertWithinStorageQuota: jest.fn(async () => undefined) }))
jest.mock('../../utils/features', () => ({ professorFeaturesEnabled: () => false }))

const OWNER = 'owner-1'
const LINK_EDITOR = 'link-editor'
const INVITED = 'invited-editor'
const STRANGER = 'stranger'
const TOKEN = 'edit-link-token'

beforeEach(() => {
  db.documents = [
    { id: 'd1', user_id: OWNER, title: 'Thesis', content: '<p>now</p>', share_token: TOKEN, share_permission: 'edit', share_expires_at: null },
  ]
  db.document_shares = [{ document_id: 'd1', shared_with: INVITED, permission: 'edit' }]
  db.document_versions = [
    { version_id: 'v1', document_id: 'd1', content: '<p>then</p>', title: 'Thesis', editor_prefs: null, edited_by: OWNER, contributors: [OWNER] },
  ]
  writes.updates = []
  writes.inserts = []
  redisStore.clear()
})

describe('version history access', () => {
  it('lists the history for a collaborator who joined through an edit link', async () => {
    const versions = await getDocumentVersions('d1', LINK_EDITOR, undefined, undefined, undefined, TOKEN)
    expect(versions.map((version) => version.version_id)).toEqual(['v1'])
  })

  it('lists the history for an invited editor, without a link', async () => {
    const versions = await getDocumentVersions('d1', INVITED)
    expect(versions).toHaveLength(1)
  })

  it('refuses someone with neither an invitation nor the link', async () => {
    await expect(getDocumentVersions('d1', STRANGER)).rejects.toMatchObject({ status: 403 })
  })

  it('refuses a collaborator whose link only lets them view', async () => {
    db.documents[0].share_permission = 'view'
    await expect(getDocumentVersions('d1', LINK_EDITOR, undefined, undefined, undefined, TOKEN)).rejects.toMatchObject({ status: 404 })
  })

  it('opens one version for a link editor', async () => {
    const version = await getDocumentVersion('d1', LINK_EDITOR, 'v1', undefined, TOKEN)
    expect(version.content).toBe('<p>then</p>')
  })

  it('lets a link editor restore a version onto the owner’s document', async () => {
    await restoreDocumentVersion('d1', 'v1', LINK_EDITOR, TOKEN)
    const restore = writes.updates.find((write) => write.table === 'documents')
    expect(restore?.payload).toMatchObject({ content: '<p>then</p>' })
    expect(restore?.filters).toMatchObject({ id: 'd1', user_id: OWNER })
  })

  it('records the restore as a version saved by whoever restored, after keeping the text it replaced', async () => {
    await restoreDocumentVersion('d1', 'v1', INVITED)
    const versions = writes.inserts.filter((write) => write.table === 'document_versions').map((write) => write.payload)
    expect(versions).toHaveLength(2)
    expect(versions[0]).toMatchObject({ content: '<p>now</p>', reason: 'autosave' })
    expect(versions[1]).toMatchObject({ content: '<p>then</p>', edited_by: INVITED })
    expect(String(versions[1].reason)).toMatch(/^restored:/)
  })

  it('adds no version for a save that changes nothing since the last one', async () => {
    const doc = db.documents[0] as unknown as Document
    await snapshotDocumentVersion(doc, 'autosave', true, OWNER)
    redisStore.delete('version:d1:last') // past the throttle window
    await snapshotDocumentVersion(doc, 'autosave', false, OWNER)
    expect(writes.inserts.filter((write) => write.table === 'document_versions')).toHaveLength(1)
  })

  it('lets a link editor save a named version, recorded as theirs', async () => {
    await checkpointDocumentVersion('d1', LINK_EDITOR, 'Named: before my edits', TOKEN)
    const version = writes.inserts.find((write) => write.table === 'document_versions')
    expect(version?.payload).toMatchObject({ reason: 'Named: before my edits', edited_by: LINK_EDITOR })
  })
})
