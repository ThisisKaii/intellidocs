import { describe, expect, it } from 'vitest'
import type { DocumentVersion } from '@/services/api'
import { groupVersionSessions, versionBeforeSession } from './versionSessions'

const at = (id: string, iso: string, tab: string | null = null): DocumentVersion =>
  ({ version_id: id, created_at: iso, tab_id: tab, content: '', title: 't' }) as unknown as DocumentVersion

// Newest first, as the server lists them.
const list = [
  at('v6', '2026-12-20T15:10:00'),
  at('v5', '2026-12-20T14:50:00'),
  at('v4', '2026-12-20T14:31:00'),
  at('v3', '2026-12-20T13:59:00'),
  at('v2', '2026-12-19T23:50:00'),
  at('v1', '2026-12-19T23:40:00'),
]

describe('groupVersionSessions', () => {
  it('puts versions saved close together in one session, newest first', () => {
    const sessions = groupVersionSessions(list)
    // 1:59 PM is 32 minutes before 2:31 PM: the initial writing is its own session, as in
    // "Dec 20, 1:59 PM: initial" then "Dec 20, 2:31 – 3:10 PM: many changes".
    expect(sessions.map((s) => s.versions.map((v) => v.version_id))).toEqual([['v6', 'v5', 'v4'], ['v3'], ['v2', 'v1']])
    expect(sessions[0].start).toBe('2026-12-20T14:31:00')
    expect(sessions[0].end).toBe('2026-12-20T15:10:00')
    expect(sessions[0].indexes).toEqual([0, 1, 2])
  })

  it('keeps a session\u2019s key when a newer version joins it, so an open session stays open', () => {
    const before = groupVersionSessions(list.slice(1))[0].key
    expect(groupVersionSessions(list)[0].key).toBe(before)
  })

  it('starts a new session after a long pause', () => {
    const sessions = groupVersionSessions([at('b', '2026-12-20T15:00:00'), at('a', '2026-12-20T14:00:00')])
    expect(sessions).toHaveLength(2)
  })

  it('starts a new session on a new day even within the gap', () => {
    const sessions = groupVersionSessions([at('b', '2026-12-21T00:05:00'), at('a', '2026-12-20T23:55:00')])
    expect(sessions).toHaveLength(2)
  })
})

describe('versionBeforeSession', () => {
  it('is the newest version older than the session, of the same tab', () => {
    const sessions = groupVersionSessions(list)
    expect(versionBeforeSession(list, sessions[0])?.version_id).toBe('v3')
    expect(versionBeforeSession(list, sessions[2])).toBeNull()
  })

  it('skips versions of other tabs', () => {
    const tabbed = [at('t2', '2026-12-20T15:00:00', 'A'), at('x', '2026-12-20T12:00:00', 'B'), at('t1', '2026-12-20T11:00:00', 'A')]
    const sessions = groupVersionSessions(tabbed)
    expect(versionBeforeSession(tabbed, sessions[0])?.version_id).toBe('t1')
  })
})
