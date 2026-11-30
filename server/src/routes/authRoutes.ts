import { requireProfessorFeatures } from '../middleware/featureGate'
import { Router } from 'express'
import { login, register, googleAuth, updateProfile, applyProfessor, applyStudent, getApplicationStatus, changePassword, deleteAccount, getUserStorage, getMe } from '../controllers/authController'
import { uploadAvatar, deleteAvatar } from '../controllers/avatarController'
import { avatarUpload } from '../middleware/avatarUpload'
import { studyLoadUpload, facultyIdUpload } from '../middleware/studyLoadUpload'
import { authMiddleware, authMiddlewareBeforeLoginCode } from '../middleware/authMiddleware'
import { confirmNewAccount, resendAccountConfirmation } from '../controllers/accountConfirmationController'
import { forgetDevices, getTrustedDevices, startLoginCode, verifyLoginCode } from '../controllers/loginCodeController'
import { authArcjet, signupArcjet } from '../middleware/arcjet'
import { validateBody } from '../middleware/validate'
import { authBodySchema, registerSchema, googleAuthSchema, updateProfileSchema, applyProfessorSchema, applyStudentSchema, changePasswordSchema, deleteAccountSchema, loginCodeStartSchema, loginCodeVerifySchema, confirmAccountSchema, resendConfirmationSchema } from '../../schemas/authSchemas'

const router = Router()

router.post('/login', authArcjet, validateBody(authBodySchema), login)

router.post('/register', signupArcjet, validateBody(registerSchema), register)

/** A new email sign-up confirms its address with a code before it can sign in (Google sign-ups skip this). */
router.post('/confirm-account', authArcjet, validateBody(confirmAccountSchema), confirmNewAccount)
router.post('/confirm-account/resend', authArcjet, validateBody(resendConfirmationSchema), resendAccountConfirmation)

/** The email-code step of a sign-in on a device that is not remembered (password or Google). */
router.post('/login-code/start', authArcjet, authMiddlewareBeforeLoginCode, validateBody(loginCodeStartSchema), startLoginCode)
router.post('/login-code/verify', authArcjet, authMiddlewareBeforeLoginCode, validateBody(loginCodeVerifySchema), verifyLoginCode)

/** Remembered devices, listed and forgotten from Settings → Security. */
router.get('/devices', authMiddleware, getTrustedDevices)
router.delete('/devices', authMiddleware, forgetDevices)
router.delete('/devices/:id', authMiddleware, forgetDevices)

/** Called by the frontend after Google OAuth redirect to sync the session. */
router.post('/google', authArcjet, validateBody(googleAuthSchema), googleAuth)

/** Update the signed-in user's own profile (first and last name). */
router.patch('/profile', authMiddleware, validateBody(updateProfileSchema), updateProfile)

/** Upload or remove the signed-in user's profile photo (PNG/JPG/WebP, up to 2 MB). */
router.post('/profile/avatar', authMiddleware, avatarUpload, uploadAvatar)
router.delete('/profile/avatar', authMiddleware, deleteAvatar)

/** Return the signed-in user's storage usage vs their account quota. */
router.get('/storage', authMiddleware, getUserStorage)

/**
 * Return the signed-in user's current role and verification status, read fresh
 * so an administrator's approval is reflected without a new sign-in.
 */
router.get('/me', authMiddleware, getMe)

/** Submit a faculty verification application (student → pending professor). */
router.get('/application-status', authMiddleware, getApplicationStatus)
router.post('/password', authMiddleware, validateBody(changePasswordSchema), changePassword)
router.delete('/account', authMiddleware, validateBody(deleteAccountSchema), deleteAccount)
router.post('/apply-professor', requireProfessorFeatures, authMiddleware, facultyIdUpload, validateBody(applyProfessorSchema), applyProfessor)

/** Submit a student status application (regular user → pending or auto-approved student). */
router.post('/apply-student', authMiddleware, studyLoadUpload, validateBody(applyStudentSchema), applyStudent)

export default router
