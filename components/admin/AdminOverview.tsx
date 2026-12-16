'use client'

import Link from 'next/link'
import { ArrowRight, Building2, CalendarCheck2, ChevronRight, Flag, MessageSquare, Trophy, Users, UsersRound, Utensils } from 'lucide-react'
import type { AdminTab } from '@/lib/admin-workspace'

type Person = { id: string; full_name: string; email: string; role: string }
type Team = { id: string; name: string; sport: string | null; invite_code: string; coach_id: string }
interface Props {
  name: string
  stats: { totalUsers: number; totalAthletes: number; totalCoaches: number; totalTeams: number; loggedToday: number; checkedInToday: number }
  teams: Team[]
  profiles: Person[]
  coaches: Person[]
  admins: Person[]
  teamAthleteMap: Record<string, string[]>
  unassignedCount: number
  activityReady: boolean
  onTabChange: (tab: AdminTab, scrollTo?: string) => void
}

const shortcuts = [
  { href: '/coach/dashboard?view=messages', label: 'Messages', detail: 'Conversations & schedules', icon: MessageSquare },
  { href: '/coach/dashboard?view=leaderboard', label: 'Leaderboards', detail: 'Performance across teams', icon: Trophy },
  { href: '/admin/fuel42', label: 'FUEL 42', detail: 'Participants & scans', icon: Flag },
  { href: '/admin/organizations', label: 'Organizations', detail: 'Branding & management', icon: Building2 },
]

export default function AdminOverview({ name, stats, teams, profiles, coaches, admins, teamAthleteMap, unassignedCount, activityReady, onTabChange }: Props) {
  const firstName = name.trim().split(' ')[0]
  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 text-xs text-slate-700">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</p>
          <h2 className="text-3xl font-black tracking-tight text-purple-600 sm:text-4xl">Your daily overview{firstName ? `, ${firstName}` : ''}</h2>
          <p className="mt-1 text-sm text-slate-700">Your people, teams, and today&apos;s activity in one place.</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-700"><UsersRound className="h-3.5 w-3.5" aria-hidden="true" />All teams</span>
      </div>

      <section aria-label="Admin snapshot" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button type="button" onClick={() => onTabChange('users')} className="group rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-purple-500/50 focus-visible:outline-2 focus-visible:outline-purple-600">
          <span className="flex items-center justify-between text-xs font-medium text-slate-700">Total users<Users className="h-4 w-4" aria-hidden="true" /></span>
          <span className="mt-2 block text-3xl font-black tabular-nums text-purple-600">{stats.totalUsers}</span>
          <span className="mt-1 block text-xs text-slate-700">{stats.totalAthletes} athletes & members</span>
        </button>
        <button type="button" onClick={() => onTabChange('teams')} className="group rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-purple-500/50 focus-visible:outline-2 focus-visible:outline-purple-600">
          <span className="flex items-center justify-between text-xs font-medium text-slate-700">Teams<UsersRound className="h-4 w-4" aria-hidden="true" /></span>
          <span className="mt-2 block text-3xl font-black tabular-nums text-purple-600">{stats.totalTeams}</span>
          <span className={`mt-1 block text-xs ${unassignedCount ? 'text-amber-800' : 'text-slate-700'}`}>{unassignedCount ? `${unassignedCount} athlete${unassignedCount === 1 ? '' : 's'} without a team` : 'Team management & rosters'}</span>
        </button>
        {[
          { label: 'Logged meals today', count: stats.loggedToday, detail: 'Athletes & members', icon: Utensils },
          { label: 'Checked in today', count: stats.checkedInToday, detail: 'Daily wellness check-ins', icon: CalendarCheck2 },
        ].map(({ label, count, detail, icon: Icon }) => (
          <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="flex items-center justify-between gap-2 text-xs font-medium text-slate-700">{label}<Icon className="h-4 w-4 shrink-0" aria-hidden="true" /></p>
            <p className="mt-2 text-3xl font-black tabular-nums text-purple-600">{activityReady ? count : <span aria-label="Activity not yet available" className="text-slate-600">—</span>}<span className="ml-1 text-sm font-normal text-slate-600">/ {stats.totalAthletes}</span></p>
            <p className="mt-1 text-xs text-slate-700">{detail}</p>
          </div>
        ))}
      </section>

      <section aria-labelledby="admin-tools-heading">
        <h3 id="admin-tools-heading" className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-700">Quick access</h3>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {shortcuts.map(({ href, label, detail, icon: Icon }) => (
            <Link key={href} href={href} className="group flex min-w-0 items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-purple-500/50 hover:bg-white focus-visible:outline-2 focus-visible:outline-purple-600">
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-purple-600" aria-hidden="true" />
              <div className="min-w-0"><p className="text-base font-extrabold text-slate-950">{label}</p><p className="mt-1 text-xs leading-relaxed text-slate-700">{detail}</p></div>
              <ArrowRight className="ml-auto hidden h-4 w-4 shrink-0 text-slate-600 group-hover:text-purple-600 sm:block" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="admin-teams-heading">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 id="admin-teams-heading" className="text-lg font-extrabold tracking-tight text-purple-600">Teams at a glance</h3>
          <button type="button" onClick={() => onTabChange('teams')} className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-purple-600 hover:text-purple-600 focus-visible:outline-2 focus-visible:outline-purple-600">Manage teams<ChevronRight className="h-3.5 w-3.5" aria-hidden="true" /></button>
        </div>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {teams.slice(0, 6).map(team => {
            const coach = profiles.find(person => person.id === team.coach_id)
            return (
              <button key={team.id} type="button" onClick={() => onTabChange('teams', `team-${team.id}`)} className="rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-purple-500/50 focus-visible:outline-2 focus-visible:outline-purple-600">
                <div className="flex items-start justify-between gap-3"><h4 className="min-w-0 break-words text-base font-extrabold text-slate-950">{team.name}</h4><ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" /></div>
                <p className="mt-1 text-xs capitalize text-slate-700">{team.sport?.replace(/_/g, ' ') || 'General fitness'}</p>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs"><span className="min-w-0 break-words text-slate-700">{coach?.full_name || 'Coach unassigned'}</span><span className="text-slate-700">{(teamAthleteMap[team.id] || []).length} athlete{(teamAthleteMap[team.id] || []).length === 1 ? '' : 's'}</span></div>
              </button>
            )
          })}
          {teams.length === 0 && <div className="col-span-full rounded-xl border border-dashed border-slate-200 p-6 text-center"><p className="text-sm text-slate-700">No teams yet. Create a team to organize your athletes.</p><button type="button" onClick={() => onTabChange('teams')} className="mt-3 min-h-11 rounded-lg bg-[#AAFF00] px-4 text-base font-extrabold text-slate-950 hover:bg-[#9aeb00]">Manage teams</button></div>}
        </div>
        {teams.length > 6 && <button type="button" onClick={() => onTabChange('teams')} className="mt-3 min-h-11 text-xs font-semibold text-purple-600 hover:text-purple-600">View all {teams.length} teams →</button>}
      </section>

      <section aria-labelledby="admin-staff-heading">
        <h3 id="admin-staff-heading" className="mb-3 text-lg font-extrabold tracking-tight text-purple-600">Staff directory</h3>
        <div className="grid gap-4 md:grid-cols-2">
          {[{ title: 'Coaching staff', people: coaches }, { title: 'Admins', people: admins }].map(({ title, people }) => (
            <div key={title} className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3"><h4 className="text-sm font-semibold text-slate-800">{title}</h4><span className="text-xs tabular-nums text-slate-700">{people.length}</span></div>
              <div className="divide-y divide-slate-200">
                {people.map(person => (
                  <div key={person.id} className="flex min-w-0 items-start gap-3 px-4 py-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-purple-600/15 text-xs font-bold text-purple-600">{person.full_name?.charAt(0).toUpperCase() || '?'}</span>
                    <div className="min-w-0 flex-1"><p className="text-sm font-medium text-slate-950">{person.full_name}</p><p className="truncate text-xs text-slate-700" title={person.email}>{person.email}</p>{title === 'Coaching staff' && <p className="mt-1 text-xs text-slate-600">{teams.filter(team => team.coach_id === person.id).map(team => team.name).join(', ') || 'No teams assigned'}</p>}</div>
                    <span className="shrink-0 rounded-md bg-slate-100 px-2 py-1 text-[10px] capitalize text-slate-700">{person.role.replace('_', ' ')}</span>
                  </div>
                ))}
                {people.length === 0 && <p className="p-4 text-sm text-slate-700">No {title.toLowerCase()} to display.</p>}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
