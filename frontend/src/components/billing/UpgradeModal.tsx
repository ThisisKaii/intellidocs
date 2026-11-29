import { useEffect, useState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { api, type Plan, type SubscriptionStatus } from '@/services/api'
import { useAuth } from '@/hooks/useAuth'
import { burstConfetti } from '@/lib/confetti'
import { PLANS, priceText } from '@/lib/planFeatures'
import { PlanCards } from './PlanCards'

/** How long the simulated payment gateway "processes" before confirming. */
const GATEWAY_DELAY_MS = 1500

type Step = 'choose' | 'checkout' | 'processing' | 'done'

/** Format an ISO date for billing copy, e.g. "December 5, 2026". */
export function formatBillingDate(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
}

interface UpgradeModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Why the dialog opened, e.g. the limit that was reached. */
  reason?: string
  /** Go straight to checkout for this plan. */
  initialPlan?: 'basic' | 'pro'
}

/**
 * Choose Basic or Pro, then a demo checkout (no payment details are collected or sent), a simulated
 * gateway delay, and a confirmation. A paid plan lasts 30 days; buying it again adds 30 days.
 */
export function UpgradeModal({ open, onOpenChange, reason, initialPlan }: UpgradeModalProps): JSX.Element {
  const { user, refreshRole } = useAuth()
  const [step, setStep] = useState<Step>('choose')
  const [chosen, setChosen] = useState<'basic' | 'pro'>('pro')
  const [status, setStatus] = useState<SubscriptionStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const current: Plan = user?.plan ?? 'free'

  useEffect(() => {
    if (!open) return
    setError(null)
    if (initialPlan) {
      setChosen(initialPlan)
      setStep('checkout')
    } else {
      setStep('choose')
    }
  }, [open, initialPlan])

  async function confirmPurchase(): Promise<void> {
    setError(null)
    setStep('processing')
    try {
      const [result] = await Promise.all([
        api.billing.checkout(chosen),
        new Promise((resolve) => window.setTimeout(resolve, GATEWAY_DELAY_MS)),
      ])
      setStatus(result)
      setStep('done')
      burstConfetti()
      void refreshRole()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed')
      setStep('checkout')
    }
  }

  const renewing = current === chosen

  return (
    <Dialog open={open} onOpenChange={(next) => step !== 'processing' && onOpenChange(next)}>
      <DialogContent hideClose={step === 'processing'} aria-busy={step === 'processing'} className={step === 'choose' ? 'max-w-4xl' : undefined}>
        {step === 'choose' && (
          <>
            <DialogTitle>Choose a plan</DialogTitle>
            <DialogDescription className="mt-1">
              {reason ?? 'Paid plans last 30 days. Weekly limits start again every 7 days.'}
            </DialogDescription>
            <div className="mt-5 max-h-[65vh] overflow-y-auto pr-1">
              <PlanCards
                currentPlan={current}
                onChoose={(plan) => { if (plan !== 'free') { setChosen(plan); setStep('checkout') } }}
              />
            </div>
            <p className="mt-4 text-center text-sm">
              <Link to="/plans" onClick={() => onOpenChange(false)} className="text-primary hover:underline">Compare every feature</Link>
            </p>
          </>
        )}

        {(step === 'checkout' || step === 'processing') && (
          <>
            <DialogTitle>Checkout</DialogTitle>
            <DialogDescription className="mt-1">
              IntelliDocs {PLANS[chosen].name} · {priceText(chosen)} for 30 days{renewing ? ' · adds 30 days to your plan' : ''}
            </DialogDescription>
            <dl className="mt-4 flex flex-col gap-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">{PLANS[chosen].name} (30 days)</dt><dd className="tabular-nums">{priceText(chosen)}</dd></div>
              <div className="flex justify-between border-t border-border pt-1.5 font-medium"><dt>Due today</dt><dd className="tabular-nums">{priceText(chosen)}</dd></div>
            </dl>
            <p className="mt-3 text-xs text-muted-foreground">Demo checkout: no payment details are asked for and nothing is charged. The plan does not renew on its own.</p>
            {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setStep('choose')} disabled={step === 'processing'} className="min-h-[44px] rounded-lg border border-border px-4 text-sm font-medium transition-colors hover:bg-secondary disabled:opacity-50">
                Back
              </button>
              <button type="button" onClick={() => { void confirmPurchase() }} disabled={step === 'processing'} className="btn-primary inline-flex min-h-[44px] items-center gap-2 px-5 active:scale-[0.98]">
                {step === 'processing' ? (<><Loader2 className="size-4 animate-spin" /> Processing payment…</>) : renewing ? 'Confirm and renew' : 'Confirm and subscribe'}
              </button>
            </div>
          </>
        )}

        {step === 'done' && (
          <div className="flex flex-col items-center py-2 text-center">
            <span className="inline-flex size-12 items-center justify-center rounded-full bg-green-500/15">
              <Check className="size-6 text-green-600" strokeWidth={2.5} />
            </span>
            <DialogTitle className="mt-4">You're on {PLANS[status?.plan ?? chosen].name}</DialogTitle>
            <DialogDescription className="mt-1">
              Your plan runs until {formatBillingDate(status?.expiresAt ?? null)}, then returns to Free unless you renew it.
            </DialogDescription>
            <button type="button" onClick={() => onOpenChange(false)} className="btn-primary mt-6 min-h-[44px] px-6 active:scale-[0.98]">
              Start writing
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
