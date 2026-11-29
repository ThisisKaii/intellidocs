import type { Response } from 'express'
import type { AuthenticatedRequest } from '../types/express'
import { checkLoginCode, loginCodeState, markSessionVerified } from '../models/loginCodeModel'
import { forgetTrustedDevices, listTrustedDevices, rememberDevice } from '../models/trustedDeviceModel'
import { loginCodeAvailable, maskEmail, sendLoginCode } from '../skills/sendLoginCode'
import { isLoginVerified } from '../skills/verifyLoginSession'
import { tokenSessionId } from '../utils/tokenClaims'

/** The bearer token of the request (the route already checked it). */
function bearer(req: AuthenticatedRequest): string {
  return (req.headers.authorization ?? '').replace('Bearer ', '')
}

/** A short name for the device from its user agent, e.g. "Chrome on Windows". */
export function deviceLabel(userAgent: string | undefined): string {
  const ua = userAgent ?? ''
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'unknown system'
  return `${browser} on ${os}`
}

/**
 * Start the email-code step of a sign-in. Answers `required: false` when the sign-in is already
 * verified or comes from a remembered device; otherwise emails a code (unless one was just sent).
 */
export async function startLoginCode(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const user = req.user
    if (!user) {
      res.status(401).json({ error: 'Session required' })
      return
    }
    const token = bearer(req)
    const sessionId = tokenSessionId(token)
    const deviceHeader = req.headers['x-device-token']
    const deviceToken = typeof deviceHeader === 'string' ? deviceHeader : undefined
    if (!loginCodeAvailable() || !sessionId || (await isLoginVerified(token, user.id, deviceToken))) {
      res.json({ required: false })
      return
    }

    const state = await loginCodeState(sessionId)
    const resend = req.body?.resend === true
    if (state.exists && (!resend || state.resendIn > 0)) {
      if (resend) {
        res.status(429).json({ error: `Wait ${state.resendIn} seconds before sending another code.`, resendIn: state.resendIn })
        return
      }
      res.json({ required: true, sentTo: maskEmail(user.email), resendIn: state.resendIn })
      return
    }

    await sendLoginCode(sessionId, user.email)
    res.json({ required: true, sentTo: maskEmail(user.email), resendIn: 30 })
  } catch (error) {
    console.error('startLoginCode failed:', error)
    res.status(502).json({ error: 'Could not send the sign-in code. Try again in a minute.' })
  }
}

/** Check the emailed code; on success the sign-in is verified and the device may be remembered. */
export async function verifyLoginCode(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const user = req.user
    const sessionId = tokenSessionId(bearer(req))
    if (!user || !sessionId) {
      res.status(401).json({ error: 'Session required' })
      return
    }
    const result = await checkLoginCode(sessionId, String(req.body.code))
    if (result === 'wrong') {
      res.status(400).json({ error: 'That code is not correct.' })
      return
    }
    if (result === 'expired') {
      res.status(400).json({ error: 'That code has expired. Send a new one.' })
      return
    }
    if (result === 'too_many') {
      res.status(429).json({ error: 'Too many wrong codes. Send a new one.' })
      return
    }
    await markSessionVerified(sessionId)
    const deviceToken = req.body.rememberDevice === false
      ? null
      : await rememberDevice(user.id, deviceLabel(req.headers['user-agent']))
    res.json({ verified: true, deviceToken })
  } catch (error) {
    console.error('verifyLoginCode failed:', error)
    res.status(500).json({ error: 'Could not check the code. Try again.' })
  }
}

/** The signed-in user's remembered devices. */
export async function getTrustedDevices(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Session required' })
    return
  }
  res.json({ devices: await listTrustedDevices(req.user.id) })
}

/** Forget one remembered device (`:id`) or all of them; they will be asked for a code again. */
export async function forgetDevices(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Session required' })
      return
    }
    await forgetTrustedDevices(req.user.id, req.params.id)
    res.status(204).end()
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to forget device' })
  }
}
