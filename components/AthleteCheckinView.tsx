'use client'

import Link from 'next/link'
import { ArrowLeft, ArrowRight, BookOpen, CalendarCheck, Check, CircleCheck, Dumbbell, LoaderCircle, RotateCcw } from 'lucide-react'
import { AthleteDashboardBrand } from '@/components/AthleteDashboardNavigation'
import type { CyclePhaseInfo } from '@/lib/cycle-tracker'
import { calculateCheckinScore, getZoneInfo } from '@/lib/fuel-score'
import { getLocalDateString } from '@/lib/utils/date'

export interface CheckinForm {
  bodyWeight: string
  sleep: number
  soreness: number
  energy: number
  hunger: number
  stress: number
  hydration: number
  trainingTypes: string[]
  notes: string
}

export interface CheckinViewProps {
  form: CheckinForm
  userType: 'athlete' | 'member'
  alreadyCheckedIn: boolean
  cycleInfo: CyclePhaseInfo | null
  showCycleSection: boolean
  periodStartedToday: boolean
  loading: boolean
  saved: boolean
  error: string | null
  onUpdate: <K extends keyof CheckinForm>(field: K, value: CheckinForm[K]) => void
  onToggleTraining: (type: string) => void
  onSubmit: () => void
  onPeriodStart: () => Promise<void>
  onPeriodUndo: () => Promise<void>
}

type WellnessField = 'sleep' | 'energy' | 'soreness' | 'hunger' | 'stress' | 'hydration'

const wellnessFields: {
  field: WellnessField
  label: string
  lowLabel: string
  highLabel: string
  invertColors?: boolean
}[] = [
  { field: 'sleep', label: 'How Rested Do You Feel?', lowLabel: 'Barely slept', highLabel: 'Fully recharged' },
  { field: 'energy', label: 'Energy', lowLabel: 'Running on empty', highLabel: 'Ready to go' },
  { field: 'soreness', label: 'Soreness', lowLabel: 'No soreness', highLabel: 'Everything hurts', invertColors: true },
  { field: 'hunger', label: 'Hunger', lowLabel: 'Not hungry', highLabel: 'Starving', invertColors: true },
  { field: 'stress', label: 'Stress', lowLabel: 'Stress-free', highLabel: 'Maxed out', invertColors: true },
  { field: 'hydration', label: 'Hydration', lowLabel: 'Dehydrated', highLabel: 'Well hydrated' },
]

const focusStyle = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2'
const cardStyle = 'min-w-0 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.025)] sm:p-7'
const inputStyle = `w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-950 placeholder:text-slate-500 disabled:cursor-not-allowed disabled:bg-slate-100 ${focusStyle}`

// getZoneInfo is shared with the dashboard; only its presentation changes for white cards.
const lightZoneStyles: Record<string, { text: string; background: string; dot: string }> = {
  'text-green-400': { text: 'text-green-800', background: 'border-green-200 bg-green-50', dot: 'bg-green-700' },
  'text-blue-400': { text: 'text-blue-800', background: 'border-blue-200 bg-blue-50', dot: 'bg-blue-700' },
  'text-amber-400': { text: 'text-amber-900', background: 'border-amber-200 bg-amber-50', dot: 'bg-amber-700' },
  'text-red-400': { text: 'text-red-800', background: 'border-red-200 bg-red-50', dot: 'bg-red-700' },
}

function wellnessBadgeStyle(value: number, invertColors = false) {
  const good = invertColors ? value <= 3 : value >= 7
  const concerning = invertColors ? value >= 7 : value <= 3
  if (good) return 'bg-green-50 text-green-800 ring-green-200'
  if (concerning) return 'bg-red-50 text-red-800 ring-red-200'
  return 'bg-amber-50 text-amber-900 ring-amber-200'
}

/** Controlled view only: fetching, persistence, and navigation after saving belong to the page. */
export default function AthleteCheckinView({
  form, userType, alreadyCheckedIn, cycleInfo, showCycleSection, periodStartedToday,
  loading, saved, error, onUpdate, onToggleTraining, onSubmit, onPeriodStart, onPeriodUndo,
}: CheckinViewProps) {
  const previewScore = calculateCheckinScore({
    sleep: form.sleep,
    energy: form.energy,
    soreness: form.soreness,
    hunger: form.hunger,
    stress: form.stress,
    hydration: form.hydration,
  })
  const zone = getZoneInfo(previewScore)
  const zoneStyle = lightZoneStyles[zone.color]
  const trainingChoices = userType === 'member'
    ? ['gym workout', 'cardio', 'yoga/pilates', 'sports/recreation', 'outdoor activity', 'rest/recovery']
    : ['practice', 'game', 'lift', 'conditioning', 'recovery', 'rest']
  const dateLabel = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

  return (
    <main className="min-h-screen bg-[#f6f7fa] text-slate-950 [color-scheme:light]" style={{ fontFamily: 'var(--font-geist-sans), sans-serif' }}>
      <div className="mx-auto max-w-6xl px-4 pb-10 pt-5 sm:px-7 sm:pb-14 lg:px-9 lg:pt-7">
        <header className="mb-6 sm:mb-8">
          <div className="mb-7 flex min-w-0 flex-wrap items-center justify-between gap-3 sm:mb-9">
            <AthleteDashboardBrand compact />
            <Link href="/athlete/dashboard" aria-label="Back to dashboard" className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-purple-600 ${focusStyle}`}>
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              <span className="sm:hidden">Back</span>
              <span className="hidden sm:inline">Back to dashboard</span>
            </Link>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-800">
                <CalendarCheck aria-hidden="true" className="h-4 w-4 text-purple-600" />
                <time dateTime={getLocalDateString()}>{dateLabel}</time>
              </p>
              <h1 className="text-[32px] font-black leading-tight tracking-tight text-slate-950 sm:text-[40px]">Daily Check-in</h1>
              <p className="mt-2 text-base font-medium leading-relaxed text-slate-950 sm:text-lg">A quick reset for your day.</p>
            </div>
            {(alreadyCheckedIn || saved) && (
              <span className="inline-flex min-h-9 items-center gap-2 rounded-full border border-green-200 bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-800 sm:text-sm">
                <CircleCheck aria-hidden="true" className="h-4 w-4" />Saved today
              </span>
            )}
          </div>
        </header>

        {saved ? (
          <section aria-labelledby="checkin-saved-title" className={`${cardStyle} mx-auto max-w-xl py-10 text-center sm:py-14`}>
            <div role="status">
              <span aria-hidden="true" className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-green-50 text-green-800 ring-1 ring-green-200"><CircleCheck className="h-8 w-8" /></span>
              <h2 id="checkin-saved-title" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Check-in saved!</h2>
              <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-slate-800">Great job staying on top of your health! Keep your streak going.</p>
            </div>
            <Link href="/athlete/dashboard" className={`mt-7 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#AAFF00] px-6 py-3 text-sm font-bold text-black hover:bg-[#9aeb00] ${focusStyle}`}>
              Back to dashboard<ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </section>
        ) : (
          <form onSubmit={event => { event.preventDefault(); if (!loading) onSubmit() }} aria-label="Daily check-in" aria-busy={loading}>
            <fieldset disabled={loading} className="m-0 min-w-0 border-0 p-0">
              <legend className="sr-only">Your daily check-in responses</legend>
              <div className="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <section aria-labelledby="checkin-wellness-title" className={cardStyle}>
                  <h2 id="checkin-wellness-title" className="text-2xl font-extrabold tracking-tight text-purple-600 sm:text-[28px]">How Do You Feel?</h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-800">Check in with yourself, one slider at a time.</p>
                  <div className="mt-6 space-y-5">
                    {wellnessFields.map(({ field, label, lowLabel, highLabel, invertColors }) => {
                      const id = `checkin-${field}`
                      const value = form[field]
                      return (
                        <div key={field}>
                          <div className="flex items-center justify-between gap-3">
                            <label htmlFor={id} className="text-base font-bold text-slate-950">{label}</label>
                            <output htmlFor={id} className={`inline-flex min-w-14 shrink-0 items-center justify-center rounded-lg px-2 py-1 text-sm font-bold tabular-nums ring-1 ring-inset ${wellnessBadgeStyle(value, invertColors)}`}>
                              {value}<span className="ml-0.5 font-medium">/10</span>
                            </output>
                          </div>
                          <input
                            id={id}
                            name={field}
                            type="range"
                            min={1}
                            max={10}
                            step={1}
                            value={value}
                            aria-valuetext={`${value} out of 10`}
                            aria-describedby={`${id}-endpoints`}
                            onChange={event => onUpdate(field, Number(event.target.value))}
                            className={`block h-11 w-full min-w-0 cursor-pointer rounded-lg accent-purple-600 disabled:cursor-not-allowed disabled:opacity-60 ${focusStyle}`}
                          />
                          <div id={`${id}-endpoints`} className="flex justify-between gap-4 text-sm leading-relaxed text-slate-700">
                            <span><span className="sr-only">1: </span>{lowLabel}</span>
                            <span className="text-right"><span className="sr-only">10: </span>{highLabel}</span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  <div className={`mt-7 rounded-2xl border p-4 ${zoneStyle.background}`}>
                    <h3 className="text-base font-bold text-slate-950">Check-in score preview</h3>
                    <div role="status" aria-live="polite" aria-atomic="true" className="mt-2 flex flex-wrap items-center justify-between gap-3">
                      <p className={`text-3xl font-extrabold tracking-tight tabular-nums ${zoneStyle.text}`}>{previewScore}<span className="ml-1 text-sm font-medium text-slate-600">/100</span></p>
                      <p className={`inline-flex items-center gap-2 text-sm font-bold ${zoneStyle.text}`}><span aria-hidden="true" className={`h-2 w-2 rounded-full ${zoneStyle.dot}`} />{zone.label}</p>
                    </div>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-slate-800">Your Fuel Score combines these wellness inputs with your check-in streak. Your coach can use it to support you.</p>
                </section>

                <div className="min-w-0 space-y-5">
                  <section aria-labelledby="checkin-training-title" className={cardStyle}>
                    <div className="flex items-center gap-2.5">
                      <Dumbbell aria-hidden="true" className="h-5 w-5 shrink-0 text-purple-600" />
                      <h2 id="checkin-training-title" className="text-2xl font-extrabold tracking-tight sm:text-[28px]">{userType === 'member' ? 'Activity Today' : 'Training Today'}</h2>
                    </div>
                    <p id="checkin-training-help" className="mt-2 text-sm text-slate-800">Select all that apply</p>
                    <div role="group" aria-labelledby="checkin-training-title" aria-describedby="checkin-training-help" className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
                      {trainingChoices.map(type => {
                        const selected = form.trainingTypes.includes(type)
                        return (
                          <button
                            key={type}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => onToggleTraining(type)}
                            className={`inline-flex min-h-12 min-w-0 items-center justify-center gap-1.5 rounded-xl border px-2 py-3 text-sm font-semibold capitalize transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${focusStyle} ${selected ? 'border-purple-600 bg-purple-600 text-white' : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-purple-600 hover:bg-white'}`}
                          >
                            {selected && <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}<span className="min-w-0 [overflow-wrap:anywhere]">{type}</span>
                          </button>
                        )
                      })}
                    </div>
                  </section>

                  <section aria-labelledby="checkin-body-title" className={cardStyle}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 id="checkin-body-title" className="text-2xl font-extrabold tracking-tight sm:text-[28px]">Body Stats</h2>
                      <span id="checkin-weight-optional" className="text-sm font-medium text-slate-700">Optional</span>
                    </div>
                    <label htmlFor="checkin-body-weight" className="mb-2 mt-4 block text-base font-bold text-slate-950">Weight (lbs)</label>
                    <input
                      id="checkin-body-weight"
                      name="bodyWeight"
                      type="number"
                      step="any"
                      inputMode="decimal"
                      value={form.bodyWeight}
                      onChange={event => onUpdate('bodyWeight', event.target.value)}
                      placeholder="185"
                      aria-describedby="checkin-weight-optional"
                      className={inputStyle}
                    />
                  </section>

                  <section aria-labelledby="checkin-journal-title" className={cardStyle}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <BookOpen aria-hidden="true" className="h-5 w-5 text-purple-600" />
                        <h2 id="checkin-journal-title" className="text-2xl font-extrabold tracking-tight sm:text-[28px]">Fuel Journal</h2>
                      </div>
                      <span id="checkin-journal-optional" className="text-sm font-medium text-slate-700">Optional</span>
                    </div>
                    <label htmlFor="checkin-notes" className="mt-4 block text-base font-bold text-slate-950">Quick thoughts for your journal</label>
                    <p id="checkin-journal-help" className="mb-4 mt-2 text-sm leading-relaxed text-slate-800">Jot down how you&apos;re feeling, how training went, energy levels, or anything else you notice about your body. You&apos;ll look back on these to spot patterns and track your progress.</p>
                    <textarea
                      id="checkin-notes"
                      name="notes"
                      rows={4}
                      value={form.notes}
                      onChange={event => onUpdate('notes', event.target.value)}
                      placeholder="E.g., 'Felt strong in the gym today, good energy. Slept well last night. Legs still sore from yesterday’s session.'"
                      aria-describedby="checkin-journal-optional checkin-journal-help"
                      className={`${inputStyle} block min-h-32 resize-y`}
                    />
                  </section>
                </div>

                {showCycleSection && cycleInfo && (
                  <section aria-labelledby="checkin-cycle-title" className={`${cardStyle} lg:col-span-2`}>
                    <h2 id="checkin-cycle-title" className="text-2xl font-extrabold tracking-tight sm:text-[28px]">Cycle Tracker</h2>
                    <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span aria-hidden="true">{cycleInfo.emoji}</span>
                          <h3 className="text-base font-bold text-slate-950">{cycleInfo.label} Phase</h3>
                          <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-sm font-medium text-slate-800">Day {cycleInfo.dayOfCycle}</span>
                        </div>
                        <p className="text-sm font-medium text-slate-800">{cycleInfo.daysUntilNextPeriod}d until next period</p>
                      </div>
                      <p className="mt-3 text-sm leading-relaxed text-slate-800">{cycleInfo.description}</p>
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      {[
                        { title: 'Nutrition', text: cycleInfo.nutritionTip },
                        { title: 'Recovery', text: cycleInfo.recoveryTip },
                        { title: 'Supplement Insight', text: cycleInfo.supplementTip },
                        { title: 'Training', text: cycleInfo.trainingInsight },
                      ].map(tip => (
                        <div key={tip.title} className="rounded-2xl border border-slate-200 p-4">
                          <h3 className="text-base font-bold text-slate-950">{tip.title}</h3>
                          <p className="mt-2 text-sm leading-relaxed text-slate-800">{tip.text}</p>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => { void onPeriodStart() }}
                        disabled={loading || periodStartedToday}
                        aria-label={periodStartedToday ? 'Period start recorded for today' : 'Mark period as started today'}
                        className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed ${focusStyle} ${periodStartedToday ? 'border-slate-300 bg-slate-100 text-slate-700' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-60'}`}
                      >
                        {periodStartedToday && <Check aria-hidden="true" className="h-4 w-4" />}Period started today
                      </button>
                      {periodStartedToday && (
                        <button type="button" onClick={() => { void onPeriodUndo() }} aria-label="Undo period start recorded today" className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60 ${focusStyle}`}>
                          <RotateCcw aria-hidden="true" className="h-4 w-4" />Undo
                        </button>
                      )}
                    </div>
                    <p role="status" aria-live="polite" className="mt-2 text-sm leading-relaxed text-slate-800">{periodStartedToday ? 'Period start recorded for today. You can undo this if needed.' : ''}</p>
                  </section>
                )}
              </div>

              {error && <div role="alert" className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm leading-relaxed text-red-800">{error}</div>}

              <div className="mt-5 flex flex-col gap-4 rounded-3xl border border-slate-200/90 bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <p className="text-sm font-medium text-slate-950">{alreadyCheckedIn ? 'Update how you’re feeling today.' : 'Save a snapshot of how you’re feeling today.'}</p>
                <button type="submit" disabled={loading} className={`inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-[#AAFF00] px-7 py-3.5 text-base font-bold text-black hover:bg-[#9aeb00] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto ${focusStyle}`}>
                  {loading ? <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin motion-reduce:animate-none" /> : <Check aria-hidden="true" className="h-5 w-5" />}
                  {loading ? 'Saving check-in…' : alreadyCheckedIn ? 'Update Check-in' : 'Save Check-in'}
                </button>
              </div>
            </fieldset>
            <p role="status" aria-live="polite" className="sr-only">{loading ? 'Saving check-in…' : ''}</p>
          </form>
        )}
      </div>
    </main>
  )
}
