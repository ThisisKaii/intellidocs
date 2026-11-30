import { z } from 'zod'

/** Validate login and register request bodies. */
export const authBodySchema = z.object({
  email: z.string().trim().email('A valid email is required'),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters long'),
})

const personName = (label: string) =>
  z.string().trim().min(1, `${label} is required`).max(50, `${label} must be at most 50 characters`)

/** Validate a sign-up: email, password and the person's first and last name. */
export const registerSchema = authBodySchema.extend({
  first_name: personName('First name'),
  last_name: personName('Last name'),
})

/** Validate the Google OAuth sync request body. */
export const googleAuthSchema = z.object({
  accessToken: z.string().min(1, 'Access token is required'),
})

/**
 * Validate the profile update request body: first and last name together, or
 * (older clients) a single display name.
 */
export const updateProfileSchema = z.union([
  z.object({ first_name: personName('First name'), last_name: personName('Last name') }),
  z.object({
    display_name: z.string().trim().min(1, 'Display name is required').max(100, 'Display name must be at most 100 characters'),
  }),
])

/** Validate a password change. The current password is checked by the server for password accounts. */
export const changePasswordSchema = z.object({
  currentPassword: z.string().max(200).optional(),
  newPassword: z.string().min(8, 'Password must be at least 8 characters long').max(72, 'Password must be at most 72 characters long'),
})

/** Validate an account deletion request; the user retypes their email to confirm. */
export const deleteAccountSchema = z.object({
  confirmEmail: z.string().trim().min(3).max(320),
})

/** Validate a faculty/professor application request body. */
export const applyProfessorSchema = z.object({
  college: z.string().trim().min(1, 'College is required').max(200),
  department: z.string().trim().min(1, 'Department is required').max(200),
  institutionalEmail: z.string().trim().email('A valid institutional email is required'),
  facultyId: z.string().trim().min(1, 'Faculty ID is required').max(50),
  reason: z.string().trim().min(10, 'Please provide a brief reason (min 10 characters)').max(500),
})

/** Validate a student upgrade application request body. */
export const applyStudentSchema = z.object({
  studentId: z.string().trim().min(1, 'Student ID is required').max(50),
  college: z.string().trim().min(1, 'College is required').max(200),
  degreeProgram: z.string().trim().min(1, 'Degree program is required').max(200),
})

export type AuthBody = z.infer<typeof authBodySchema>
export type RegisterBody = z.infer<typeof registerSchema>
export type GoogleAuthBody = z.infer<typeof googleAuthSchema>
export type ChangePasswordBody = z.infer<typeof changePasswordSchema>
export type DeleteAccountBody = z.infer<typeof deleteAccountSchema>
export type UpdateProfileBody = z.infer<typeof updateProfileSchema>
export type ApplyProfessorBody = z.infer<typeof applyProfessorSchema>
export type ApplyStudentBody = z.infer<typeof applyStudentSchema>
/** Start (or resend) the email-code step of a sign-in. */
export const loginCodeStartSchema = z.object({
  resend: z.boolean().optional(),
})

/** Answer the email-code step of a sign-in. */
export const loginCodeVerifySchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code'),
  rememberDevice: z.boolean().optional(),
})

/** Confirm a new email sign-up with the code it was sent. */
export const confirmAccountSchema = z.object({
  email: z.string().trim().email('A valid email is required'),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code'),
})

/** Send a new sign-up confirmation code. */
export const resendConfirmationSchema = z.object({
  email: z.string().trim().email('A valid email is required'),
})
