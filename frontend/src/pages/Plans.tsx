import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import type { Plan } from '@/services/api'
import { PlanCards } from '@/components/billing/PlanCards'
import { UpgradeModal } from '@/components/billing/UpgradeModal'
import { COMPARISON_ROWS, PLAN_ORDER, PLANS } from '@/lib/planFeatures'

/**
 * Plans and pricing: Free, Basic and Pro side by side, then every limit and feature compared.
 * Signed-in users can buy or renew a plan here; visitors are sent to sign up.
 */
export default function Plans(): JSX.Element {
  const { user, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const [checkoutPlan, setCheckoutPlan] = useState<'basic' | 'pro' | undefined>(undefined)
  const current: Plan | undefined = isAuthenticated ? user?.plan ?? 'free' : undefined

  function choose(plan: Plan): void {
    if (plan === 'free') return
    if (!isAuthenticated) {
      navigate('/register')
      return
    }
    setCheckoutPlan(plan)
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-10 flex h-14 items-center border-b border-border bg-background/95 px-4 backdrop-blur sm:px-8">
        <Link to={isAuthenticated ? '/dashboard' : '/'} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> {isAuthenticated ? 'Back to documents' : 'Home'}
        </Link>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-8 sm:py-14">
        <h1 className="text-3xl font-semibold tracking-tight text-balance">Plans and pricing</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground text-pretty">
          Free covers writing, sharing and the smart formatting tools. Basic and Pro raise the limits and add features.
          Paid plans last 30 days and do not renew on their own. Weekly limits start again every 7 days.
        </p>

        <div className="mt-8">
          <PlanCards
            currentPlan={current}
            onChoose={choose}
            chooseLabel={(plan) => (current === plan ? 'Renew' : `Get ${PLANS[plan].name}`)}
          />
        </div>

        <h2 className="mt-14 text-xl font-semibold">Compare every feature</h2>
        <div className="mt-4 overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[560px] border-collapse text-sm" data-testid="plan-comparison">
            <thead>
              <tr className="bg-secondary/60 text-left">
                <th scope="col" className="px-4 py-3 font-medium">Feature</th>
                {PLAN_ORDER.map((plan) => (
                  <th key={plan} scope="col" className="px-4 py-3 font-medium">
                    {PLANS[plan].name}
                    <span className="block text-xs font-normal text-muted-foreground">{plan === 'free' ? '₱0' : `₱${PLANS[plan].pricePhp} / 30 days`}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.label} className="border-t border-border">
                  <th scope="row" className="px-4 py-2.5 text-left font-normal">{row.label}</th>
                  {PLAN_ORDER.map((plan) => (
                    <td key={plan} className={`px-4 py-2.5 tabular-nums ${current === plan ? 'bg-primary/5 font-medium' : ''}`}>{row.value(PLANS[plan])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Verified students also get the thesis presets, and at least 100 MB of storage on every plan. Checkout is a demo: nothing is charged.
        </p>
      </main>

      <UpgradeModal open={checkoutPlan !== undefined} initialPlan={checkoutPlan} onOpenChange={(open) => { if (!open) setCheckoutPlan(undefined) }} />
    </div>
  )
}
