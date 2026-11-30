import { useEffect, useState, type FormEvent } from 'react'
import { Loader2, MailCheck } from 'lucide-react'
import { api } from '../services/api'
import { setDeviceToken } from '../lib/deviceToken'

interface AccountConfirmationProps {
  /** The address the confirmation code was sent to. */
  email: string
  /** Seconds before another code may be sent. */
  resendIn?: number
  /** Called once the account is confirmed (the caller opens sign-in). */
  onConfirmed: () => void
  /** Called when the user backs out. */
  onCancel: () => void
}

/** Hide most of an address: juan.delacruz@gmail.com → ju***@gmail.com. */
function maskEmail(email: string): string {
  const [name, domain] = email.split('@')
  return domain ? `${name.slice(0, 2)}***@${domain}` : email
}

/**
 * The step after creating an account with email and password: the 6-digit code sent to that
 * address confirms it before the first sign-in. The browser is remembered, so signing in right
 * after does not ask for another code. Google sign-ups never see this.
 */
export function AccountConfirmation({ email, resendIn = 30, onConfirmed, onCancel }: AccountConfirmationProps): JSX.Element {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [wait, setWait] = useState(resendIn)

  useEffect(() => {
    if (wait <= 0) return
    const timer = window.setTimeout(() => setWait((seconds) => seconds - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [wait])

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (code.length !== 6 || busy) return
    setBusy(true)
    setError('')
    try {
      const result = await api.auth.confirmAccount(email, code)
      if (result.deviceToken) setDeviceToken(result.deviceToken)
      onConfirmed()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Confirmation failed')
      setCode('')
    } finally {
      setBusy(false)
    }
  }

  async function handleResend(): Promise<void> {
    setError('')
    setNotice('')
    try {
      const result = await api.auth.resendConfirmation(email)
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
      aria-label="Confirm your email"
      data-testid="account-confirmation"
    >
      <div className="mb-4 flex items-center gap-2">
        <MailCheck className="size-5 text-primary" strokeWidth={1.75} />
        <h1 className="m-0 text-lg font-bold">Confirm your email</h1>
      </div>
      <p className="mb-4 text-sm text-muted-foreground text-pretty">
        Your account is almost ready. Enter the 6-digit code we sent to <span className="font-medium text-foreground">{maskEmail(email)}</span> to confirm it.
      </p>
      <label htmlFor="confirm-code" className="mb-1.5 block text-sm font-medium">Confirmation code</label>
      <input
        id="confirm-code"
        data-testid="confirm-code-input"
        autoFocus
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={code}
        onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setError('') }}
        placeholder="123456"
        className="settings-input h-10 w-full text-center font-mono tracking-[0.4em]"
      />
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
      {notice && !error && <p className="mt-2 text-sm text-muted-foreground">{notice}</p>}
      <button type="submit" disabled={busy || code.length !== 6} className="btn-primary mt-4 flex h-10 w-full items-center justify-center gap-2 disabled:opacity-60">
        {busy && <Loader2 className="size-4 animate-spin" />} Confirm account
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
        Back
      </button>
    </form>
  )
}
