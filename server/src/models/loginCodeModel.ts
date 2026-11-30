import { createHash, randomInt, timingSafeEqual } from 'crypto'
import { getRedisClient } from '../utils/redisClient'

/** A code lives this long. */
export const LOGIN_CODE_TTL_SECONDS = 10 * 60
/** Wrong guesses allowed before the code is thrown away. */
export const LOGIN_CODE_MAX_ATTEMPTS = 5
/** A new code may be sent this often. */
export const LOGIN_CODE_RESEND_SECONDS = 30
/** A verified sign-in stays verified this long (Supabase refresh sessions last about as long). */
const VERIFIED_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60

interface StoredCode {
  hash: string
  attempts: number
  sentAt: number
}

/** Verified sessions seen by this process, so most requests skip the Redis round trip. */
const verifiedCache = new Map<string, number>()

function hashCode(code: string): string {
  return createHash('sha256').update(code).digest('hex')
}

const codeKey = (sessionId: string): string => `login:code:${sessionId}`
const verifiedKey = (sessionId: string): string => `login:verified:${sessionId}`

/** Make a new 6-digit code stored under `key`, replacing any earlier one. Returns the code to email. */
export async function createCode(key: string, now = Date.now()): Promise<string> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  const stored: StoredCode = { hash: hashCode(code), attempts: 0, sentAt: now }
  const client = await getRedisClient()
  await client.set(key, JSON.stringify(stored), { EX: LOGIN_CODE_TTL_SECONDS })
  return code
}

/** Make a new 6-digit code for a sign-in, replacing any earlier one. Returns the code to email. */
export function createLoginCode(sessionId: string, now = Date.now()): Promise<string> {
  return createCode(codeKey(sessionId), now)
}

/** Whether an unexpired code exists for this sign-in, and the seconds until another may be sent. */
export function loginCodeState(sessionId: string, now = Date.now()): Promise<{ exists: boolean; resendIn: number }> {
  return codeState(codeKey(sessionId), now)
}

/** Whether an unexpired code exists under `key`, and the seconds until another may be sent. */
export async function codeState(key: string, now = Date.now()): Promise<{ exists: boolean; resendIn: number }> {
  const client = await getRedisClient()
  const raw = await client.get(key)
  if (!raw) return { exists: false, resendIn: 0 }
  const stored = JSON.parse(raw) as StoredCode
  const elapsed = Math.floor((now - stored.sentAt) / 1000)
  return { exists: true, resendIn: Math.max(0, LOGIN_CODE_RESEND_SECONDS - elapsed) }
}

/** Outcome of checking a code. */
export type CodeCheck = 'ok' | 'wrong' | 'expired' | 'too_many'

/** Check a code for a sign-in. A correct code is used up; too many wrong ones void it. */
export function checkLoginCode(sessionId: string, code: string): Promise<CodeCheck> {
  return checkCode(codeKey(sessionId), code)
}

/** Check a code stored under `key`. A correct code is used up; too many wrong ones void it. */
export async function checkCode(key: string, code: string): Promise<CodeCheck> {
  const client = await getRedisClient()
  const raw = await client.get(key)
  if (!raw) return 'expired'
  const stored = JSON.parse(raw) as StoredCode
  if (stored.attempts >= LOGIN_CODE_MAX_ATTEMPTS) return 'too_many'

  const given = Buffer.from(hashCode(code.trim()))
  const expected = Buffer.from(stored.hash)
  if (given.length === expected.length && timingSafeEqual(given, expected)) {
    await client.del(key)
    return 'ok'
  }
  stored.attempts += 1
  const ttl = await client.ttl(key)
  await client.set(key, JSON.stringify(stored), { EX: ttl > 0 ? ttl : LOGIN_CODE_TTL_SECONDS })
  return stored.attempts >= LOGIN_CODE_MAX_ATTEMPTS ? 'too_many' : 'wrong'
}

/** Record that a sign-in passed the email code (or came from a remembered device). */
export async function markSessionVerified(sessionId: string, now = Date.now()): Promise<void> {
  verifiedCache.set(sessionId, now + VERIFIED_SESSION_TTL_SECONDS * 1000)
  const client = await getRedisClient()
  await client.set(verifiedKey(sessionId), '1', { EX: VERIFIED_SESSION_TTL_SECONDS })
}

/** True when this sign-in has already passed the email code. */
export async function isSessionVerified(sessionId: string, now = Date.now()): Promise<boolean> {
  const cachedUntil = verifiedCache.get(sessionId)
  if (cachedUntil && cachedUntil > now) return true
  const client = await getRedisClient()
  const verified = (await client.get(verifiedKey(sessionId))) === '1'
  if (verified) verifiedCache.set(sessionId, now + 10 * 60 * 1000)
  return verified
}

/** Tests only: forget the in-process cache. */
export function resetLoginCodeCache(): void {
  verifiedCache.clear()
}

/** Where the confirmation code of a new email sign-up is kept. */
export function signupCodeKey(email: string): string {
  return `signup:code:${email.trim().toLowerCase()}`
}

/** Remember which account an email sign-up confirmation belongs to (a week is plenty). */
export async function rememberSignup(email: string, userId: string): Promise<void> {
  const client = await getRedisClient()
  await client.set(`signup:user:${email.trim().toLowerCase()}`, userId, { EX: 7 * 24 * 60 * 60 })
}

/** The account waiting for confirmation under this email, or null. */
export async function signupUserId(email: string): Promise<string | null> {
  const client = await getRedisClient()
  return client.get(`signup:user:${email.trim().toLowerCase()}`)
}
