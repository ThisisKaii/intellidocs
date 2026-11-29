import 'dotenv/config'
// Only the Drive API and the OAuth2 client are needed; importing the whole
// `googleapis` package loads all ~330 Google APIs and added ~3s to every start.
import { OAuth2Client } from 'googleapis-common'
import { drive, type drive_v3 } from 'googleapis/build/src/apis/drive'
import { createClient } from '@supabase/supabase-js'
import { getRedisClient } from '../utils/redisClient'

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY!,
)

/** Shape of a stored Google OAuth2 token row. */
export interface GoogleToken {
  id: string
  user_id: string
  access_token: string
  refresh_token: string
  expiry_date: number
  created_at: string
  updated_at: string
}

/** Upsert Google tokens for a user (insert or update on conflict). */
export async function upsertGoogleTokens(
  userId: string,
  accessToken: string,
  refreshToken: string,
  expiryDate: number,
): Promise<void> {
  const { error } = await supabase
    .from('google_tokens')
    .upsert(
      {
        user_id: userId,
        access_token: accessToken,
        refresh_token: refreshToken,
        expiry_date: expiryDate,
      },
      { onConflict: 'user_id' },
    )

  if (error) throw new Error(`Failed to upsert google tokens: ${error.message}`)
}

/** Retrieve the stored Google tokens for a user. */
export async function getGoogleTokens(userId: string): Promise<GoogleToken | null> {
  const { data, error } = await supabase
    .from('google_tokens')
    .select('*')
    .eq('user_id', userId)
    .single()

  if (error) {
    if (error.code === 'PGRST116') return null // no row found
    throw new Error(`Failed to get google tokens: ${error.message}`)
  }

  return data
}

/** Delete Google tokens for a user (disconnect). */
export async function deleteGoogleTokens(userId: string): Promise<void> {
  const { error } = await supabase
    .from('google_tokens')
    .delete()
    .eq('user_id', userId)

  if (error) throw new Error(`Failed to delete google tokens: ${error.message}`)
}

/**
 * Build an OAuth2 client from the stored token pair.
 *
 * When Google rotates the access token the `tokens` event fires, and the new
 * pair is written back to Supabase so the session survives rotation. Without
 * this the refresh token would still work but the stored access token would
 * drift out of date.
 */
function buildClientFromTokens(
  userId: string,
  tokens: GoogleToken
): OAuth2Client {
  const oauth2 = new OAuth2Client(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  )

  oauth2.setCredentials({
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    expiry_date: tokens.expiry_date,
  })

  oauth2.on('tokens', (newTokens) => {
    if (!newTokens.refresh_token && !newTokens.access_token) return
    void upsertGoogleTokens(
      userId,
      newTokens.access_token ?? tokens.access_token,
      newTokens.refresh_token ?? tokens.refresh_token,
      newTokens.expiry_date ?? 0
    ).catch((error: unknown) => {
      console.error('Failed to persist refreshed Google tokens:', error)
    })
  })

  return oauth2
}

/**
 * Link a Google provider token to a user, but only when they do not already
 * have one.
 *
 * A token captured during sign-in must never clobber a token the user granted
 * deliberately through the Drive consent flow: that flow can request a narrower
 * scope set, and silently replacing it would either widen or narrow access
 * without the user choosing. Existing connections are reported as such.
 */
export async function linkProviderTokenIfAbsent(
  userId: string,
  accessToken: string,
  refreshToken: string,
  expiryDate: number
): Promise<{ linked: boolean; reason: string }> {
  const existing = await getGoogleTokens(userId)
  if (existing) {
    return { linked: false, reason: 'A Google Drive connection already exists for this account.' }
  }

  await upsertGoogleTokens(userId, accessToken, refreshToken, expiryDate)
  return { linked: true, reason: 'Google Drive linked from your Google sign-in.' }
}

/**
 * Return an authenticated Google Drive client for a user.
 * Throws when the user has not connected Drive, so callers can surface a
 * reconnect prompt rather than a generic 500.
 */
export async function getDriveClient(
  userId: string
): Promise<drive_v3.Drive> {
  const tokens = await getGoogleTokens(userId)
  if (!tokens) throw new Error('Google Drive not connected')
  return drive({ version: 'v3', auth: buildClientFromTokens(userId, tokens) })
}

/**
 * A current access token for a user's Drive connection, for the browser's file picker.
 * The OAuth client refreshes an expired token and the `tokens` listener stores the new
 * one, so the picker never opens with a stale token.
 */
export async function getFreshAccessToken(userId: string): Promise<string> {
  const tokens = await getGoogleTokens(userId)
  if (!tokens) throw new Error('Google Drive not connected')
  const { token } = await buildClientFromTokens(userId, tokens).getAccessToken()
  if (!token) throw new Error('Google did not return an access token. Please reconnect Google Drive.')
  return token
}

/** Where the Drive copy of an IntelliDocs document is remembered (no expiry). */
function savedFileKey(userId: string, documentId: string): string {
  return `drive:saved:${userId}:${documentId}`
}

/** The Drive file a document was last saved to, or null. */
export async function getSavedDriveFileId(userId: string, documentId: string): Promise<string | null> {
  return (await getRedisClient()).get(savedFileKey(userId, documentId))
}

/** Remember the Drive file a document was saved to, so the next save updates it. */
export async function setSavedDriveFileId(userId: string, documentId: string, fileId: string): Promise<void> {
  await (await getRedisClient()).set(savedFileKey(userId, documentId), fileId)
}

/**
 * Save HTML to the user's Drive as a Google Doc: a new file the first time, the same file after.
 * Returns the file id and its web link. A copy the user deleted from Drive is made again.
 */
export async function saveHtmlToDrive(
  userId: string,
  documentId: string,
  title: string,
  html: string,
): Promise<{ fileId: string; webViewLink: string | null; created: boolean }> {
  const client = await getDriveClient(userId)
  const media = { mimeType: 'text/html', body: html }
  const known = await getSavedDriveFileId(userId, documentId)
  if (known) {
    try {
      const updated = await client.files.update({ fileId: known, requestBody: { name: title }, media, fields: 'id, webViewLink, trashed' })
      if (!updated.data.trashed) return { fileId: known, webViewLink: updated.data.webViewLink ?? null, created: false }
    } catch {
      // Deleted or no longer reachable: make a new copy below.
    }
  }
  const createdFile = await client.files.create({
    requestBody: { name: title, mimeType: 'application/vnd.google-apps.document' },
    media,
    fields: 'id, webViewLink',
  })
  const fileId = createdFile.data.id
  if (!fileId) throw new Error('Google Drive did not return the new file')
  await setSavedDriveFileId(userId, documentId, fileId)
  return { fileId, webViewLink: createdFile.data.webViewLink ?? null, created: true }
}
