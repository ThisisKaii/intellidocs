import { useEffect, useState } from 'react'
import type { PlanLimitDetail } from '@/services/api'
import { UpgradeModal } from './UpgradeModal'

/** Plain-language end of a limit message: "Resets in 3 days." */
function resetNote(resetsAt: string | undefined): string {
  if (!resetsAt) return ''
  const days = Math.max(0, Math.ceil((Date.parse(resetsAt) - Date.now()) / (24 * 60 * 60 * 1000)))
  return ` It resets in ${days} ${days === 1 ? 'day' : 'days'}.`
}

/**
 * Listens for plan limits the server refused an action over (the `plan:limit` event api.ts sends
 * on a 402) and opens the plan chooser with the reason. Mounted once for the whole app.
 */
export function PlanLimitHost(): JSX.Element {
  const [detail, setDetail] = useState<PlanLimitDetail | null>(null)

  useEffect(() => {
    const onLimit = (event: Event): void => setDetail((event as CustomEvent<PlanLimitDetail>).detail)
    window.addEventListener('plan:limit', onLimit)
    return () => window.removeEventListener('plan:limit', onLimit)
  }, [])

  return (
    <UpgradeModal
      open={detail !== null}
      reason={detail ? `${detail.message}${resetNote(detail.resetsAt)} Upgrade for more.` : undefined}
      onOpenChange={(open) => { if (!open) setDetail(null) }}
    />
  )
}
