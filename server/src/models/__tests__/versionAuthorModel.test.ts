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

import { markLiveRoom, noteContributor, saveCredit, takeContributors, versionAuthorFields } from '../versionAuthorModel'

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

  it('in a live room, credits the people who typed rather than the editor that sent the save', async () => {
    markLiveRoom('d1', true)
    try {
      expect(saveCredit('d1', 'maria')).toBe('maria') // nothing typed live yet: a title change, say
      noteContributor('d1', 'ana')
      expect(saveCredit('d1', 'maria')).toBeUndefined()
      await expect(versionAuthorFields({ id: 'd1', share_token: null })).resolves.toEqual({ edited_by: 'ana', contributors: ['ana'] })
    } finally {
      markLiveRoom('d1', false)
    }
    noteContributor('d1', 'ana')
    expect(saveCredit('d1', 'maria')).toBe('maria') // no live room: the saver typed it
  })

  it('names the person who edited last as the saver of a live room version', async () => {
    noteContributor('d1', 'ana')
    noteContributor('d1', 'ben')
    noteContributor('d1', 'ana')
    await expect(versionAuthorFields({ id: 'd1', share_token: null })).resolves.toEqual({ edited_by: 'ana', contributors: ['ben', 'ana'] })
  })

  it('treats a live share link as shared', async () => {
    await expect(versionAuthorFields({ id: 'd1', share_token: 'tok' }, 'ana')).resolves.toEqual({ edited_by: 'ana', contributors: ['ana'] })
  })
})
