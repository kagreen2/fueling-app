export const ADMIN_TABS = ['overview', 'teams', 'users', 'nutrition', 'billing', 'settings'] as const
export type AdminTab = typeof ADMIN_TABS[number]

export function getAdminTab(value: string | null): AdminTab {
  return ADMIN_TABS.includes(value as AdminTab) ? value as AdminTab : 'overview'
}

export function adminTabUrl(currentUrl: string, tab: AdminTab): string {
  const url = new URL(currentUrl, 'https://app.fueldifferent.app')
  if (tab === 'overview') url.searchParams.delete('tab')
  else url.searchParams.set('tab', tab)
  return `${url.pathname}${url.search}${url.hash}`
}

export interface AdminAlert {
  id: string
  type: 'danger' | 'warning' | 'info'
  message: string
  tab?: AdminTab
  scrollTo?: string
}

export function prioritizeAdminAlerts(items: AdminAlert[], dismissed: ReadonlySet<string>): AdminAlert[] {
  const order = { danger: 0, warning: 1, info: 2 }
  // Unresolved critical events must not disappear because of a local dismissal.
  return items.filter(item => item.type === 'danger' || !dismissed.has(item.id))
    .sort((a, b) => order[a.type] - order[b.type])
}

export function visibleAdminAlerts(items: AdminAlert[], expanded: boolean): AdminAlert[] {
  if (expanded) return items
  return [
    ...items.filter(item => item.type === 'danger'),
    ...items.filter(item => item.type !== 'danger').slice(0, 2),
  ]
}
