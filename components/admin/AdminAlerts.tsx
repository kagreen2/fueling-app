'use client'

import { useState } from 'react'
import { AlertTriangle, ArrowUpRight, Bell, ChevronDown, CreditCard, X } from 'lucide-react'
import { visibleAdminAlerts, type AdminAlert } from '@/lib/admin-workspace'

export default function AdminAlerts({ alerts, onView, onDismiss }: {
  alerts: AdminAlert[]
  onView: (alert: AdminAlert) => void
  onDismiss: (id: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  if (alerts.length === 0) return null
  const visible = visibleAdminAlerts(alerts, expanded)
  const hasMore = visibleAdminAlerts(alerts, false).length < alerts.length
  const payments = alerts.filter(alert => alert.type === 'danger').length

  return (
    <section aria-label="Admin alerts" className="mb-6 overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-950"><Bell className="h-4 w-4 text-slate-700" aria-hidden="true" />Needs attention <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs tabular-nums text-slate-700">{alerts.length}</span></h2>
        {payments > 0 && <p className="text-xs font-medium text-red-800">{payments} past-due payment{payments === 1 ? '' : 's'}</p>}
      </div>
      <div id="admin-alert-items" className="divide-y divide-slate-200">
        {visible.map(alert => {
          const critical = alert.type === 'danger'
          const Icon = critical ? CreditCard : alert.type === 'warning' ? AlertTriangle : Bell
          return (
            <div key={alert.id} className={`flex items-start gap-3 px-4 py-3 ${critical ? 'bg-red-50' : ''}`}>
              <Icon aria-hidden="true" className={`mt-0.5 h-4 w-4 shrink-0 ${critical ? 'text-red-800' : alert.type === 'warning' ? 'text-amber-800' : 'text-slate-700'}`} />
              <p className={`min-w-0 flex-1 break-words text-sm leading-relaxed ${critical ? 'text-red-800' : 'text-slate-700'}`}>{alert.message}</p>
              {alert.tab && <button type="button" onClick={() => onView(alert)} aria-label={`View: ${alert.message}`} className={`inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-purple-600 ${critical ? 'bg-red-100 text-red-800 hover:bg-red-500/25' : 'text-purple-600 hover:bg-purple-500/10'}`}>View <ArrowUpRight className="h-3 w-3" aria-hidden="true" /></button>}
              {!critical && <button type="button" onClick={() => onDismiss(alert.id)} aria-label={`Dismiss: ${alert.message}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-purple-600"><X className="h-3.5 w-3.5" aria-hidden="true" /></button>}
            </div>
          )
        })}
      </div>
      {hasMore && <button type="button" onClick={() => setExpanded(value => !value)} aria-expanded={expanded} aria-controls="admin-alert-items" className="flex min-h-11 w-full items-center justify-center gap-2 border-t border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-purple-600">{expanded ? 'Show fewer alerts' : `Show ${alerts.length - visible.length} more alert${alerts.length - visible.length === 1 ? '' : 's'}`}<ChevronDown aria-hidden="true" className={`h-3.5 w-3.5 transition-transform motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`} /></button>}
    </section>
  )
}
