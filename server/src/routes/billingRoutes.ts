import { Router } from 'express'
import * as billingController from '../controllers/billingController'
import { authArcjet } from '../middleware/arcjet'
import { validateBody } from '../middleware/validate'
import { checkoutSchema } from '../../schemas/billingSchemas'

/** Mock Basic/Pro subscription (demo SaaS flow) and plan usage. Mounted behind authMiddleware. */
const router = Router()

router.get('/', billingController.getBilling)
router.post('/checkout', authArcjet, validateBody(checkoutSchema), billingController.checkout)
router.post('/cancel', authArcjet, billingController.cancel)
router.get('/usage', billingController.getUsage)

export default router
