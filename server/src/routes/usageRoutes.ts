import { Router } from 'express'
import { consumeUsage } from '../controllers/usageController'
import { validateBody } from '../middleware/validate'
import { consumeUsageSchema } from '../../schemas/usageSchemas'

/** Weekly plan allowances spent by editor-side actions. Mounted behind authMiddleware. */
const router = Router()

router.post('/:kind', validateBody(consumeUsageSchema), consumeUsage)

export default router
