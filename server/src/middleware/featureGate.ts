import type { NextFunction, Request, Response } from 'express'
import { professorFeaturesEnabled } from '../utils/features'

/** Answer 404 for a professor-workflow route while that workflow is switched off. */
export function requireProfessorFeatures(req: Request, res: Response, next: NextFunction): void {
  if (!professorFeaturesEnabled()) {
    res.status(404).json({ error: 'Route not found' })
    return
  }
  next()
}
