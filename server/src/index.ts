import dotenv from 'dotenv'

dotenv.config()

import express from 'express'
import cors from 'cors'
import documentRoutes from './routes/documentRoutes'
import authRoutes from './routes/authRoutes'
import behaviorRoutes from './routes/behaviorRoutes'
import predictionRoutes from './routes/predictionRoutes'
import aiRoutes from './routes/aiRoutes'
import folderRoutes from './routes/folderRoutes'
import driveRoutes from './routes/driveRoutes'
import professorRoutes from './routes/professorRoutes'
import notificationRoutes from './routes/notificationRoutes'
import adminRoutes from './routes/adminRoutes'
import formattingRoutes from './routes/formattingRoutes'
import profileRoutes from './routes/profileRoutes'
import healthRoutes from './routes/healthRoutes'
import plagiarismRoutes from './routes/plagiarismRoutes'
import citationRoutes from './routes/citationRoutes'
import reviewRoutes from './routes/reviewRoutes'
import billingRoutes from './routes/billingRoutes'
import usageRoutes from './routes/usageRoutes'
import devReviewRoutes from './routes/devReviewRoutes'
import { isProduction } from './utils/env'
import mcpRouter from './mcp/mcpServer'
import { authMiddleware, requireApprovedProfessor } from './middleware/authMiddleware'
import { requireProfessorFeatures } from './middleware/featureGate'
import { attachCollaboration } from './collaboration/yjsServer'

const app = express()
const PORT = process.env.PORT || 3000

app.set('trust proxy', true)

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}))
app.use(express.json({ limit: '100mb' }))
app.use(express.urlencoded({ limit: '100mb', extended: true }))

// Health check routes: liveness is dependency-free, readiness verifies
// Supabase/Redis/ML so the load balancer can drain a broken replica.
app.use('/health', healthRoutes)

// Root route
app.get('/', (req, res) => {
  res.json({
    message: 'Welcome to IntelliDocs API',
    version: '0.2.0'
  })
})

// System routes
app.use('/documents', authMiddleware, documentRoutes)
app.use('/auth', authRoutes)
app.use('/behavior', authMiddleware, behaviorRoutes)
app.use('/predictions', authMiddleware, predictionRoutes)
app.use('/ai', authMiddleware, aiRoutes)
app.use('/folders', authMiddleware, folderRoutes)
app.use('/drive', driveRoutes)
app.use('/professor', requireProfessorFeatures, authMiddleware, requireApprovedProfessor, professorRoutes)
app.use('/notifications', authMiddleware, notificationRoutes)
app.use('/admin', adminRoutes)
app.use('/formatting', authMiddleware, formattingRoutes)
app.use('/profile', authMiddleware, profileRoutes)
app.use('/plagiarism', authMiddleware, plagiarismRoutes)
app.use('/citations', authMiddleware, citationRoutes)
app.use('/reviews', authMiddleware, reviewRoutes)
app.use('/billing', authMiddleware, billingRoutes)
app.use('/usage', authMiddleware, usageRoutes)
// No login: mounted only outside production, and each route also checks the caller is local.
if (!isProduction()) {
  app.use('/dev/reviews', devReviewRoutes)
}
app.use('/mcp', authMiddleware, mcpRouter)

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' })
})

// Error handler. Express requires the 4-argument signature to recognise error
// middleware, so `next` stays even though it is unused.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error(err.stack)
  res.status(500).json({ error: 'Internal server error' })
})

// Start server if not running tests
if (process.env.NODE_ENV !== 'test') {
  const server = app.listen(PORT as number, '0.0.0.0', () => {
    console.log(`🚀 Server running on http://0.0.0.0:${PORT}`)
    console.log(`📊 Liveness:  http://0.0.0.0:${PORT}/health/live`)
  console.log(`📊 Readiness: http://0.0.0.0:${PORT}/health/ready`)
  })
  // Real-time collaboration shares the HTTP port (ws upgrade on /ws/collab/).
  attachCollaboration(server)
}

export default app

