jest.mock('../../utils/redisClient', () => {
  const actual = jest.requireActual('../../utils/redisClient')
  const client = actual.buildMemoryClient()
  return { getRedisClient: jest.fn(async () => client) }
})
jest.mock('../../models/userModel', () => ({ confirmAccount: jest.fn(async () => true) }))
jest.mock('../../models/trustedDeviceModel', () => ({ rememberDevice: jest.fn(async () => 'device-token') }))
jest.mock('../../utils/attemptLimit', () => ({ allowAttempt: jest.fn(async () => true) }))
jest.mock('../../models/mailModel', () => ({ isMailConfigured: jest.fn(() => true), sendMail: jest.fn(async () => undefined) }))
jest.mock('../loginCodeController', () => ({ deviceLabel: () => 'Chrome on Windows' }))

import type { Request, Response } from 'express'
import { confirmNewAccount, resendAccountConfirmation } from '../accountConfirmationController'
import { sendSignupCode } from '../../skills/sendSignupCode'
import { sendMail } from '../../models/mailModel'
import { confirmAccount } from '../../models/userModel'

function fakeResponse() {
  const res = { statusCode: 200, body: undefined as unknown, status: jest.fn(), json: jest.fn() }
  res.status.mockImplementation((code: number) => { res.statusCode = code; return res })
  res.json.mockImplementation((body: unknown) => { res.body = body; return res })
  return res
}

/** The code in the last confirmation email. */
function lastCode(): string {
  const calls = jest.mocked(sendMail).mock.calls
  return /(\d{6})/.exec(calls[calls.length - 1][0].text)![1]
}

const request = (body: unknown): Request => ({ body, headers: {} }) as unknown as Request

describe('account confirmation', () => {
  it('confirms a new account with the emailed code and remembers the browser', async () => {
    await sendSignupCode('new@example.test', 'user-1', true)
    const res = fakeResponse()
    await confirmNewAccount(request({ email: 'New@example.test', code: lastCode() }), res as unknown as Response)
    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual({ confirmed: true, deviceToken: 'device-token' })
    expect(confirmAccount).toHaveBeenCalledWith('user-1')
  })

  it('refuses a wrong code and does not confirm', async () => {
    jest.mocked(confirmAccount).mockClear()
    await sendSignupCode('wrong@example.test', 'user-2', true)
    const code = lastCode()
    const res = fakeResponse()
    await confirmNewAccount(request({ email: 'wrong@example.test', code: code === '000000' ? '111111' : '000000' }), res as unknown as Response)
    expect(res.statusCode).toBe(400)
    expect(confirmAccount).not.toHaveBeenCalled()
  })

  it('treats an unknown email as an expired code', async () => {
    const res = fakeResponse()
    await confirmNewAccount(request({ email: 'nobody@example.test', code: '123456' }), res as unknown as Response)
    expect(res.statusCode).toBe(400)
  })

  it('answers a resend the same way whether or not the email has an account', async () => {
    const known = fakeResponse()
    const unknown = fakeResponse()
    await resendAccountConfirmation(request({ email: 'new@example.test' }), known as unknown as Response)
    await resendAccountConfirmation(request({ email: 'ghost@example.test' }), unknown as unknown as Response)
    expect(known.statusCode).toBe(200)
    expect(unknown.statusCode).toBe(200)
    expect(Object.keys(known.body as object)).toEqual(Object.keys(unknown.body as object))
  })
})
