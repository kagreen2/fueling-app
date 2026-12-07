'use client'

import Link from 'next/link'
import { ArrowRight, CalendarCheck, Droplet, Dumbbell, Flame, MessageCircle, Plus, RefreshCw, UserRound, Wheat } from 'lucide-react'
import { getZoneInfo } from '@/lib/fuel-score'
import { getLocalDateString } from '@/lib/utils/date'
import LightningBolt from '@/components/ui/LightningBolt'
import AthleteDashboardNavigation, { AthleteDashboardBrand } from '@/components/AthleteDashboardNavigation'

export interface DashboardNutritionStats {
  todayCalories: number
  todayProtein: number
  todayCarbs: number
  todayFat: number
  calorieGoal: number
  proteinGoal: number
  carbsGoal: number
  fatGoal: number
}

interface DashboardViewProps {
  fullName: string | null
  stats: DashboardNutritionStats
  todayCheckin: { date: string; wellness_score: number | null } | null
  checkinStreak: number
  summariesLoading: boolean
  refreshing: boolean
  unreadMessageCount: number
  coachAvailable: boolean
  showCheckinReminder: boolean
  onDismissCheckinReminder: () => void
  onRefresh: () => void
  onOpenChat: () => void
  onSignOut: () => Promise<void>
}

const focusStyle = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2'
const cardStyle = 'min-w-0 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.025)] sm:p-5 xl:rounded-[20px] xl:p-6'
// Preserve getZoneInfo's semantic colors. Only the green zone gets the brand-lime ring;
// score text stays dark enough to read clearly against the white card.
const lightZoneStyles: Record<string, { text: string; stroke: string }> = {
  'text-green-400': { text: 'text-green-800', stroke: '#AAFF00' },
  'text-blue-400': { text: 'text-blue-800', stroke: '#2563eb' },
  'text-amber-400': { text: 'text-amber-800', stroke: '#d97706' },
  'text-red-400': { text: 'text-red-800', stroke: '#dc2626' },
}

function rounded(value: number) {
  return Math.round(value).toLocaleString('en-US')
}

/** Presentational home: data, refresh, reminder storage and live chat stay in the page. */
export default function AthleteDashboardView({
  fullName, stats, todayCheckin: loadedTodayCheckin, checkinStreak, summariesLoading, refreshing,
  unreadMessageCount, coachAvailable, showCheckinReminder, onDismissCheckinReminder,
  onRefresh, onOpenChat, onSignOut,
}: DashboardViewProps) {
  // A mounted tab can cross midnight before its focus refresh completes.
  const todayCheckin = loadedTodayCheckin?.date === getLocalDateString() ? loadedTodayCheckin : null
  const score = todayCheckin && typeof todayCheckin.wellness_score === 'number' && Number.isFinite(todayCheckin.wellness_score)
    ? todayCheckin.wellness_score : null
  const zone = score !== null ? getZoneInfo(score) : null
  const zoneStyle = zone ? lightZoneStyles[zone.color] : null
  const macros = [
    { label: 'Calories', value: stats.todayCalories, goal: stats.calorieGoal, unit: 'kcal', icon: Flame, iconColor: 'text-purple-600' },
    { label: 'Protein', value: stats.todayProtein, goal: stats.proteinGoal, unit: 'g', icon: Dumbbell, iconColor: 'text-[#AAFF00]' },
    { label: 'Carbs', value: stats.todayCarbs, goal: stats.carbsGoal, unit: 'g', icon: Wheat, iconColor: 'text-purple-600' },
    { label: 'Fat', value: stats.todayFat, goal: stats.fatGoal, unit: 'g', icon: Droplet, iconColor: 'text-[#AAFF00]' },
  ]
  const journalHref = todayCheckin ? `/athlete/fuel-journal?date=${todayCheckin.date}` : '/athlete/fuel-journal'

  return (
    <>
      <AthleteDashboardNavigation fullName={fullName} unreadMessageCount={unreadMessageCount} coachAvailable={coachAvailable} onOpenChat={onOpenChat} onSignOut={onSignOut} />
      <div className="min-w-0 lg:ml-60 xl:ml-64">
        <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-7 lg:px-9 lg:pt-7" style={{ paddingBottom: 'calc(6rem + env(safe-area-inset-bottom))' }}>
          <header className="mb-5 sm:mb-6">
            <div className="mb-5 flex min-w-0 items-center justify-between gap-3 lg:hidden">
              <AthleteDashboardBrand compact />
              <Link href="/athlete/profile" aria-label="Your profile" className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white font-bold text-slate-900 ${focusStyle}`}>
                {fullName?.charAt(0)?.toUpperCase() || <UserRound aria-hidden="true" className="h-6 w-6" />}
              </Link>
            </div>
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-4">
              <div className="min-w-0">
                <h1 className="text-[32px] font-black leading-[1.04] tracking-[-0.05em] text-slate-950 sm:text-[44px] xl:text-[64px] 2xl:text-[72px]">Fuel Your Next Level</h1>
                <p className="mt-2 text-lg font-medium leading-snug tracking-[-0.02em] text-slate-900 sm:text-[22px] xl:text-2xl">Your wellness and nutrition at a glance</p>
              </div>
              <div className="flex items-center gap-2 xl:pt-1">
                <span className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-base font-semibold text-slate-900"><CalendarCheck aria-hidden="true" className="h-5 w-5" />Today</span>
                <button type="button" onClick={onRefresh} disabled={refreshing} aria-label={refreshing ? 'Refreshing dashboard' : 'Refresh dashboard'} className={`flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:text-purple-600 disabled:opacity-60 ${focusStyle}`}>
                  <RefreshCw aria-hidden="true" className={`h-[22px] w-[22px] ${refreshing ? 'animate-spin' : ''}`} />
                </button>
                <button type="button" onClick={onOpenChat} aria-label={`Coach messages${unreadMessageCount > 0 ? `, ${unreadMessageCount} unread` : ''}`} className={`relative flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:text-purple-600 ${focusStyle}`}>
                  <MessageCircle aria-hidden="true" className="h-[22px] w-[22px]" />
                  {unreadMessageCount > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 rounded-full bg-purple-600 px-1.5 text-[10px] font-bold leading-5 text-white">{unreadMessageCount > 9 ? '9+' : unreadMessageCount}</span>}
                </button>
              </div>
            </div>
            {refreshing && <p role="status" className="mt-2 text-sm text-slate-600">Refreshing your dashboard…</p>}
          </header>

          <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-3">
            <section aria-labelledby="fuel-score-title" className={`${cardStyle} lg:col-span-3`}>
              <h2 id="fuel-score-title" className="text-[22px] font-black leading-tight tracking-[-0.02em] text-purple-600 sm:text-[28px] xl:text-[30px]">YOUR FUEL SCORE</h2>
              <p className="mt-1 text-sm font-medium text-slate-600">Today&apos;s wellness &amp; readiness</p>
              <div className="mt-3 flex flex-col items-center gap-4 sm:mt-2 sm:flex-row sm:justify-evenly sm:gap-6">
                <div className="shrink-0 text-center">
                  <div className="relative mx-auto h-44 w-44 sm:h-52 sm:w-52 xl:h-[216px] xl:w-[216px]">
                    <svg aria-hidden="true" viewBox="0 0 200 200" className="h-full w-full -rotate-90">
                      <circle cx="100" cy="100" r="88" fill="none" stroke="#eef0f4" strokeWidth="14" />
                      {score !== null && zoneStyle && <circle cx="100" cy="100" r="88" fill="none" stroke={zoneStyle.stroke} strokeWidth="14" pathLength="100" strokeDasharray={`${Math.max(0, Math.min(score, 100))} 100`} strokeLinecap="round" />}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      {score !== null ? (
                        <>
                          <span className={`text-[68px] font-black leading-none tracking-[-0.05em] tabular-nums sm:text-[80px] ${zoneStyle?.text}`}>{rounded(score)}</span>
                          <span className="mt-1 text-xl font-medium leading-none text-slate-600 sm:text-2xl">/100</span>
                          <span className="sr-only">Today&apos;s Fuel Score</span>
                        </>
                      ) : (
                        <>
                          <span aria-hidden="true"><LightningBolt className="h-12 w-8" /></span>
                          <span className="mt-2 text-sm font-semibold text-slate-600">{todayCheckin ? (summariesLoading ? 'Score updating' : 'Score unavailable') : 'Not checked in'}</span>
                        </>
                      )}
                    </div>
                  </div>
                  {zone && <p className={`text-xl font-black tracking-tight sm:text-2xl ${zoneStyle?.text}`}>{zone.label}</p>}
                </div>
                <div className="min-w-0 text-center sm:max-w-lg sm:text-left">
                  <h3 className="text-[23px] font-black leading-tight tracking-[-0.035em] text-slate-950 sm:text-[28px] xl:text-[32px]">{todayCheckin ? 'You’re checked in today.' : 'Start with today’s check-in.'}</h3>
                  {todayCheckin ? (
                    <>
                      <div className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-purple-600/50 px-3 py-2 text-base font-bold text-purple-600 sm:text-lg" role={summariesLoading ? 'status' : undefined}>
                        <Flame aria-hidden="true" className="h-[22px] w-[22px]" />
                        {summariesLoading ? 'Loading your streak…' : score === null ? 'Streak unavailable' : `${checkinStreak}-day streak`}
                      </div>
                      {score === null && !summariesLoading && <p role="status" className="mt-3 text-base text-slate-600">Your check-in is saved. Refresh to load your score.</p>}
                      <div className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-1 sm:justify-start">
                        <Link href="/athlete/checkin" className={`inline-flex min-h-11 items-center gap-2 rounded-lg text-base font-bold text-purple-600 hover:underline sm:text-lg ${focusStyle}`}>View check-in<ArrowRight aria-hidden="true" className="h-5 w-5" /></Link>
                        <Link href={journalHref} className={`inline-flex min-h-11 items-center gap-2 rounded-lg text-base font-bold text-purple-600 hover:underline sm:text-lg ${focusStyle}`}>Fuel Journal<ArrowRight aria-hidden="true" className="h-5 w-5" /></Link>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="mt-2 max-w-sm text-base leading-relaxed text-slate-600 sm:text-lg">No score yet today. A quick check-in helps you and your coach see how you&apos;re feeling.</p>
                      <Link href="/athlete/checkin" onClick={showCheckinReminder ? onDismissCheckinReminder : undefined} className={`mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-purple-600 px-5 py-3 text-base font-bold text-white hover:bg-purple-800 ${focusStyle}`}>Complete today&apos;s check-in<ArrowRight aria-hidden="true" className="h-5 w-5 shrink-0" /></Link>
                      {showCheckinReminder && <div className="mt-2 text-sm text-slate-600"><p>Your daily check-in reminder</p><button type="button" onClick={onDismissCheckinReminder} className={`min-h-11 rounded-lg px-2 text-sm underline underline-offset-4 hover:text-slate-950 ${focusStyle}`}>I&apos;ll do it later</button></div>}
                    </>
                  )}
                </div>
              </div>
            </section>

            <section aria-labelledby="nutrition-title" className={`${cardStyle} flex flex-col lg:col-span-2`}>
              <h2 id="nutrition-title" className="text-[22px] font-black leading-tight tracking-[-0.035em] text-slate-950 sm:text-[28px] xl:text-[30px]">Today&apos;s nutrition</h2>
              <dl className="my-4 grid min-w-0 grid-cols-2 gap-x-3 gap-y-4 sm:gap-x-6">
                {macros.map(({ label, value, goal, unit, icon: Icon, iconColor }) => (
                  <div key={label} className="relative min-w-0 sm:pl-10 xl:pl-12">
                    <dt className="flex items-center gap-2 text-base font-bold leading-snug text-slate-900 sm:text-lg">
                      <Icon aria-hidden="true" strokeWidth={2.5} className={`h-6 w-6 shrink-0 sm:absolute sm:left-0 sm:top-1 sm:h-8 sm:w-8 ${iconColor}`} />
                      {label}
                    </dt>
                    <dd className="mt-1 break-words text-[36px] font-black leading-none tracking-[-0.045em] text-purple-600 tabular-nums sm:text-[44px] xl:text-[48px]">{rounded(value)}{unit === 'g' && <span className="text-[0.7em]"> g</span>}</dd>
                    <dd className="mt-1 text-sm font-medium leading-snug text-slate-600 sm:text-base">{goal > 0 && Number.isFinite(goal) ? `of ${rounded(goal)} ${unit}` : 'Target not set'}</dd>
                  </div>
                ))}
              </dl>
              <Link href="/athlete/meals" className={`mt-auto inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#AAFF00] px-4 py-3 text-lg font-extrabold text-slate-950 hover:bg-[#9aeb00] ${focusStyle}`}><Plus aria-hidden="true" className="h-6 w-6" />Log a meal</Link>
            </section>

            <section aria-labelledby="coach-corner-title" className={`${cardStyle} flex flex-col lg:col-span-1`}>
              <h2 id="coach-corner-title" className="text-[22px] font-black leading-tight tracking-[-0.035em] text-slate-950 sm:text-[28px] xl:text-[30px]">Coach&apos;s Corner</h2>
              <div className="my-4 flex flex-1 items-center gap-3 lg:flex-col lg:justify-center lg:gap-3 lg:text-center">
                <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-purple-600/10 text-purple-600 lg:h-16 lg:w-16"><MessageCircle strokeWidth={2.5} className="h-8 w-8 lg:h-9 lg:w-9" /></span>
                <div className="min-w-0">
                  <h3 className="text-xl font-black leading-tight tracking-[-0.03em] text-slate-950 sm:text-[23px]">Keep it simple today.</h3>
                  <p className="mt-2 text-lg font-medium leading-snug tracking-[-0.015em] text-slate-900 sm:text-xl">Plan your meals around your schedule.</p>
                </div>
              </div>
              <Link href="/athlete/meal-assistant" className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-4 py-3 text-lg font-bold text-white hover:bg-purple-800 ${focusStyle}`}>Plan my meals<ArrowRight aria-hidden="true" className="h-5 w-5 shrink-0" /></Link>
              <p className="mt-2 text-center text-sm font-medium text-slate-700">AI meal assistant</p>
            </section>
          </div>
        </div>
      </div>
    </>
  )
}
