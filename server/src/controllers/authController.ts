import os from 'os'
import { Request, Response } from 'express'
import { createClient } from '@supabase/supabase-js'
import 'dotenv/config'
import { updateOwnProfile, registerUser, getOwnNames, getUserStorageSummary, getOwnRoleStatus, createProfessorApplication, createStudentApplication, approveStudentAutomatically, ensureUserProfile, getOwnApplicationStatus, getRequestedRole, getPlanRow, signInWithPassword } from '../models/userModel'
import { VerificationDocumentError, type VerificationDocumentInput } from '../models/verificationDocumentModel'
import { checkStudyLoadNameMatch, resolveApplicantNames } from '../utils/studyLoadMatcher'
import { effectivePlan } from '../utils/plan'
import { resolvePendingShares } from '../models/shareModel'
import * as accountModel from '../models/accountModel'
import type { ChangePasswordBody, DeleteAccountBody, RegisterBody, UpdateProfileBody } from '../../schemas/authSchemas'
import { readAccountNames } from '../utils/accountNames'
import { AuthenticatedRequest } from '../types/express'
import { loginCodeAvailable } from '../skills/sendLoginCode'
import { sendSignupCode } from '../skills/sendSignupCode'

const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_KEY!)

interface AuthBody {
  email: string
  password: string
}

interface GoogleAuthBody {
  accessToken: string
}

/** Register a new user with email and password. New users start on the baseline `user` role. */
export async function register(req: Request, res: Response): Promise<void> {
  try {
    const { email, password, first_name, last_name } = req.body as RegisterBody

    // With email set up, a new account confirms its address with a code before it can sign in.
    const needsConfirmation = loginCodeAvailable()
    const { user, error } = await registerUser(email, password, first_name, last_name, needsConfirmation)

    if (error) {
      res.status(400).json({ error })
      return
    }

    // New users start on the baseline role; academic verification upgrades it.
    if (user) {
      await ensureUserProfile(user.id)

      // Resolve any document shares that were pending on this email.
      await resolvePendingShares(user.id, email)
      // The account exists either way; if the email fails, the confirm screen's Resend tries again.
      if (needsConfirmation) {
        await sendSignupCode(email, user.id, true).catch((err: unknown) => {
          console.error('[register] confirmation email failed:', err instanceof Error ? err.message : err)
        })
      }
    }

    res.status(201).json({
      user,
      confirmationRequired: Boolean(user && needsConfirmation),
      email,
      message: needsConfirmation ? 'Check your email for a confirmation code.' : 'User registered successfully',
    })
  } catch {
    res.status(500).json({ error: 'Registration failed.' })
  }
}

/** Login with email and password. */
export async function login(req: Request, res: Response): Promise<void> {
  try {
    const { email, password } = req.body as AuthBody

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required' })
      return
    }

    // A fresh client: the shared one below must never hold a user's session (see sessionClient).
    const { data, error } = await signInWithPassword(email, password)

    if (error) {
      res.status(400).json({ error: error.message })
      return
    }

    // An email sign-up that has not confirmed its address yet: send a code and ask for it first.
    if (data.user.user_metadata?.account_confirmed === false) {
      const resendIn = loginCodeAvailable() ? await sendSignupCode(email, data.user.id).catch(() => 30) : 0
      if (loginCodeAvailable()) {
        res.status(403).json({ error: 'Confirm your email first. We sent you a code.', code: 'account_unconfirmed', email, resendIn })
        return
      }
    }

    // Fetch the user profile to get role and verification status
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('verification_status, roles(role_name)')
      .eq('user_id', data.user.id)
      .single()

    res.status(200).json({
      user: {
        ...data.user,
        role: (profile?.roles as { role_name?: string } | null)?.role_name ?? 'user',
        verificationStatus: profile?.verification_status ?? 'approved',
        requestedRole: await getRequestedRole(data.user.id),
        plan: effectivePlan(await getPlanRow(data.user.id)),
        ...readAccountNames(data.user.user_metadata),
        avatarUrl: data.user.user_metadata?.avatar_url ?? null,
      },
      session: data.session,
      message: 'Login successful',
    })
  } catch {
    res.status(500).json({ error: 'Login failed.' })
  }
}

/**
 * Called after Google OAuth redirect completes.
 * Receives the Supabase access token, verifies it, upserts the user profile,
 * and returns role + verificationStatus so the frontend can store them.
 */
export async function googleAuth(req: Request, res: Response): Promise<void> {
  try {
    const { accessToken } = req.body as GoogleAuthBody

    if (!accessToken) {
      res.status(400).json({ error: 'Access token is required' })
      return
    }

    // Verify the token and get the user from Supabase
    const { data: userData, error: userError } = await supabase.auth.getUser(accessToken)
    if (userError || !userData.user) {
      res.status(401).json({ error: 'Invalid or expired access token' })
      return
    }

    const user = userData.user

    // Create the profile on first sign-in (baseline role); an existing profile is left as is.
    await ensureUserProfile(user.id)

    // Fetch the final profile (may have been created above or already existed)
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('verification_status, roles(role_name)')
      .eq('user_id', user.id)
      .single()

    res.status(200).json({
      user: {
        id: user.id,
        email: user.email ?? '',
        ...readAccountNames(user.user_metadata),
        avatarUrl: user.user_metadata?.avatar_url ?? null,
      },
      role: (profile?.roles as { role_name?: string } | null)?.role_name ?? 'user',
      verificationStatus: profile?.verification_status ?? 'approved',
      requestedRole: await getRequestedRole(user.id),
      plan: effectivePlan(await getPlanRow(user.id)),
      message: 'Google authentication successful',
    })
  } catch {
    res.status(500).json({ error: 'Google authentication failed.' })
  }
}

/** Update the signed-in user's own profile fields (first and last name). */
export async function updateProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const userId = req.user?.id
    if (!userId) {
      res.status(401).json({ error: '401 Unauthorized: Session required' })
      return
    }

    const body = req.body as UpdateProfileBody
    const saved = await updateOwnProfile(
      userId,
      'first_name' in body ? { firstName: body.first_name, lastName: body.last_name } : { displayName: body.display_name.trim() },
    )
    if (saved === null) {
      res.status(500).json({ error: 'Failed to update profile' })
      return
    }

    res.status(200).json({
      user: {
        id: userId,
        email: req.user?.email ?? '',
        ...saved,
      },
      message: 'Profile updated successfully',
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update profile'
    res.status(400).json({ error: message })
  }
}

/** Change the signed-in user's password (current password required for password accounts). */
export async function changePassword(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const userId = req.user?.id
    if (!userId) {
      res.status(401).json({ error: '401 Unauthorized: Session required' })
      return
    }
    const { currentPassword, newPassword } = req.body as ChangePasswordBody
    const accessToken = req.headers.authorization?.replace('Bearer ', '')
    await accountModel.changePassword(userId, req.user?.email ?? '', currentPassword, newPassword, accessToken)
    res.status(200).json({ message: 'Password updated' })
  } catch (err) {
    const status = (err as { status?: number }).status
    res.status(status ?? 500).json({ error: err instanceof Error ? err.message : 'Failed to change password' })
  }
}

/** Permanently delete the signed-in user's account after they retype their email. */
export async function deleteAccount(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const userId = req.user?.id
    if (!userId) {
      res.status(401).json({ error: '401 Unauthorized: Session required' })
      return
    }
    const { confirmEmail } = req.body as DeleteAccountBody
    await accountModel.deleteAccount(userId, req.user?.email ?? '', confirmEmail)
    res.status(204).send()
  } catch (err) {
    const status = (err as { status?: number }).status
    res.status(status ?? 500).json({ error: err instanceof Error ? err.message : 'Failed to delete the account' })
  }
}

/** Return the signed-in user's storage usage vs their account quota. */
export async function getUserStorage(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const userId = req.user?.id
    if (!userId) {
      res.status(401).json({ error: '401 Unauthorized: Session required' })
      return
    }

    const summary = await getUserStorageSummary(userId)
    if (!summary) {
      res.status(404).json({ error: 'Storage summary unavailable' })
      return
    }

    res.status(200).json(summary)
  } catch {
    res.status(500).json({ error: 'Failed to load storage summary' })
  }
}

interface ApplyProfessorBody {
  college: string
  department: string
  institutionalEmail: string
  facultyId: string
  reason: string
}

interface ApplyStudentBody {
  studentId: string
  college: string
  degreeProgram: string
}

/**
 * Return the signed-in user's current role and verification status.
 *
 * Both are cached in the client from the login response, so an administrator
 * approving an application would not surface in the UI until the next sign-in.
 * The client calls this on focus and while an application is pending, so an
 * approval is reflected within seconds instead of requiring a manual reload.
 */
export async function getMe(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const userId = req.user?.id
    if (!userId) {
      res.status(401).json({ error: '401 Unauthorized: Session required' })
      return
    }

    const [roleStatus, names] = await Promise.all([getOwnRoleStatus(userId), getOwnNames(userId)])
    res.status(200).json({ ...roleStatus, ...names })
  } catch (err) {
    console.error('getMe: role lookup failed:', err instanceof Error ? err.message : err)
    res.status(500).json({ error: 'Failed to load profile' })
  }
}

function uploadedDocumentFrom(file?: Express.Multer.File): VerificationDocumentInput | undefined {
  if (!file) return undefined
  return { buffer: file.buffer, mimetype: file.mimetype, originalname: file.originalname }
}

/**
 * Submit a faculty verification application. The user keeps their current role
 * until an administrator approves the application.
 */
export async function applyProfessor(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const userId = req.user?.id
    if (!userId) {
      res.status(401).json({ error: '401 Unauthorized: Session required' })
      return
    }

    const body = req.body as ApplyProfessorBody
    if (!body.college || !body.department || !body.institutionalEmail || !body.facultyId || !body.reason) {
      res.status(400).json({ error: 'All fields are required' })
      return
    }

    const outcome = await createProfessorApplication(userId, {
      ...body,
      email: req.user?.email ?? null,
      document: uploadedDocumentFrom(req.file),
    })
    if (outcome === 'already') {
      res.status(409).json({ error: 'You already have professor access' })
      return
    }

    res.status(200).json({
      message: 'Professor application submitted successfully. An administrator will review your application.',
      status: 'pending',
    })
  } catch (err) {
    if (err instanceof VerificationDocumentError) {
      res.status(err.status).json({ error: err.message })
      return
    }
    console.error('applyProfessor: unexpected error:', err instanceof Error ? err.message : err)
    res.status(500).json({ error: 'Failed to submit application' })
  }
}

/** The caller's application state (requested role, status, admin decision note). */
export async function getApplicationStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const userId = req.user?.id
    if (!userId) {
      res.status(401).json({ error: '401 Unauthorized: Session required' })
      return
    }
    res.status(200).json(await getOwnApplicationStatus(userId))
  } catch (err) {
    console.error('getApplicationStatus failed:', err instanceof Error ? err.message : err)
    res.status(500).json({ error: 'Failed to load application status' })
  }
}

/** Extract text from an uploaded study load file (PDF via pdf-parse v2, image via Tesseract OCR). */
async function extractStudyLoadText(file: Express.Multer.File): Promise<string> {
  try {
    const isPdf = file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')
    if (isPdf) {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { PDFParse } = require('pdf-parse') as {
        PDFParse: new (opts: { data: Buffer }) => { getText: () => Promise<{ text?: string }>; destroy: () => Promise<void> }
      }
      const parser = new PDFParse({ data: file.buffer })
      try {
        const data = await parser.getText()
        return data?.text ? String(data.text) : ''
      } finally {
        await parser.destroy().catch(() => {})
      }
    }
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Tesseract = require('tesseract.js')
    const { data } = await Tesseract.recognize(file.buffer, 'eng', { cachePath: os.tmpdir() })
    return data?.text ? String(data.text) : ''
  } catch (err) {
    console.warn('Study load text extraction warning:', err instanceof Error ? err.message : err)
    return ''
  }
}

/**
 * Submit a student role-application with optional study load upload.
 * If the study load's extracted name matches the account's static first and last name,
 * the application is automatically approved. Otherwise, it is held for admin review.
 */
export async function applyStudent(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const userId = req.user?.id
    if (!userId) {
      res.status(401).json({ error: '401 Unauthorized: Session required' })
      return
    }

    const { studentId, college, degreeProgram } = req.body as ApplyStudentBody

    if (!studentId || !college || !degreeProgram) {
      res.status(400).json({ error: 'All fields are required' })
      return
    }

    const rawNames = await getOwnNames(userId)
    const { firstName, lastName } = resolveApplicantNames(rawNames)

    let autoApproved = false
    if (req.file) {
      const extractedText = await extractStudyLoadText(req.file)
      if (checkStudyLoadNameMatch(extractedText, firstName, lastName)) {
        autoApproved = true
      }
    }

    if (autoApproved) {
      const outcome = await approveStudentAutomatically(userId, {
        email: req.user?.email ?? null,
        studentId,
        college,
        degreeProgram,
      })
      if (outcome === 'already') {
        res.status(409).json({ error: 'You already have verified student access' })
        return
      }
      res.status(200).json({
        message: 'Study load verified successfully! Your student status has been automatically approved.',
        status: 'approved',
        autoApproved: true,
      })
      return
    }

    const outcome = await createStudentApplication(userId, {
      email: req.user?.email ?? null,
      studentId,
      college,
      degreeProgram,
      document: uploadedDocumentFrom(req.file),
    })
    if (outcome === 'already') {
      res.status(409).json({ error: 'You already have verified student access' })
      return
    }

    res.status(200).json({
      message: req.file
        ? 'Application submitted! The name on your study load could not be automatically confirmed, so it has been submitted for administrator review.'
        : 'Student application submitted successfully. An administrator will review your application.',
      status: 'pending',
      autoApproved: false,
    })
  } catch (err) {
    if (err instanceof VerificationDocumentError) {
      res.status(err.status).json({ error: err.message })
      return
    }
    console.error('applyStudent: unexpected error:', err instanceof Error ? err.message : err)
    res.status(500).json({ error: 'Failed to submit application' })
  }
}
