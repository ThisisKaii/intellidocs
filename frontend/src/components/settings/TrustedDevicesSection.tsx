import { useEffect, useState } from 'react'
import { Laptop, Loader2 } from 'lucide-react'
import { api, type TrustedDeviceRecord } from '@/services/api'
import { setDeviceToken } from '@/lib/deviceToken'

/** Format a timestamp as a short date. */
function shortDate(value: string): string {
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

/**
 * Devices that skip the emailed sign-in code. Forgetting one means the next sign-in there asks for
 * a code again.
 */
export function TrustedDevicesSection(): JSX.Element {
  const [devices, setDevices] = useState<TrustedDeviceRecord[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api.auth.devices.list().then(setDevices).catch(() => setDevices([]))
  }, [])

  /** Forget one device, or all of them (which also forgets this browser). */
  async function forget(id?: string): Promise<void> {
    setBusy(true)
    setError('')
    try {
      await api.auth.devices.forget(id)
      if (!id) setDeviceToken(null)
      setDevices((current) => (id ? (current ?? []).filter((device) => device.id !== id) : []))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not forget the device')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-xl border border-border bg-card p-6 shadow-sm" data-testid="trusted-devices">
      <h2 className="mb-1 flex items-center gap-2 text-base font-medium">
        <Laptop className="size-4 text-muted-foreground" strokeWidth={1.75} />
        Remembered devices
      </h2>
      <p className="mb-4 text-xs text-muted-foreground text-pretty">
        Signing in on a new device asks for a code sent to your email. Devices you chose to remember skip it for 30 days.
      </p>
      {devices === null ? (
        <Loader2 className="size-4 animate-spin text-muted-foreground" />
      ) : devices.length === 0 ? (
        <p className="text-sm text-muted-foreground">No remembered devices.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {devices.map((device) => (
            <li key={device.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{device.label}</p>
                <p className="text-xs tabular-nums text-muted-foreground">
                  Last used {shortDate(device.last_used_at)} · remembered until {shortDate(device.expires_at)}
                </p>
              </div>
              <button type="button" disabled={busy} onClick={() => { void forget(device.id) }} className="shrink-0 text-sm text-destructive hover:underline disabled:opacity-50">
                Forget
              </button>
            </li>
          ))}
        </ul>
      )}
      {devices && devices.length > 1 && (
        <button type="button" disabled={busy} onClick={() => { void forget() }} className="mt-3 text-sm text-destructive hover:underline disabled:opacity-50">
          Forget all devices
        </button>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </section>
  )
}
