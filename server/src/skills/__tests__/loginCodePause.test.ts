jest.mock('../../models/mailModel', () => ({ isMailConfigured: jest.fn(() => true), sendMail: jest.fn() }))

import { loginCodeAvailable } from '../sendLoginCode'

describe('loginCodeAvailable while email codes are paused', () => {
  it('is off in production even when mail is set up', () => {
    expect(loginCodeAvailable({ NODE_ENV: 'production' })).toBe(false)
  })

  it('stays on outside production', () => {
    expect(loginCodeAvailable({ NODE_ENV: 'development' })).toBe(true)
  })
})

describe('loginCodeAvailable on Render', () => {
  it('is off when Render runs it without NODE_ENV=production', () => {
    expect(loginCodeAvailable({ RENDER: 'true' })).toBe(false)
  })
})
