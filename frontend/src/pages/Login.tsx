import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Eye, EyeOff } from 'lucide-react'
import { LogoMark } from '../components/Logo'
import { AuthShell } from '../components/AuthShell'
import { useAuth } from '../hooks/useAuth'
import { api } from '../services/api'
import { AccountConfirmation } from '../components/AccountConfirmation'
import { supabase } from '../lib/supabase'
import { needsMfaChallenge } from '../lib/mfa'
import { MfaChallenge } from '../components/MfaChallenge'
import { LoginCodeChallenge } from '../components/LoginCodeChallenge'
import type { Session } from '@supabase/supabase-js'

type LoginResult = Awaited<ReturnType<typeof api.auth.login>>

function Login(): JSX.Element {
  const navigate = useNavigate()
  const { login, loginWithGoogle } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  // Controls whether the password field renders as text or masked dots.
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  // Set after the password step when the account still needs its authenticator code.
  const [pendingLogin, setPendingLogin] = useState<LoginResult | null>(null)
  // Set when this device is not recognised and the emailed code is still needed.
  const [codeStep, setCodeStep] = useState<{ response: LoginResult; accessToken: string; refreshToken: string; sentTo: string; resendIn: number } | null>(null)
  // Set when the account was created with email but its address is not confirmed yet.
  const [confirmStep, setConfirmStep] = useState<{ email: string; resendIn: number } | null>(null)
  const [confirmedNotice, setConfirmedNotice] = useState('')
  // A message carried from another page, e.g. "Account created" after registering.
  const location = useLocation()
  const notice = confirmedNotice || ((location.state as { notice?: string } | null)?.notice ?? '')

  /**
   * After the password (and any authenticator code): an unrecognised device must enter the
   * emailed code before the dashboard opens; a remembered one goes straight in.
   */
  async function continueSignIn(response: LoginResult, accessToken: string, refreshToken: string): Promise<void> {
    const step = await api.auth.loginCode.start(accessToken)
    if (step.required) {
      setCodeStep({ response, accessToken, refreshToken, sentTo: step.sentTo ?? response.user.email, resendIn: step.resendIn ?? 30 })
      return
    }
    completeLogin(response, accessToken, refreshToken)
  }

  /** Finish signing in with the given session tokens and open the dashboard. */
  function completeLogin(response: LoginResult, accessToken: string, refreshToken: string): void {
    login(
      {
        id: response.user.id,
        email: response.user.email,
        role: response.user.role,
        verificationStatus: response.user.verificationStatus,
        requestedRole: response.user.requestedRole ?? null,
        plan: response.user.plan ?? 'free',
        displayName: response.user.displayName ?? null,
        firstName: response.user.firstName ?? null,
        lastName: response.user.lastName ?? null,
        avatarUrl: response.user.avatarUrl ?? null,
      },
      accessToken,
      refreshToken
    )
    navigate('/dashboard')
  }

  /** The code was accepted: sign in with the upgraded session. */
  function handleMfaVerified(session: Session): void {
    if (!pendingLogin) return
    const response = pendingLogin
    setPendingLogin(null)
    continueSignIn(response, session.access_token, session.refresh_token).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : 'Login failed')
      void supabase.auth.signOut()
    })
  }

  /** The user backed out of the code step: drop the half-finished session. */
  async function handleMfaCancel(): Promise<void> {
    await supabase.auth.signOut()
    setPendingLogin(null)
    setPassword('')
  }

  async function handleGoogleSignIn() {
    setError('')
    setLoading(true)
    try {
      await loginWithGoogle()
      // loginWithGoogle redirects to Google — no further action needed here
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed')
      setLoading(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    if (!email || !email.includes('@')) {
      setError('Please enter a valid email address.')
      return
    }
    if (!password) {
      setError('Please enter your password.')
      return
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.')
      return
    }

    setLoading(true)

    try {
      const response = await api.auth.login(email, password)
      // Give the Supabase client this session so it can check for, and answer, a 2FA challenge.
      await supabase.auth.setSession({
        access_token: response.session.access_token,
        refresh_token: response.session.refresh_token,
      })
      if (await needsMfaChallenge()) {
        setPendingLogin(response)
        return
      }
      await continueSignIn(response, response.session.access_token, response.session.refresh_token)
    } catch (err) {
      const failure = err as Error & { code?: string; data?: { email?: string; resendIn?: number } }
      if (failure.code === 'account_unconfirmed') {
        setConfirmStep({ email: failure.data?.email ?? email, resendIn: failure.data?.resendIn ?? 30 })
        return
      }
      setError(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  function handleEmailChange(event: ChangeEvent<HTMLInputElement>) {
    setEmail(event.target.value)
  }

  function handlePasswordChange(event: ChangeEvent<HTMLInputElement>) {
    setPassword(event.target.value)
  }

  if (confirmStep) {
    return (
      <AuthShell>
        <AccountConfirmation
          email={confirmStep.email}
          resendIn={confirmStep.resendIn}
          onConfirmed={() => { setConfirmStep(null); setConfirmedNotice('Account confirmed. Sign in to continue.') }}
          onCancel={() => setConfirmStep(null)}
        />
      </AuthShell>
    )
  }

  if (codeStep) {
    return (
      <AuthShell>
        <LoginCodeChallenge
          accessToken={codeStep.accessToken}
          sentTo={codeStep.sentTo}
          resendIn={codeStep.resendIn}
          onVerified={() => completeLogin(codeStep.response, codeStep.accessToken, codeStep.refreshToken)}
          onCancel={() => { void supabase.auth.signOut(); setCodeStep(null); setPassword('') }}
        />
      </AuthShell>
    )
  }

  if (pendingLogin) {
    return (
      <AuthShell>
        <MfaChallenge onVerified={handleMfaVerified} onCancel={() => { void handleMfaCancel() }} />
      </AuthShell>
    )
  }

  return (
    <AuthShell>
      {/* Page-level entry — whole card slides up */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        style={{ width: '100%', maxWidth: '360px' }}
      >
        {/* Logo + heading — secondary stagger */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.05 }}
          style={{ textAlign: 'center', marginBottom: '2rem' }}
        >
          <div className="lg:hidden" style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.25rem' }}>
            <LogoMark size={52} title="IntelliDocs" />
          </div>
          <span
            className="font-tech"
            style={{
              display: 'block',
              fontSize: '0.6875rem',
              fontWeight: 700,
              letterSpacing: '0.2em',
              textTransform: 'uppercase',
              color: 'var(--muted-foreground)',
              marginBottom: '0.5rem',
            }}
          >
            Academic Workspace
          </span>
          <h1
            className="font-display"
            style={{
              fontSize: '1.625rem',
              fontWeight: 800,
              letterSpacing: '-0.02em',
              color: 'var(--text-primary)',
              margin: '0 0 0.375rem',
            }}
          >
            Welcome back
          </h1>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', margin: 0 }}>
            Sign in to continue to your documents
          </p>
        </motion.div>

        {/* Card — staggered slightly after logo */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.1 }}
          style={{
            backgroundColor: 'var(--card)',
            borderRadius: '0.375rem',
            padding: '1.75rem',
            // Swiss modernist treatment: crisp 1px architectural border + flat low shadow.
            // Register uses an identical value — keep the two in sync.
            border: '1px solid var(--border-strong)',
            boxShadow: 'rgba(58, 52, 47, 0.06) 0px 4px 16px',
          }}
        >
          {/* Google Sign-In Button */}
          <motion.button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            whileHover={!loading ? { y: -1, boxShadow: '0 4px 12px rgba(0,0,0,0.10)' } : {}}
            whileTap={!loading ? { y: 0 } : {}}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.625rem',
              width: '100%',
              height: '38px',
              borderRadius: '0.5rem',
              border: 'none',
              boxShadow: '0px 0px 0px 1px var(--border-shadow)',
              backgroundColor: 'var(--background)',
              color: 'var(--foreground)',
              fontSize: '0.875rem',
              fontWeight: 500,
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.65 : 1,
              transition: 'opacity 150ms',
              fontFamily: 'inherit',
            }}
          >
            {/* Google logo SVG */}
            <svg width="18" height="18" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
              <path fill="none" d="M0 0h48v48H0z"/>
            </svg>
            Continue with Google
          </motion.button>

          {/* Divider */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', margin: '0.5rem 0' }}>
            <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--border)' }} />
            <span style={{ fontSize: '0.75rem', color: 'var(--muted-foreground)', whiteSpace: 'nowrap' }}>
              or continue with email
            </span>
            <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--border)' }} />
          </div>

          {notice && !error && (
            <p role="status" data-testid="login-notice" className="mb-5 rounded-lg border border-border bg-secondary/60 px-3.5 py-2.5 text-[0.8125rem]">
              {notice}
            </p>
          )}

          {/* Error banner — animated entrance */}
          {error && (
            <motion.div
              key={error}
              initial={{ opacity: 0, y: -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.22 }}
              style={{
                backgroundColor: 'rgba(255,91,79,0.08)',
                border: '1px solid rgba(255,91,79,0.25)',
                borderRadius: '0.5rem',
                padding: '0.625rem 0.875rem',
                marginBottom: '1.25rem',
              }}
            >
              <p style={{ fontSize: '0.8125rem', color: 'var(--destructive)', margin: 0 }}>
                {error}
              </p>
            </motion.div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            {/* Email — stagger delay 1 */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.13 }}
              style={{ marginBottom: '1rem' }}
            >
              <label
                htmlFor="email"
                style={{
                  display: 'block',
                  fontSize: '0.8125rem',
                  fontWeight: 500,
                  color: 'var(--foreground)',
                  marginBottom: '0.4rem',
                }}
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                placeholder="name@company.com"
                value={email}
                onChange={handleEmailChange}
                required
                style={{
                  display: 'block',
                  width: '100%',
                  boxSizing: 'border-box',
                  height: '38px',
                  borderRadius: '0.5rem',
                  border: 'none',
                  boxShadow: '0px 0px 0px 1px var(--border-shadow)',
                  backgroundColor: 'var(--background)',
                  color: 'var(--foreground)',
                  fontSize: '0.875rem',
                  padding: '0 0.75rem',
                  outline: 'none',
                  transition: 'box-shadow 150ms',
                }}
                onFocus={(e) => {
                  e.currentTarget.style.boxShadow =
                    '0 0 0 1.5px var(--ring), 0 0 0 4px color-mix(in srgb, var(--ring) 12%, transparent)'
                }}
                onBlur={(e) => {
                  e.currentTarget.style.boxShadow = '0px 0px 0px 1px var(--border-shadow)'
                }}
              />
            </motion.div>

            {/* Password — stagger delay 2 */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.19 }}
              style={{ marginBottom: '1.25rem' }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '0.4rem',
                }}
              >
                <label
                  htmlFor="password"
                  style={{ fontSize: '0.8125rem', fontWeight: 500, color: 'var(--foreground)' }}
                >
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  style={{ fontSize: '0.8125rem', color: 'var(--primary)', textDecoration: 'none' }}
                >
                  Forgot password?
                </Link>
              </div>
              <div style={{ position: 'relative' }}>
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={password}
                  onChange={handlePasswordChange}
                  required
                  style={{
                    display: 'block',
                    width: '100%',
                    boxSizing: 'border-box',
                    height: '38px',
                    borderRadius: '0.5rem',
                    border: 'none',
                    boxShadow: '0px 0px 0px 1px var(--border-shadow)',
                    backgroundColor: 'var(--background)',
                    color: 'var(--foreground)',
                    fontSize: '0.875rem',
                    // Right padding reserves room for the reveal button so text never
                    // runs underneath it.
                    padding: '0 2.5rem 0 0.75rem',
                    outline: 'none',
                    transition: 'box-shadow 150ms',
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.boxShadow =
                      '0 0 0 1.5px var(--ring), 0 0 0 4px color-mix(in srgb, var(--ring) 12%, transparent)'
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.boxShadow = '0px 0px 0px 1px var(--border-shadow)'
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: '0.375rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '28px',
                    height: '28px',
                    padding: 0,
                    border: 'none',
                    borderRadius: '0.375rem',
                    background: 'transparent',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                  }}
                >
                  {showPassword ? (
                    <EyeOff size={16} strokeWidth={1.75} />
                  ) : (
                    <Eye size={16} strokeWidth={1.75} />
                  )}
                </button>
              </div>
            </motion.div>

            {/* Submit — stagger delay 3 */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.25 }}
            >
              <motion.button
                type="submit"
                disabled={loading}
                whileHover={!loading ? { y: -1, boxShadow: '0 4px 14px rgba(19,81,170,0.4)' } : {}}
                whileTap={!loading ? { y: 0 } : {}}
                style={{
                  display: 'block',
                  width: '100%',
                  height: '42px',
                  borderRadius: '0.625rem',
                  border: 'none',
                  backgroundColor: 'var(--primary)',
                  color: 'var(--primary-foreground)',
                  fontSize: '0.9375rem',
                  fontWeight: 700,
                  cursor: loading ? 'not-allowed' : 'pointer',
                  letterSpacing: '0.01em',
                  boxShadow: '0 2px 8px rgba(19,81,170,0.3)',
                  opacity: loading ? 0.7 : 1,
                  transition: 'opacity 150ms, box-shadow 150ms',
                  fontFamily: 'inherit',
                }}
              >
                {loading ? 'Signing in…' : 'Sign in'}
              </motion.button>
            </motion.div>
          </form>
        </motion.div>

        {/* Footer link — fades in last */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3, delay: 0.35 }}
          style={{
            textAlign: 'center',
            marginTop: '1.25rem',
            fontSize: '0.8125rem',
            color: 'var(--muted-foreground)',
          }}
        >
          Don't have an account?{' '}
          <Link
            to="/register"
            style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'none' }}
          >
            Create one
          </Link>
        </motion.p>
      </motion.div>
    </AuthShell>
  )
}

export default Login
