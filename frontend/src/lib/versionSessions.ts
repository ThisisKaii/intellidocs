import type { DocumentVersion } from '@/services/api'

/**
 * Version history grouped by time, as Google Docs groups it: the versions saved close together
 * form one editing session ("Dec 20, 2:30 – 3:10 PM · 4 versions"), which opens to show each version.
 * A pause longer than SESSION_GAP_MS, or a new day, starts a new session.
 */
export const SESSION_GAP_MS = 30 * 60 * 1000

export interface VersionSession {
  /** Stable key: the oldest version's id (new versions join a session at the top, so it stays put). */
  key: string
  /** Newest first, as the history list is. */
  versions: DocumentVersion[]
  /** Index in the full list of each version of the session (for comparing with the version before it). */
  indexes: number[]
  start: string
  end: string
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

/** Group a newest-first version list into sessions, newest session first. */
export function groupVersionSessions(versions: DocumentVersion[], gapMs = SESSION_GAP_MS): VersionSession[] {
  const sessions: VersionSession[] = []
  versions.forEach((version, index) => {
    const current = sessions[sessions.length - 1]
    const at = new Date(version.created_at)
    const oldest = current ? new Date(current.start) : null
    if (current && oldest && oldest.getTime() - at.getTime() <= gapMs && sameDay(oldest, at)) {
      current.versions.push(version)
      current.indexes.push(index)
      current.start = version.created_at
      current.key = version.version_id
    } else {
      sessions.push({ key: version.version_id, versions: [version], indexes: [index], start: version.created_at, end: version.created_at })
    }
  })
  return sessions
}

/** "Dec 20, 2:30 PM" or, for a session, "Dec 20, 2:30 – 3:10 PM". */
export function sessionLabel(session: Pick<VersionSession, 'start' | 'end'>): string {
  const start = new Date(session.start)
  const end = new Date(session.end)
  const day = start.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: start.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })
  const time = (date: Date): string => date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  return start.getTime() === end.getTime() || time(start) === time(end) ? `${day}, ${time(start)}` : `${day}, ${time(start)} – ${time(end)}`
}

/**
 * The version a session's changes are measured from: the newest version older than the session of
 * the same tab as the session's last version (or of the whole document). Null for the first session.
 */
export function versionBeforeSession(versions: DocumentVersion[], session: VersionSession): DocumentVersion | null {
  const last = session.versions[0]
  const after = session.indexes[session.indexes.length - 1] + 1
  return versions.slice(after).find((other) => (other.tab_id ?? null) === (last.tab_id ?? null)) ?? null
}
