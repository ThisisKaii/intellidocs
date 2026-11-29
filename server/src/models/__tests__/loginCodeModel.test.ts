jest.mock('../../utils/redisClient', () => {
  const actual = jest.requireActual('../../utils/redisClient')
  const client = actual.buildMemoryClient()
  return { getRedisClient: jest.fn(async () => client) }
})

import { createHash } from 'crypto'
import {
  checkLoginCode,
  createLoginCode,
  isSessionVerified,
  loginCodeState,
  LOGIN_CODE_MAX_ATTEMPTS,
  markSessionVerified,
  resetLoginCodeCache,
} from '../loginCodeModel'

describe('loginCodeModel', () => {
  beforeEach(() => resetLoginCodeCache())

  it('accepts the emailed code once', async () => {
    const code = await createLoginCode('s1')
    expect(code).toMatch(/^\d{6}$/)
    expect(await checkLoginCode('s1', code)).toBe('ok')
    expect(await checkLoginCode('s1', code)).toBe('expired')
  })

  it('voids the code after too many wrong guesses', async () => {
    const code = await createLoginCode('s2')
    const wrong = code === '000000' ? '111111' : '000000'
    for (let i = 1; i < LOGIN_CODE_MAX_ATTEMPTS; i += 1) {
      expect(await checkLoginCode('s2', wrong)).toBe('wrong')
    }
    expect(await checkLoginCode('s2', wrong)).toBe('too_many')
    expect(await checkLoginCode('s2', code)).toBe('too_many')
  })

  it('makes the user wait before another code is sent', async () => {
    const now = Date.now()
    await createLoginCode('s3', now)
    expect(await loginCodeState('s3', now + 5_000)).toEqual({ exists: true, resendIn: 25 })
    expect((await loginCodeState('s3', now + 40_000)).resendIn).toBe(0)
    expect(await loginCodeState('nobody')).toEqual({ exists: false, resendIn: 0 })
  })

  it('remembers verified sign-ins', async () => {
    expect(await isSessionVerified('s4')).toBe(false)
    await markSessionVerified('s4')
    resetLoginCodeCache()
    expect(await isSessionVerified('s4')).toBe(true)
  })

  it('never stores the code itself', async () => {
    const code = await createLoginCode('s5')
    const { getRedisClient } = jest.requireMock('../../utils/redisClient') as { getRedisClient: () => Promise<{ get: (k: string) => Promise<string | null> }> }
    const raw = await (await getRedisClient()).get('login:code:s5')
    expect(raw).not.toContain(code)
    expect(raw).toContain(createHash('sha256').update(code).digest('hex'))
  })
})
