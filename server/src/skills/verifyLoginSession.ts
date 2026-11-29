import { isSessionVerified, markSessionVerified } from '../models/loginCodeModel'
import { isTrustedDevice } from '../models/trustedDeviceModel'
import { tokenSessionId } from '../utils/tokenClaims'
import { loginCodeAvailable } from './sendLoginCode'

/**
 * True when a signed-in request may go ahead: its sign-in passed the email code, or it comes from
 * a device the user asked to remember (which then marks the sign-in verified). When email sending
 * is not set up the step is skipped, so nobody is locked out of a deployment without SMTP.
 */
export async function isLoginVerified(token: string, userId: string, deviceToken: string | undefined): Promise<boolean> {
  if (!loginCodeAvailable()) return true
  const sessionId = tokenSessionId(token)
  if (!sessionId) return true
  try {
    if (await isSessionVerified(sessionId)) return true
    if (deviceToken && (await isTrustedDevice(userId, deviceToken))) {
      await markSessionVerified(sessionId)
      return true
    }
    return false
  } catch (error) {
    // The stores could not be read: let the request through rather than sign everyone out.
    console.warn('[login-code] verification check failed:', error instanceof Error ? error.message : error)
    return true
  }
}
