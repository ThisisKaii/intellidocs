import { cancelSubscription, getSubscription, startSubscription, toSubscriptionStatus } from '../subscriptionModel'
import { daysLeft, effectivePlan, usageWeek } from '../../utils/plan'
import { checkoutSchema } from '../../../schemas/billingSchemas'

/** The stubbed user_profiles row, updated in place by `.update()`. */
const state: { row: Record<string, unknown>; updates: Array<Record<string, unknown>> } = { row: {}, updates: [] }

jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({
    from: jest.fn(() => {
      const query: Record<string, unknown> = {}
      query.select = jest.fn(() => query)
      query.eq = jest.fn(() => Object.assign(Promise.resolve({ error: null }), query))
      query.maybeSingle = jest.fn(async () => ({ data: { ...state.row, roles: { role_name: 'user' }, role_id: 4 }, error: null }))
      query.upsert = jest.fn(async () => ({ error: null }))
      query.update = jest.fn((fields: Record<string, unknown>) => {
        state.updates.push(fields)
        Object.assign(state.row, fields)
        return query
      })
      return query
    }),
  })),
}))

const DAY = 24 * 60 * 60 * 1000

describe('mock subscription', () => {
  beforeEach(() => {
    state.row = { plan: 'free', plan_started_at: null, plan_renews_at: null, plan_canceled_at: null }
    state.updates = []
  })

  it('starts on the free plan', async () => {
    await expect(getSubscription('u1')).resolves.toEqual({ plan: 'free', startedAt: null, expiresAt: null, daysLeft: 0 })
  })

  it('checkout starts Basic or Pro for 30 days', async () => {
    const before = Date.now()
    const status = await startSubscription('u1', 'basic')
    expect(status.plan).toBe('basic')
    expect(status.daysLeft).toBe(30)
    const ends = Date.parse(status.expiresAt!)
    expect(ends - before).toBeGreaterThanOrEqual(30 * DAY - 1000)
    expect(ends - before).toBeLessThanOrEqual(30 * DAY + 5000)
  })

  it('buying the same plan again adds 30 days to the end date', async () => {
    const first = await startSubscription('u1', 'pro')
    const renewed = await startSubscription('u1', 'pro')
    expect(Date.parse(renewed.expiresAt!) - Date.parse(first.expiresAt!)).toBe(30 * DAY)
  })

  it('switching plans starts a new period', async () => {
    await startSubscription('u1', 'basic')
    const pro = await startSubscription('u1', 'pro')
    expect(pro.plan).toBe('pro')
    expect(pro.daysLeft).toBe(30)
  })

  it('cancel returns to Free now; on Free it does nothing', async () => {
    await cancelSubscription('u1')
    expect(state.updates).toHaveLength(0)
    await startSubscription('u1', 'pro')
    const status = await cancelSubscription('u1')
    expect(status.plan).toBe('free')
  })
})

describe('plan helpers', () => {
  const now = new Date('2026-11-05T00:00:00Z')

  it('a paid plan lapses to Free after its end date', () => {
    expect(effectivePlan({ plan: 'pro', plan_renews_at: '2026-11-04T00:00:00Z' }, now)).toBe('free')
    expect(effectivePlan({ plan: 'basic', plan_renews_at: '2026-11-06T00:00:00Z' }, now)).toBe('basic')
    expect(effectivePlan({ plan: 'pro', plan_renews_at: null }, now)).toBe('free')
    expect(effectivePlan(null, now)).toBe('free')
  })

  it('counts whole days left', () => {
    expect(daysLeft('2026-11-05T12:00:00Z', now)).toBe(1)
    expect(daysLeft('2026-11-04T00:00:00Z', now)).toBe(0)
  })

  it('weeks start on the anchor and roll over every 7 days', () => {
    const anchor = '2026-11-01T00:00:00Z'
    const first = usageWeek(anchor, new Date('2026-11-03T00:00:00Z'))
    const second = usageWeek(anchor, new Date('2026-11-09T00:00:00Z'))
    expect(first.start.toISOString()).toBe('2026-11-01T00:00:00.000Z')
    expect(first.end.toISOString()).toBe('2026-11-08T00:00:00.000Z')
    expect(second.index).toBe(first.index + 1)
  })

  it('toSubscriptionStatus hides an expired plan', () => {
    expect(toSubscriptionStatus({ plan: 'basic', plan_renews_at: '2026-01-01T00:00:00Z' }, now).plan).toBe('free')
  })

  it('checkout accepts only basic or pro and no payment fields', () => {
    expect(checkoutSchema.safeParse({ plan: 'basic' }).success).toBe(true)
    expect(checkoutSchema.safeParse({ plan: 'free' }).success).toBe(false)
    expect(checkoutSchema.safeParse({ plan: 'pro', card: '4242' }).success).toBe(false)
  })
})
