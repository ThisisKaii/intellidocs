jest.mock('../../models/loginCodeModel', () => ({ isSessionVerified: jest.fn(), markSessionVerified: jest.fn() }))
jest.mock('../../models/trustedDeviceModel', () => ({ isTrustedDevice: jest.fn() }))
jest.mock('../../models/mailModel', () => ({ isMailConfigured: jest.fn(() => true), sendMail: jest.fn() }))

import { isLoginVerified } from '../verifyLoginSession'
import { isSessionVerified, markSessionVerified } from '../../models/loginCodeModel'
import { isTrustedDevice } from '../../models/trustedDeviceModel'
import { isMailConfigured } from '../../models/mailModel'

/** A token whose payload carries the given session id. */
function tokenFor(sessionId: string): string {
  return `h.${Buffer.from(JSON.stringify({ session_id: sessionId })).toString('base64url')}.s`
}

describe('isLoginVerified', () => {
  beforeEach(() => {
    process.env.SIGN_IN_CODE_ENABLED = 'true'
    jest.mocked(isMailConfigured).mockReturnValue(true)
    jest.mocked(isSessionVerified).mockResolvedValue(false)
    jest.mocked(isTrustedDevice).mockResolvedValue(false)
  })

  afterAll(() => {
    delete process.env.SIGN_IN_CODE_ENABLED
  })

  it('skips the step unless the server switches it on', async () => {
    delete process.env.SIGN_IN_CODE_ENABLED
    expect(await isLoginVerified(tokenFor('s0'), 'u1', undefined)).toBe(true)
    process.env.SIGN_IN_CODE_ENABLED = 'false'
    expect(await isLoginVerified(tokenFor('s0'), 'u1', undefined)).toBe(true)
  })

  it('refuses a sign-in that has not entered the code on an unknown device', async () => {
    expect(await isLoginVerified(tokenFor('s1'), 'u1', undefined)).toBe(false)
  })

  it('lets a verified sign-in through', async () => {
    jest.mocked(isSessionVerified).mockResolvedValue(true)
    expect(await isLoginVerified(tokenFor('s1'), 'u1', undefined)).toBe(true)
  })

  it('lets a remembered device through and marks the sign-in verified', async () => {
    jest.mocked(isTrustedDevice).mockResolvedValue(true)
    expect(await isLoginVerified(tokenFor('s2'), 'u1', 'device')).toBe(true)
    expect(markSessionVerified).toHaveBeenCalledWith('s2')
  })

  it('skips the step when email sending is not set up', async () => {
    jest.mocked(isMailConfigured).mockReturnValue(false)
    expect(await isLoginVerified(tokenFor('s3'), 'u1', undefined)).toBe(true)
  })
})
