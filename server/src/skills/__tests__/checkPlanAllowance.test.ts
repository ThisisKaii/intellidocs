jest.mock('../../models/userModel', () => ({ getPlanRow: jest.fn() }))
jest.mock('../../models/usageModel', () => {
  const counts = new Map<string, number>()
  return {
    __counts: counts,
    getAccountFacts: jest.fn(),
    getWeeklyUsage: jest.fn(async (u: string, k: string, w: number) => counts.get(`${u}:${k}:${w}`) ?? 0),
    addWeeklyUsage: jest.fn(async (u: string, k: string, w: number, n = 1) => {
      const key = `${u}:${k}:${w}`
      counts.set(key, (counts.get(key) ?? 0) + n)
      return counts.get(key)
    }),
    refundWeeklyUsage: jest.fn(),
    countOwnedDocuments: jest.fn(async () => 0),
    countDocumentCollaborators: jest.fn(async () => 0),
    countSavedPresets: jest.fn(async () => 0),
  }
})

import { assertCanAddCollaborator, assertCanCreateDocument, assertFeature, consumeWeekly, PlanLimitError } from '../checkPlanAllowance'
import { getPlanRow } from '../../models/userModel'
import { countDocumentCollaborators, countOwnedDocuments, getAccountFacts } from '../../models/usageModel'

const counts = (jest.requireMock('../../models/usageModel') as { __counts: Map<string, number> }).__counts
const ACTIVE = { plan_started_at: '2026-01-01T00:00:00Z', plan_renews_at: '2099-01-01T00:00:00Z' }

describe('checkPlanAllowance', () => {
  beforeEach(() => {
    counts.clear()
    jest.mocked(getPlanRow).mockResolvedValue({ plan: 'free' })
    jest.mocked(getAccountFacts).mockResolvedValue({ role: 'user', createdAt: '2026-01-01T00:00:00Z' })
    jest.mocked(countOwnedDocuments).mockResolvedValue(0)
    jest.mocked(countDocumentCollaborators).mockResolvedValue(0)
  })

  it('stops weekly use at the Free limit', async () => {
    for (let i = 0; i < 3; i += 1) await consumeWeekly('u1', 'web_check')
    await expect(consumeWeekly('u1', 'web_check')).rejects.toBeInstanceOf(PlanLimitError)
  })

  it('counts several applied suggestions at once', async () => {
    await consumeWeekly('u2', 'suggestion_applied', 90)
    await expect(consumeWeekly('u2', 'suggestion_applied', 20)).rejects.toMatchObject({ detail: { kind: 'suggestion_applied', limit: 100 } })
  })

  it('Pro has no suggestion limit', async () => {
    jest.mocked(getPlanRow).mockResolvedValue({ plan: 'pro', ...ACTIVE })
    await expect(consumeWeekly('u3', 'suggestion_applied', 900)).resolves.toBeInstanceOf(Function)
  })

  it('caps documents and collaborators by plan', async () => {
    jest.mocked(countOwnedDocuments).mockResolvedValue(30)
    await expect(assertCanCreateDocument('u4')).rejects.toBeInstanceOf(PlanLimitError)
    jest.mocked(countDocumentCollaborators).mockResolvedValue(4)
    await expect(assertCanAddCollaborator('u4', 'd1')).rejects.toBeInstanceOf(PlanLimitError)
    jest.mocked(getPlanRow).mockResolvedValue({ plan: 'basic', ...ACTIVE })
    await expect(assertCanAddCollaborator('u4', 'd1')).resolves.toBeUndefined()
  })

  it('locks features the plan lacks; admins get Pro', async () => {
    await expect(assertFeature('u5', 'driveSave', 'Saving to Google Drive')).rejects.toMatchObject({ detail: { code: 'plan_feature_locked' } })
    jest.mocked(getAccountFacts).mockResolvedValue({ role: 'admin', createdAt: null })
    await expect(assertFeature('u5', 'originalityFullReport', 'The full report')).resolves.toBeUndefined()
  })
})
