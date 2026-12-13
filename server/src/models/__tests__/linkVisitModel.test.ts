import { listLinkVisitedDocuments, recordLinkVisit } from '../linkVisitModel'

/** What the stubbed database returns, and what the model asked it. */
const state: {
  visits: unknown[] | null
  error: { code?: string; message: string } | null
  upserts: Array<Record<string, unknown>>
} = { visits: [], error: null, upserts: [] }

function makeQuery(): Record<string, unknown> {
  const query: Record<string, unknown> = {}
  for (const name of ['select', 'eq', 'in', 'order']) query[name] = jest.fn(() => query)
  query.upsert = jest.fn((payload: Record<string, unknown>) => {
    state.upserts.push(payload)
    return { error: state.error }
  })
  query.then = (resolve: (value: unknown) => void): void => resolve({ data: state.visits, error: state.error })
  return query
}

jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn(() => ({ from: jest.fn(() => makeQuery()) })) }))
jest.mock('../../utils/redisClient', () => ({ getRedisClient: jest.fn(async () => null) }))

const doc = (id: string, owner: string, token: string | null, extra: Record<string, unknown> = {}): Record<string, unknown> =>
  ({ id, user_id: owner, title: id, is_deleted: false, share_token: token, share_permission: 'edit', share_expires_at: null, ...extra })

describe('recordLinkVisit', () => {
  beforeEach(() => {
    state.error = null
    state.upserts = []
  })

  it('remembers someone else\'s document opened through its current link', async () => {
    await recordLinkVisit('reader', { id: 'd1', user_id: 'owner', share_token: 'tok' }, 'tok')
    expect(state.upserts).toEqual([expect.objectContaining({ document_id: 'd1', user_id: 'reader', share_token: 'tok' })])
  })

  it('skips the owner and a token that is not the document\'s link', async () => {
    await recordLinkVisit('owner', { id: 'd1', user_id: 'owner', share_token: 'tok' }, 'tok')
    await recordLinkVisit('reader', { id: 'd1', user_id: 'owner', share_token: 'new' }, 'old')
    await recordLinkVisit('reader', { id: 'd1', user_id: 'owner', share_token: null }, 'tok')
    expect(state.upserts).toHaveLength(0)
  })

  it('does nothing before migration 058', async () => {
    state.error = { code: 'PGRST205', message: 'Could not find the table' }
    await expect(recordLinkVisit('reader', { id: 'd1', user_id: 'owner', share_token: 'tok' }, 'tok')).resolves.toBeUndefined()
  })
})

describe('listLinkVisitedDocuments', () => {
  beforeEach(() => {
    state.visits = []
    state.error = null
  })

  it('lists documents whose link still works, with the link to open them by', async () => {
    state.visits = [{ share_token: 'tok', visited_at: '2026-12-13T08:00:00Z', documents: doc('d1', 'owner', 'tok') }]
    const [listed] = await listLinkVisitedDocuments('reader')
    expect(listed).toMatchObject({ id: 'd1', link_token: 'tok', shared_by: 'owner', share_permission: 'edit', content: '' })
  })

  it('drops a document whose link was turned off, replaced or has expired, and the user\'s own documents', async () => {
    const now = Date.parse('2026-12-13T12:00:00Z')
    state.visits = [
      { share_token: 'tok', visited_at: 'x', documents: doc('off', 'owner', null) },
      { share_token: 'old', visited_at: 'x', documents: doc('replaced', 'owner', 'new') },
      { share_token: 'tok', visited_at: 'x', documents: doc('expired', 'owner', 'tok', { share_expires_at: '2026-12-12T00:00:00Z' }) },
      { share_token: 'tok', visited_at: 'x', documents: doc('mine', 'reader', 'tok') },
      { share_token: 'tok', visited_at: 'x', documents: null },
    ]
    expect(await listLinkVisitedDocuments('reader', now)).toEqual([])
  })

  it('is empty before migration 058', async () => {
    state.error = { code: '42P01', message: 'relation "document_link_visits" does not exist' }
    expect(await listLinkVisitedDocuments('reader')).toEqual([])
  })
})
