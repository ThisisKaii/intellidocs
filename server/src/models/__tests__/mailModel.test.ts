import { isMailConfigured, parseSender, sendMail } from '../mailModel'

const ENV = { ...process.env }

afterEach(() => {
  process.env = { ...ENV }
  jest.restoreAllMocks()
})

describe('mailModel', () => {
  it('counts Brevo alone as configured', () => {
    expect(isMailConfigured({ BREVO_API_KEY: 'k' })).toBe(true)
    expect(isMailConfigured({ SMTP_HOST: 'h', SMTP_USER: 'u', SMTP_PASS: 'p' })).toBe(true)
    expect(isMailConfigured({ SMTP_HOST: 'h' })).toBe(false)
  })

  it('splits "Name <address>" senders', () => {
    expect(parseSender('IntelliDocs <noreply@example.com>')).toEqual({ name: 'IntelliDocs', email: 'noreply@example.com' })
    expect(parseSender('noreply@example.com')).toEqual({ email: 'noreply@example.com' })
  })

  it('sends through Brevo over HTTPS when BREVO_API_KEY is set', async () => {
    process.env.BREVO_API_KEY = 'test-key'
    process.env.MAIL_FROM = 'IntelliDocs <noreply@example.com>'
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('{"messageId":"x"}', { status: 201 }))

    await sendMail({ to: 'a@example.com', subject: 'Code', text: 'plain', html: '<p>html</p>' })

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.brevo.com/v3/smtp/email')
    expect((init?.headers as Record<string, string>)['api-key']).toBe('test-key')
    expect(JSON.parse(String(init?.body))).toEqual({
      sender: { name: 'IntelliDocs', email: 'noreply@example.com' },
      to: [{ email: 'a@example.com' }],
      subject: 'Code',
      htmlContent: '<p>html</p>',
    })
  })

  it('throws when Brevo refuses the email', async () => {
    process.env.BREVO_API_KEY = 'test-key'
    process.env.MAIL_FROM = 'noreply@example.com'
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response('{"message":"sender not valid"}', { status: 400 }))

    await expect(sendMail({ to: 'a@example.com', subject: 'Code', text: 'plain' })).rejects.toThrow('Brevo refused the email (400)')
  })
})
