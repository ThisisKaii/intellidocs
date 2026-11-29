import { useEffect, useState, type FormEvent } from 'react'
import { Loader2, MailCheck } from 'lucide-react'
import { api } from '../services/api'
import { setDeviceToken } from '../lib/deviceToken'

interface LoginCodeChallengeProps {
  /** The access token of the sign-in being verified (not stored yet). */
  accessToken: string
  /** The masked address the code went to, e.g. ju***@gmail.com. */
  sentTo: string
  /** Seconds before another code may be sent. */
  resendIn: number
  /** Called once the code is accepted. */
  onVerified: () => void
  /** Called when the user backs out; the caller signs them out. */
  onCancel: () => void
}

/**
 * The verification step of signing in on a device IntelliDocs does not recognise: a 6-digit code is
 * emailed and must be entered before the dashboard opens. The device can be remembered for 30 days.
 */
export function LoginCodeChallenge({ accessToken, sentTo, resendIn, onVerified, onCancel }: LoginCodeChallengeProps): JSX.Element {
  const [code, setCode] = useState('')
  const [remember, setRemember] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [wait, setWait] = useState(resendIn)

  useEffect(() => {
    if (wait <= 0) return
    const timer = window.setTimeout(() => setWait((seconds) => seconds - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [wait])

  /** Check the code; on success remember the device when asked to. */
  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (code.length !== 6 || busy) return
    setBusy(true)
    setError('')
    try {
      const result = await api.auth.loginCode.verify(accessToken, code, remember)
      if (result.deviceToken) setDeviceToken(result.deviceToken)
      onVerified()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed')
      setCode('')
    } finally {
      setBusy(false)
    }
  }

  /** Email a new code. */
  async function handleResend(): Promise<void> {
    setError('')
    setNotice('')
    try {
      const result = await api.auth.loginCode.start(accessToken, true)
      setWait(result.resendIn ?? 30)
      setNotice('A new code is on its way.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send a new code')
    }
  }

  return (
    <form
      onSubmit={(e) => { void handleSubmit(e) }}
      className="w-full max-w-[360px] rounded-md border border-border bg-card p-7 shadow-sm"
      aria-label="Sign-in verification"
    >
      <div className="mb-4 flex items-center gap-2">
        <MailCheck className="size-5 text-primary" strokeWidth={1.75} />
        <h1 className="m-0 text-lg font-bold">Check your email</h1>
      </div>
      <p className="mb-4 text-sm text-muted-foreground text-pretty">
        We don’t recognise this device. Enter the 6-digit code we sent to <span className="font-medium text-foreground">{sentTo}</span>.
      </p>
      <label htmlFor="login-code" className="mb-1.5 block text-sm font-medium">Sign-in code</label>
      <input
        id="login-code"
        data-testid="login-code-input"
        autoFocus
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={code}
        onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setError('') }}
        placeholder="123456"
        className="settings-input h-10 w-full text-center font-mono tracking-[0.4em]"
      />
      <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-4" />
        Remember this device for 30 days
      </label>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
      {notice && !error && <p className="mt-2 text-sm text-muted-foreground">{notice}</p>}
      <button type="submit" disabled={busy || code.length !== 6} className="btn-primary mt-4 flex h-10 w-full items-center justify-center gap-2 disabled:opacity-60">
        {busy && <Loader2 className="size-4 animate-spin" />} Verify and sign in
      </button>
      <button
        type="button"
        onClick={() => { void handleResend() }}
        disabled={busy || wait > 0}
        className="mt-3 w-full text-sm text-primary hover:underline disabled:text-muted-foreground disabled:no-underline"
      >
        {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
      </button>
      <button type="button" onClick={onCancel} disabled={busy} className="mt-2 w-full text-sm text-muted-foreground hover:text-foreground">
        Use a different account
      </button>
    </form>
  )
}
