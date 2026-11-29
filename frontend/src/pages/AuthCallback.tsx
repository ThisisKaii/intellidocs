import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { api } from '../services/api'
import { needsMfaChallenge } from '../lib/mfa'
import { clearGoogleLinking, isGoogleLinking, readCallbackError } from '../lib/googleLink'
import { LoginCodeChallenge } from '../components/LoginCodeChallenge'
import { MfaChallenge } from '../components/MfaChallenge'
import { AuthShell } from '../components/AuthShell'

/**
 * Hand the Google provider token to Express so Google Drive is connected to this account
 * without a second consent screen.
 *
 * Never throws: Drive is a convenience, not part of signing in. Google returns the refresh
 * token only the first time someone grants access, so a returning user simply keeps the
 * connection already stored; a missing token just means Drive is connected from the
 * import dialog instead.
 */
async function linkGoogleDrive(session: Session): Promise<boolean> {
  try {
    if (!session.provider_token) return false
    // No expiry is sent: this Supabase version exposes no provider expiry, and inventing
    // one would be a guess. The server stores "unknown" and the OAuth client refreshes
    // on demand.
    await api.drive.linkProvider(session.provider_token, session.provider_refresh_token ?? undefined)
    return true
  } catch {
    // Intentionally ignored: sign-in must succeed regardless of Drive state.
    return false
  }
}

/**
 * Handles the redirect back from Google OAuth via Supabase.
 * Supabase parses the hash fragment, gets the session, then we sync
 * with the Express backend to get role and verification status.
 */
export default function AuthCallback(): JSX.Element {
  const navigate = useNavigate()
  const { login } = useAuth()
  const [error, setError] = useState<string | null>(null)
  // Set when the Google account has 2FA on and the code has not been entered yet.
  const [awaitingCode, setAwaitingCode] = useState(false)
  // Whether this callback finishes a Settings link rather than a sign-in (kept across the 2FA step).
  const linkingRef = useRef(false)
  // Set when this device is not recognised and the emailed code is still needed.
  const [codeStep, setCodeStep] = useState<{ session: Session; sentTo: string; resendIn: number } | null>(null)

  /** An unrecognised device enters the emailed code first; a remembered one finishes straight away. */
  async function continueSignIn(session: Session, linking: boolean): Promise<void> {
    const step = await api.auth.loginCode.start(session.access_token)
    if (step.required) {
      linkingRef.current = linking
      setCodeStep({ session, sentTo: step.sentTo ?? session.user.email ?? '', resendIn: step.resendIn ?? 30 })
      return
    }
    await finishSignIn(session, linking)
  }

  /**
   * Sync the profile and open the app with the given session: the dashboard after a sign-in,
   * or Settings after linking Google to an existing account.
   */
  async function finishSignIn(session: Session, linking = false): Promise<void> {
    try {
      // Sync with Express backend to create/fetch user profile and get role
      const result = await api.auth.googleSync(session.access_token)

      const driveLinked = await linkGoogleDrive(session)

      login(
        {
          id: result.user.id,
          email: result.user.email,
          displayName: result.user.displayName ?? null,
          firstName: result.user.firstName ?? null,
          lastName: result.user.lastName ?? null,
          avatarUrl: result.user.avatarUrl ?? null,
          role: result.role,
          verificationStatus: result.verificationStatus,
          requestedRole: result.requestedRole ?? null,
          plan: result.plan ?? 'free',
        },
        session.access_token,
        session.refresh_token
      )

      clearGoogleLinking()
      navigate(linking ? `/settings?section=security&linked=${driveLinked ? 'drive' : '1'}` : '/dashboard', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed')
    }
  }

  useEffect(() => {
    async function handleCallback(): Promise<void> {
      const linking = isGoogleLinking()
      // Google or Supabase refused (e.g. that Google account already belongs to another
      // user). The existing session is still valid, so getSession below would succeed and
      // hide the failure; report it instead.
      const oauthError = readCallbackError(window.location)
      if (oauthError) {
        clearGoogleLinking()
        if (linking) {
          const query = new URLSearchParams({ section: 'security', link_error: oauthError.code, link_error_description: oauthError.description })
          navigate(`/settings?${query.toString()}`, { replace: true })
        } else {
          setError(oauthError.description)
        }
        return
      }
      try {
        // Supabase auto-parses the URL hash and sets the session
        const { data, error: sessionError } = await supabase.auth.getSession()
        if (sessionError) throw new Error(sessionError.message)

        const session = data.session
        if (!session) throw new Error('No session returned from OAuth provider.')

        if (await needsMfaChallenge()) {
          linkingRef.current = linking
          setAwaitingCode(true)
          return
        }
        await continueSignIn(session, linking)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Authentication failed')
      }
    }

    void handleCallback()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (codeStep) {
    return (
      <AuthShell>
        <LoginCodeChallenge
          accessToken={codeStep.session.access_token}
          sentTo={codeStep.sentTo}
          resendIn={codeStep.resendIn}
          onVerified={() => { const session = codeStep.session; setCodeStep(null); void finishSignIn(session, linkingRef.current) }}
          onCancel={() => { void supabase.auth.signOut().finally(() => navigate('/login', { replace: true })) }}
        />
      </AuthShell>
    )
  }

  if (awaitingCode) {
    return (
      <AuthShell>
        <MfaChallenge
          onVerified={(session) => {
            setAwaitingCode(false)
            continueSignIn(session, linkingRef.current).catch((err: unknown) => setError(err instanceof Error ? err.message : 'Authentication failed'))
          }}
          onCancel={() => { void supabase.auth.signOut().finally(() => navigate('/login', { replace: true })) }}
        />
      </AuthShell>
    )
  }

  if (error) {
    return (
      <div
        style={{
          display: 'flex',
          minHeight: '100vh',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'var(--background)',
          flexDirection: 'column',
          gap: '1rem',
          padding: '1.5rem',
        }}
      >
        <div
          style={{
            backgroundColor: 'rgba(255,91,79,0.08)',
            border: '1px solid rgba(255,91,79,0.25)',
            borderRadius: '0.75rem',
            padding: '1.25rem 1.5rem',
            maxWidth: '400px',
            width: '100%',
            textAlign: 'center',
          }}
        >
          <p style={{ fontSize: '0.9375rem', fontWeight: 600, color: 'var(--destructive)', margin: '0 0 0.5rem' }}>
            Sign-in Failed
          </p>
          <p style={{ fontSize: '0.8125rem', color: 'var(--muted-foreground)', margin: 0 }}>
            {error}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/login', { replace: true })}
          style={{
            height: '36px',
            padding: '0 1.25rem',
            borderRadius: '0.5rem',
            border: 'none',
            backgroundColor: 'var(--primary)',
            color: 'var(--primary-foreground)',
            fontSize: '0.875rem',
            fontWeight: 500,
            cursor: 'pointer',
            fontFamily: 'inherit',
          }}
        >
          Back to Login
        </button>
      </div>
    )
  }

  return (
    <div
      style={{
        display: 'flex',
        minHeight: '100vh',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'var(--background)',
        flexDirection: 'column',
        gap: '1rem',
      }}
    >
      {/* Spinner */}
      <div
        style={{
          width: '36px',
          height: '36px',
          borderRadius: '50%',
          border: '3px solid var(--border)',
          borderTopColor: 'var(--primary)',
          animation: 'spin 0.7s linear infinite',
        }}
      />
      <p style={{ fontSize: '0.875rem', color: 'var(--muted-foreground)' }}>
        Completing sign-in…
      </p>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
