import nodemailer, { type Transporter } from 'nodemailer'

/** One email to send. */
export interface MailMessage {
  to: string
  subject: string
  text: string
  html?: string
}

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email'
/** A send that takes longer than this fails, so a request that sends a code never hangs. */
const SEND_TIMEOUT_MS = 10_000

let transporter: Transporter | null = null

/** True when Brevo's email API is set up (BREVO_API_KEY). It sends over HTTPS, which hosts that block SMTP ports allow. */
function brevoConfigured(env: NodeJS.ProcessEnv): boolean {
  return Boolean(env.BREVO_API_KEY)
}

/** True when email can be sent: through Brevo, or through an SMTP server (SMTP_HOST, SMTP_USER and SMTP_PASS). */
export function isMailConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return brevoConfigured(env) || Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS)
}

/** MAIL_FROM as "Name <address>" or a bare address, split for Brevo. */
export function parseSender(from: string): { name?: string; email: string } {
  const match = /^\s*(.*?)\s*<\s*([^>]+?)\s*>\s*$/.exec(from)
  if (!match) return { email: from.trim() }
  const name = match[1].replace(/^"|"$/g, '').trim()
  return name ? { name, email: match[2] } : { email: match[2] }
}

async function sendWithBrevo(message: MailMessage): Promise<void> {
  const from = process.env.MAIL_FROM || process.env.SMTP_USER
  if (!from) throw new Error('Set MAIL_FROM to the sender address verified in Brevo')
  const res = await fetch(BREVO_URL, {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY ?? '', 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: parseSender(from),
      to: [{ email: message.to }],
      subject: message.subject,
      // Brevo takes one body per request: the HTML one when there is one.
      ...(message.html ? { htmlContent: message.html } : { textContent: message.text }),
    }),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Brevo refused the email (${res.status}): ${detail.slice(0, 300)}`)
  }
}

/** Build (once) the SMTP transport from the environment. */
function getTransporter(): Transporter {
  if (transporter) return transporter
  const port = Number(process.env.SMTP_PORT) || 587
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    connectionTimeout: SEND_TIMEOUT_MS,
    greetingTimeout: SEND_TIMEOUT_MS,
    socketTimeout: SEND_TIMEOUT_MS,
  })
  return transporter
}

/** Send an email through Brevo when BREVO_API_KEY is set, otherwise through the SMTP server. */
export async function sendMail(message: MailMessage): Promise<void> {
  if (!isMailConfigured()) throw new Error('Email sending is not set up')
  if (brevoConfigured(process.env)) {
    await sendWithBrevo(message)
    return
  }
  await getTransporter().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  })
}
