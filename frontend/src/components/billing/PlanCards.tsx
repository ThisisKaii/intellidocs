import { Check } from 'lucide-react'
import type { Plan } from '@/services/api'
import { cardPerks, PLAN_ORDER, PLANS, priceText } from '@/lib/planFeatures'

interface PlanCardsProps {
  /** The plan the signed-in user has; its card is marked "Current plan". */
  currentPlan?: Plan
  /** Called with the plan whose button was pressed; without it the cards show no buttons. */
  onChoose?: (plan: Plan) => void
  /** Label of the button on a plan other than the current one. */
  chooseLabel?: (plan: Plan) => string
}

/** Free, Basic and Pro side by side, each with its price, 30-day term and main limits. */
export function PlanCards({ currentPlan, onChoose, chooseLabel }: PlanCardsProps): JSX.Element {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3" data-testid="plan-cards">
      {PLAN_ORDER.map((key) => {
        const plan = PLANS[key]
        const current = currentPlan === key
        const featured = key === 'pro'
        return (
          <article
            key={key}
            data-testid={`plan-card-${key}`}
            className={`relative flex flex-col rounded-2xl border bg-card p-5 shadow-sm ${featured ? 'border-primary ring-1 ring-primary/30' : 'border-border'}`}
          >
            {current && (
              <span className="absolute right-4 top-4 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-foreground">Current plan</span>
            )}
            <h3 className="m-0 text-base font-semibold">{plan.name}</h3>
            <p className="mt-2 flex items-baseline gap-1">
              <span className="text-3xl font-semibold tabular-nums">{priceText(key)}</span>
              <span className="text-sm text-muted-foreground">{key === 'free' ? 'forever' : '/ 30 days'}</span>
            </p>
            <p className="mt-2 min-h-[2.5rem] text-sm text-muted-foreground text-pretty">{plan.tagline}</p>
            <ul className="mt-4 flex flex-1 flex-col gap-2">
              {cardPerks(plan).map((perk) => (
                <li key={perk} className="flex gap-2 text-sm">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={2.25} aria-hidden />
                  <span>{perk}</span>
                </li>
              ))}
            </ul>
            {onChoose && (
              <button
                type="button"
                disabled={current || key === 'free'}
                onClick={() => onChoose(key)}
                className={`mt-5 min-h-[44px] w-full justify-center rounded-lg px-4 text-sm font-medium transition-colors disabled:cursor-default disabled:opacity-60 ${featured ? 'btn-primary' : 'border border-border hover:bg-secondary'}`}
              >
                {current ? 'Your plan' : key === 'free' ? 'Included' : chooseLabel ? chooseLabel(key) : `Get ${plan.name}`}
              </button>
            )}
          </article>
        )
      })}
    </div>
  )
}
