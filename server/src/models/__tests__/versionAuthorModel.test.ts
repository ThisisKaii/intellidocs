const shareCount = { value: 0 }

jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({
    from: jest.fn(() => {
      const query: Record<string, unknown> = {}
      query.select = jest.fn(() => query)
      query.eq = jest.fn(async () => ({ count: shareCount.value, error: null }))
      return query
    }),
    auth: { admin: { getUserById: jest.fn() } },
  })),
}))

import { noteContributor, takeContributors, versionAuthorFields } from '../versionAuthorModel'

describe('versionAuthorModel', () => {
  beforeEach(() => {
    shareCount.value = 0
    takeContributors('d1')
  })

  it('collects everyone who edited since the last version, once each', () => {
    noteContributor('d1', 'ana')
    noteContributor('d1', 'ben')
    noteContributor('d1', 'ana')
    expect(takeContributors('d1', 'ana').sort()).toEqual(['ana', 'ben'])
    expect(takeContributors('d1')).toEqual([])
  })

  it('records authors on a shared document', async () => {
    shareCount.value = 1
    noteContributor('d1', 'ben')
    await expect(versionAuthorFields({ id: 'd1', share_token: null }, 'ana')).resolves.toEqual({ edited_by: 'ana', contributors: ['ben', 'ana'] })
  })

  it('records the author on a private document too, and forgets the noted editors', async () => {
    noteContributor('d1', 'ana')
    await expect(versionAuthorFields({ id: 'd1', share_token: null }, 'ana')).resolves.toEqual({ edited_by: 'ana', contributors: ['ana'] })
    expect(takeContributors('d1')).toEqual([])
  })

  it('records nothing when no one is known (a system snapshot)', async () => {
    await expect(versionAuthorFields({ id: 'd1', share_token: null })).resolves.toEqual({})
  })

  it('treats a live share link as shared', async () => {
    await expect(versionAuthorFields({ id: 'd1', share_token: 'tok' }, 'ana')).resolves.toEqual({ edited_by: 'ana', contributors: ['ana'] })
  })
})
