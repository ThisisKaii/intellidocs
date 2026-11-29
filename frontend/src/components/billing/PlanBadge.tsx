import { Sparkles } from 'lucide-react'
import type { Plan } from '@/services/api'

/** Small "Basic" or "Pro" pill shown next to the account on a paid plan; renders nothing on Free. */
export function PlanBadge({ plan, className = '' }: { plan: Plan | undefined; className?: string }): JSX.Element | null {
  if (plan !== 'pro' && plan !== 'basic') return null
  const pro = plan === 'pro'
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-none shadow-sm ${pro ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white' : 'bg-primary/15 text-primary'} ${className}`}
      aria-label={pro ? 'Pro plan' : 'Basic plan'}
    >
      <Sparkles aria-hidden className="size-3" strokeWidth={2.25} />
      {pro ? 'Pro' : 'Basic'}
    </span>
  )
}
