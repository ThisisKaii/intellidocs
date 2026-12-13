import { createLoginCode, LOGIN_CODE_TTL_SECONDS } from '../models/loginCodeModel'
import { isMailConfigured, sendMail } from '../models/mailModel'
import { isProduction } from '../utils/env'

/** True when codes are printed to the server log instead of emailed (local development only). */
export function loginCodeDevEcho(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.LOGIN_CODE_DEV_ECHO === 'true' && !isProduction(env)
}

/**
 * TEMPORARY: email codes are paused in production. Render's free plan blocks outgoing SMTP, so sending the
 * code never finishes and sign-in hangs. While paused, production skips the sign-in code and the sign-up
 * confirmation. Set back to false once email sending works there (Brevo).
 */
export const EMAIL_CODES_PAUSED_IN_PRODUCTION = true

/** True when the email-code step can run: mail is set up, or codes are echoed in development. */
export function loginCodeAvailable(env: NodeJS.ProcessEnv = process.env): boolean {
  if (EMAIL_CODES_PAUSED_IN_PRODUCTION && isProduction(env)) return false
  return isMailConfigured(env) || loginCodeDevEcho(env)
}

/**
 * The emailed code on sign-in (on a device not yet remembered). Kept, but off unless SIGN_IN_CODE_ENABLED=true:
 * sign-in is email and password, or Google. The code that confirms a new account's email is separate.
 */
export function signInCodeRequired(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.SIGN_IN_CODE_ENABLED === 'true' && loginCodeAvailable(env)
}

/** Hide most of an address: juan.delacruz@gmail.com → ju***@gmail.com. */
export function maskEmail(email: string): string {
  const [name, domain] = email.split('@')
  if (!domain) return email
  return `${name.slice(0, 2)}***@${domain}`
}

/** Make a fresh code for this sign-in and send it to the account's email. */
export async function sendLoginCode(sessionId: string, email: string): Promise<void> {
  const code = await createLoginCode(sessionId)
  if (loginCodeDevEcho()) {
    console.log(`[login-code] ${email}: ${code}`)
    if (!isMailConfigured()) return
  }
  const minutes = Math.round(LOGIN_CODE_TTL_SECONDS / 60)
  await sendMail({
    to: email,
    subject: `${code} is your IntelliDocs sign-in code`,
    text: `Your IntelliDocs sign-in code is ${code}.\n\nIt expires in ${minutes} minutes. If you did not try to sign in, change your password.`,
    html: `<p>Your IntelliDocs sign-in code is</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">${code}</p><p>It expires in ${minutes} minutes. If you did not try to sign in, change your password.</p>`,
  })
}
