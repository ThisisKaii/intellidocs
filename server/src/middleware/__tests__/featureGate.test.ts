import type { Request, Response } from 'express'
import { requireProfessorFeatures } from '../featureGate'

function fakeResponse() {
  const res = { status: jest.fn(), json: jest.fn() }
  res.status.mockReturnValue(res)
  return res
}

describe('requireProfessorFeatures', () => {
  const original = process.env.PROFESSOR_FEATURES_TEST
  afterEach(() => {
    process.env.PROFESSOR_FEATURES_TEST = original
  })

  it('answers 404 while the professor workflow is off', () => {
    process.env.PROFESSOR_FEATURES_TEST = 'false'
    const res = fakeResponse()
    const next = jest.fn()
    requireProfessorFeatures({} as Request, res as unknown as Response, next)
    expect(res.status).toHaveBeenCalledWith(404)
    expect(next).not.toHaveBeenCalled()
  })

  it('passes through when the workflow is switched on', () => {
    process.env.PROFESSOR_FEATURES_TEST = 'true'
    const res = fakeResponse()
    const next = jest.fn()
    requireProfessorFeatures({} as Request, res as unknown as Response, next)
    expect(next).toHaveBeenCalled()
  })
})
