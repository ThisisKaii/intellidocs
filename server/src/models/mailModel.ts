import nodemailer, { type Transporter } from 'nodemailer'

/** One email to send. */
export interface MailMessage {
  to: string
  subject: string
  text: string
  html?: string
}

let transporter: Transporter | null = null

/** True when an SMTP server is configured (SMTP_HOST, SMTP_USER and SMTP_PASS). */
export function isMailConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS)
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
  })
  return transporter
}

/** Send an email through the configured SMTP server. */
export async function sendMail(message: MailMessage): Promise<void> {
  if (!isMailConfigured()) throw new Error('Email sending is not set up')
  await getTransporter().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  })
}
