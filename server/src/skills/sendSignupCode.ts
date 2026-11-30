import { codeState, createCode, LOGIN_CODE_TTL_SECONDS, rememberSignup, signupCodeKey } from '../models/loginCodeModel'
import { isMailConfigured, sendMail } from '../models/mailModel'
import { loginCodeDevEcho } from './sendLoginCode'

/**
 * Email a new account its confirmation code (and remember which account the email belongs to).
 * Unless `force`, a code sent less than 30 seconds ago is not sent again. Returns the seconds
 * before another code may be sent.
 */
export async function sendSignupCode(email: string, userId: string, force = false): Promise<number> {
  const key = signupCodeKey(email)
  const state = await codeState(key)
  if (state.exists && state.resendIn > 0 && !force) return state.resendIn
  await rememberSignup(email, userId)
  const code = await createCode(key)
  if (loginCodeDevEcho()) {
    console.log(`[signup-code] ${email}: ${code}`)
    if (!isMailConfigured()) return 30
  }
  const minutes = Math.round(LOGIN_CODE_TTL_SECONDS / 60)
  await sendMail({
    to: email,
    subject: `${code} is your IntelliDocs confirmation code`,
    text: `Welcome to IntelliDocs. Confirm your account with this code: ${code}\n\nIt expires in ${minutes} minutes. If you did not create an account, ignore this email.`,
    html: `<p>Welcome to IntelliDocs. Confirm your account with this code:</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">${code}</p><p>It expires in ${minutes} minutes. If you did not create an account, ignore this email.</p>`,
  })
  return 30
}
