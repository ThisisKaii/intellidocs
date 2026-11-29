import { describe, expect, it } from 'vitest'
import { COMPARISON_ROWS, PLAN_ORDER, PLANS, cardPerks, limitText } from '../planFeatures'

/** A limit as a number for comparing tiers; unlimited counts as Infinity. */
const n = (value: number | null): number => (value === null ? Infinity : value)

describe('plan table', () => {
  it('lists Free, Basic and Pro in price order', () => {
    expect(PLAN_ORDER).toEqual(['free', 'basic', 'pro'])
    expect(PLANS.free.pricePhp).toBeLessThan(PLANS.basic.pricePhp)
    expect(PLANS.basic.pricePhp).toBeLessThan(PLANS.pro.pricePhp)
  })

  it('never gives a higher tier less than a lower one', () => {
    for (const [lower, higher] of [['free', 'basic'], ['basic', 'pro']] as const) {
      const a = PLANS[lower]
      const b = PLANS[higher]
      expect(n(b.documents)).toBeGreaterThanOrEqual(n(a.documents))
      expect(n(b.collaboratorsPerDocument)).toBeGreaterThanOrEqual(n(a.collaboratorsPerDocument))
      expect(b.storageMb).toBeGreaterThanOrEqual(a.storageMb)
      for (const kind of Object.keys(a.weekly) as Array<keyof typeof a.weekly>) {
        expect(n(b.weekly[kind])).toBeGreaterThanOrEqual(n(a.weekly[kind]))
      }
    }
  })

  it('shows every row for every plan', () => {
    for (const row of COMPARISON_ROWS) {
      for (const plan of PLAN_ORDER) expect(row.value(PLANS[plan])).not.toBe('')
    }
    expect(cardPerks(PLANS.pro)).toContain('Unlimited formatting suggestions')
    expect(limitText(null)).toBe('Unlimited')
  })
})
