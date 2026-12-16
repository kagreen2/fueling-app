'use client'

import Link from 'next/link'
import { CreditCard, LayoutDashboard, LogOut, Settings2, ShieldCheck, Users, UsersRound, Utensils } from 'lucide-react'
import LightningBolt from '@/components/ui/LightningBolt'
import type { AdminTab } from '@/lib/admin-workspace'

interface Props {
  name: string
  role: string
  activeTab: AdminTab
  userCount: number
  teamCount: number
  paymentCount: number
  onTabChange: (tab: AdminTab) => void
  onSignOut: () => void
}

const sections = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'teams', label: 'Teams', icon: UsersRound },
  { key: 'users', label: 'Users', icon: Users },
  { key: 'nutrition', label: 'Nutrition', icon: Utensils },
  { key: 'billing', label: 'Billing', icon: CreditCard },
  { key: 'settings', label: 'Settings', icon: Settings2 },
] as const

export default function AdminNavigation({ name, role, activeTab, userCount, teamCount, paymentCount, onTabChange, onSignOut }: Props) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex items-center justify-between gap-3 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white">
              <LightningBolt className="h-7 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-700">Fuel Different</p>
              <h1 className="text-lg font-black leading-tight tracking-tight text-purple-600 sm:text-xl">Admin Dashboard</h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div className="hidden text-right md:block">
              <p className="max-w-48 truncate text-sm font-medium text-slate-950">{name}</p>
              <p className="flex items-center justify-end gap-1 text-xs text-slate-700"><ShieldCheck className="h-3 w-3" aria-hidden="true" />{role === 'super_admin' ? 'Super Admin' : 'Admin'}</p>
            </div>
            <Link href="/coach/dashboard" className="inline-flex min-h-11 items-center rounded-lg border border-transparent bg-[#AAFF00] px-3 text-xs font-bold text-slate-950 transition-colors hover:border-purple-500/50 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-600 sm:text-sm">Coach View</Link>
            <button type="button" onClick={onSignOut} aria-label="Sign out" title="Sign out" className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-white hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-600"><LogOut className="h-4 w-4" aria-hidden="true" /></button>
          </div>
        </div>
        <nav aria-label="Admin sections" className="-mx-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {sections.map(({ key, label, icon: Icon }) => {
            const selected = activeTab === key
            const count = key === 'users' ? userCount : key === 'teams' ? teamCount : null
            return (
              <button type="button" key={key} onClick={() => onTabChange(key)} aria-current={selected ? 'page' : undefined} aria-controls="admin-section" className={`relative inline-flex min-h-12 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-purple-600 sm:px-4 ${selected ? 'border-purple-600 text-purple-600' : 'border-transparent text-slate-700 hover:bg-white hover:text-slate-950'}`}>
                <Icon className={`h-4 w-4 ${selected ? 'text-purple-600' : ''}`} aria-hidden="true" />
                {label}
                {count !== null && <span className="hidden rounded-md bg-white px-1.5 py-0.5 text-[10px] tabular-nums text-slate-700 sm:inline">{count}</span>}
                {key === 'billing' && paymentCount > 0 && <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-red-800" aria-label={`${paymentCount} past-due payments`}>{paymentCount}</span>}
              </button>
            )
          })}
        </nav>
      </div>
    </header>
  )
}
