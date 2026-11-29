import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CreditCard, Sparkles } from 'lucide-react'
import { api, type StorageSummary, type UsageSummary } from '@/services/api'
import { useAuth } from '@/hooks/useAuth'
import { UpgradeModal, formatBillingDate } from '@/components/billing/UpgradeModal'
import { PlanBadge } from '@/components/billing/PlanBadge'
import { ConfirmDialog } from '@/components/settings/ConfirmDialog'
import { PLANS, WEEKLY_LABELS } from '@/lib/planFeatures'

/** Whole days until an ISO date, at least 0. */
function daysUntil(iso: string): number {
  return Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / (24 * 60 * 60 * 1000)))
}

/** One usage line: label, "used / limit" and a bar (no bar when unlimited). */
function UsageBar({ label, used, limit, unit = '' }: { label: string; used: number; limit: number | null; unit?: string }): JSX.Element {
  const ratio = limit ? Math.min(1, used / limit) : 0
  const full = limit !== null && used >= limit
  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span>{label}</span>
        <span className={`tabular-nums ${full ? 'font-medium text-destructive' : 'text-muted-foreground'}`}>
          {used.toLocaleString()}{unit} / {limit === null ? 'Unlimited' : `${limit.toLocaleString()}${unit}`}
        </span>
      </div>
      {limit !== null && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
          <div className={`h-full rounded-full ${full ? 'bg-destructive' : 'bg-primary'}`} style={{ width: `${Math.round(ratio * 100)}%` }} />
        </div>
      )}
    </li>
  )
}

/** Plan & billing: the plan, when it ends, this week's usage against every limit, and plan changes. */
export function BillingSection(): JSX.Element {
  const { refreshRole } = useAuth()
  const [usage, setUsage] = useState<UsageSummary | null>(null)
  const [storage, setStorage] = useState<StorageSummary | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [upgradeOpen, setUpgradeOpen] = useState(false)
  const [renewPlan, setRenewPlan] = useState<'basic' | 'pro' | undefined>(undefined)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [busy, setBusy] = useState(false)

  function load(): void {
    api.billing.usage().then((next) => { setUsage(next); setLoadError(false) }).catch(() => setLoadError(true))
    api.auth.storage().then(setStorage).catch(() => setStorage(null))
  }

  useEffect(load, [])

  async function cancelPlan(): Promise<void> {
    setBusy(true)
    try {
      await api.billing.cancel()
      void refreshRole()
      load()
    } finally {
      setBusy(false)
    }
  }

  const paid = usage && usage.plan !== 'free' ? usage.plan : null
  const resetsIn = usage ? daysUntil(usage.resetsAt) : 0
  const mb = (bytes: number): number => Math.round(bytes / (1024 * 1024))

  return (
    <section className="rounded-xl border border-border bg-card p-6 shadow-sm" data-testid="billing-section">
      <h2 className="mb-4 flex items-center gap-2 text-base font-medium">
        <CreditCard className="size-4 text-muted-foreground" strokeWidth={1.75} />
        Plan &amp; billing
      </h2>

      {loadError && <p className="text-sm text-destructive">Couldn't load your plan. Try again later.</p>}

      {usage && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Current plan:</span>
            <span className="font-medium">IntelliDocs {PLANS[usage.plan].name}</span>
            <PlanBadge plan={usage.plan} />
            <Link to="/plans" className="ml-auto text-sm text-primary hover:underline">Compare plans</Link>
          </div>

          {paid ? (
            <p className="text-sm">
              Runs until <span className="font-medium tabular-nums">{formatBillingDate(usage.expiresAt)}</span>
              <span className="text-muted-foreground"> · {usage.daysLeft} {usage.daysLeft === 1 ? 'day' : 'days'} left, then back to Free unless you renew</span>
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">Free forever. Basic and Pro add room, more suggestions and AI, and more features.</p>
          )}

          <div>
            <h3 className="mb-2 text-sm font-medium">
              This week <span className="font-normal text-muted-foreground">· resets in {resetsIn} {resetsIn === 1 ? 'day' : 'days'}</span>
            </h3>
            <ul className="flex flex-col gap-3" data-testid="usage-bars">
              {usage.weekly.map((item) => (
                <UsageBar key={item.kind} label={WEEKLY_LABELS[item.kind]} used={item.used} limit={item.limit} />
              ))}
            </ul>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-medium">Account</h3>
            <ul className="flex flex-col gap-3">
              <UsageBar label="Documents" used={usage.documents.used} limit={usage.documents.limit} />
              <UsageBar label="Saved presets and styles" used={usage.presets.used} limit={usage.presets.limit} />
              {storage && <UsageBar label="Storage" used={mb(storage.usedBytes)} limit={storage.quotaBytes === null ? null : mb(storage.quotaBytes)} unit=" MB" />}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">
              Up to {usage.limits.collaboratorsPerDocument ?? 'unlimited'} collaborators per document ·{' '}
              {usage.limits.historyDays === null ? 'full version history' : `${usage.limits.historyDays} days of version history`} ·{' '}
              {usage.limits.namedSnapshotsPerDocument ?? 'unlimited'} named snapshots per document
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {paid && (
              <button type="button" disabled={busy} onClick={() => { setRenewPlan(paid); setUpgradeOpen(true) }} className="btn-primary min-h-[44px] px-5">
                Renew {PLANS[paid].name} for 30 days
              </button>
            )}
            {usage.plan !== 'pro' && (
              <button type="button" onClick={() => { setRenewPlan(undefined); setUpgradeOpen(true) }} className={`inline-flex min-h-[44px] items-center gap-2 px-5 active:scale-[0.98] ${paid ? 'rounded-lg border border-border text-sm font-medium hover:bg-secondary' : 'btn-primary'}`}>
                <Sparkles className="size-4" /> Upgrade
              </button>
            )}
            {paid && (
              <button type="button" disabled={busy} onClick={() => setConfirmCancel(true)} className="min-h-[44px] rounded-lg border border-border px-4 text-sm font-medium text-destructive transition-colors hover:bg-destructive/5 disabled:opacity-50">
                Switch to Free
              </button>
            )}
          </div>
        </div>
      )}

      <UpgradeModal open={upgradeOpen} initialPlan={renewPlan} onOpenChange={(open) => { setUpgradeOpen(open); if (!open) load() }} />
      <ConfirmDialog
        open={confirmCancel}
        title="Switch to Free?"
        confirmLabel="Switch to Free"
        destructive
        busy={busy}
        onConfirm={() => { setConfirmCancel(false); void cancelPlan() }}
        onCancel={() => setConfirmCancel(false)}
      >
        Your {paid ? PLANS[paid].name : ''} plan ends now and the Free limits apply straight away. Nothing you made is deleted.
      </ConfirmDialog>
    </section>
  )
}
