import 'dotenv/config'
import { createHash, randomBytes } from 'crypto'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_KEY!)

/** A device is remembered for this long after its last code. */
export const TRUSTED_DEVICE_DAYS = 30

/** A remembered device as shown in Settings (never the token itself). */
export interface TrustedDevice {
  id: string
  label: string
  created_at: string
  last_used_at: string
  expires_at: string
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** Remember a device for a user and return the token the browser keeps. */
export async function rememberDevice(userId: string, label: string, now = new Date()): Promise<string | null> {
  const token = randomBytes(32).toString('base64url')
  const expires = new Date(now.getTime() + TRUSTED_DEVICE_DAYS * 24 * 60 * 60 * 1000)
  const { error } = await supabase.from('trusted_devices').insert({
    user_id: userId,
    token_hash: hashToken(token),
    label: label.slice(0, 120),
    last_used_at: now.toISOString(),
    expires_at: expires.toISOString(),
  })
  // The table may not exist yet (migration not run): the code is then asked on every sign-in.
  if (error) {
    console.warn('[trustedDevices] could not remember device:', error.message)
    return null
  }
  return token
}

/** True when the token belongs to one of the user's remembered, unexpired devices. */
export async function isTrustedDevice(userId: string, token: string, now = new Date()): Promise<boolean> {
  if (!token) return false
  const { data, error } = await supabase
    .from('trusted_devices')
    .select('id,expires_at')
    .eq('user_id', userId)
    .eq('token_hash', hashToken(token))
    .maybeSingle()
  if (error || !data) return false
  if (new Date(data.expires_at as string).getTime() <= now.getTime()) return false
  await supabase.from('trusted_devices').update({ last_used_at: now.toISOString() }).eq('id', data.id)
  return true
}

/** The user's remembered devices, newest first. */
export async function listTrustedDevices(userId: string): Promise<TrustedDevice[]> {
  const { data, error } = await supabase
    .from('trusted_devices')
    .select('id,label,created_at,last_used_at,expires_at')
    .eq('user_id', userId)
    .gt('expires_at', new Date().toISOString())
    .order('last_used_at', { ascending: false })
  if (error) return []
  return (data ?? []) as TrustedDevice[]
}

/** Forget one device, or every device when no id is given. */
export async function forgetTrustedDevices(userId: string, deviceId?: string): Promise<void> {
  let query = supabase.from('trusted_devices').delete().eq('user_id', userId)
  if (deviceId) query = query.eq('id', deviceId)
  const { error } = await query
  if (error) throw new Error(`Failed to forget device: ${error.message}`)
}
