import type { Request, Response } from 'express'
import { checkCode, signupCodeKey, signupUserId } from '../models/loginCodeModel'
import { rememberDevice } from '../models/trustedDeviceModel'
import { confirmAccount } from '../models/userModel'
import { sendSignupCode } from '../skills/sendSignupCode'
import { allowAttempt } from '../utils/attemptLimit'
import { deviceLabel } from './loginCodeController'

/** Confirmation attempts one email may make per 10 minutes. */
const CONFIRM_ATTEMPTS = 10

/**
 * POST /auth/confirm-account — confirm a new email sign-up with the code it was sent. The browser
 * is remembered, so the first sign-in right after does not ask for a second code.
 */
export async function confirmNewAccount(req: Request, res: Response): Promise<void> {
  try {
    const { email, code } = req.body as { email: string; code: string }
    if (!(await allowAttempt(`confirm-account:${email.toLowerCase()}`, CONFIRM_ATTEMPTS, 600))) {
      res.status(429).json({ error: 'Too many tries. Wait a few minutes and send a new code.' })
      return
    }
    const userId = await signupUserId(email)
    const result = userId ? await checkCode(signupCodeKey(email), code) : 'expired'
    if (result === 'wrong') {
      res.status(400).json({ error: 'That code is not correct.' })
      return
    }
    if (result === 'expired' || !userId) {
      res.status(400).json({ error: 'That code has expired. Send a new one.' })
      return
    }
    if (result === 'too_many') {
      res.status(429).json({ error: 'Too many wrong codes. Send a new one.' })
      return
    }
    if (!(await confirmAccount(userId))) {
      res.status(500).json({ error: 'Could not confirm the account. Try again.' })
      return
    }
    const deviceToken = await rememberDevice(userId, deviceLabel(req.headers['user-agent']))
    res.status(200).json({ confirmed: true, deviceToken })
  } catch (error) {
    console.error('confirmNewAccount failed:', error)
    res.status(500).json({ error: 'Could not confirm the account. Try again.' })
  }
}

/**
 * POST /auth/confirm-account/resend — send the confirmation code again. Always answers the same
 * way, so it never tells whether an email has an account.
 */
export async function resendAccountConfirmation(req: Request, res: Response): Promise<void> {
  try {
    const { email } = req.body as { email: string }
    const userId = await signupUserId(email)
    const resendIn = userId ? await sendSignupCode(email, userId) : 30
    res.status(200).json({ sent: true, resendIn })
  } catch (error) {
    console.error('resendAccountConfirmation failed:', error)
    res.status(200).json({ sent: true, resendIn: 30 })
  }
}
