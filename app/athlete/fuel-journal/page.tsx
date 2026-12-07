'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, Button, athletePageStyle, athleteFocusStyle } from '@/components/athlete-ui'
import { getZoneInfo } from '@/lib/fuel-score'

interface JournalEntry {
  date: string
  wellness_score: number | null
  sleep_quality: number | null
  energy: number | null
  stress: number | null
  soreness: number | null
  hydration_status: number | null
  hunger: number | null
  notes: string | null
  training_type: string | null
}

export default function FuelJournalPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createClient()
  const [loading, setLoading] = useState(true)
  const [entries, setEntries] = useState<JournalEntry[]>([])
  const [athleteId, setAthleteId] = useState<string | null>(null)
  const [expandedDate, setExpandedDate] = useState<string | null>(null)
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  })

  // Get date from query params if provided
  useEffect(() => {
    const dateParam = searchParams.get('date')
    if (dateParam) {
      setExpandedDate(dateParam)
      // Auto-switch to the correct month for this date
      const [year, month] = dateParam.split('-')
      setSelectedMonth(`${year}-${month}`)
    }
  }, [searchParams])

  useEffect(() => {
    loadJournalEntries()
  }, [])

  // Scroll to and expand entry when entries load and date param is set
  useEffect(() => {
    if (entries.length > 0 && expandedDate) {
      // Find the element and scroll it into view
      const element = document.getElementById(`entry-${expandedDate}`)
      if (element) {
        setTimeout(() => {
          element.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }, 100)
      }
    }
  }, [entries, expandedDate])

  async function loadJournalEntries() {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.push('/login')
        return
      }

      const { data: athlete } = await supabase
        .from('athletes')
        .select('id')
        .eq('profile_id', user.id)
        .single()

      if (!athlete) {
        setLoading(false)
        return
      }

      setAthleteId(athlete.id)

      // Get last 90 days of check-ins
      const ninetyDaysAgo = new Date()
      ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90)

      const { data: checkins } = await supabase
        .from('daily_checkins')
        .select('date, wellness_score, sleep_quality, energy, stress, soreness, hydration_status, hunger, notes, training_type')
        .eq('athlete_id', athlete.id)
        .gte('date', ninetyDaysAgo.toISOString().split('T')[0])
        .order('date', { ascending: false })

      if (checkins) {
        setEntries(checkins)
      }
    } catch (error) {
      console.error('Error loading journal entries:', error)
    } finally {
      setLoading(false)
    }
  }

  function getZoneLabel(score: number | null): string {
    if (score === null) return 'No Data'
    if (score >= 85) return 'Locked In'
    if (score >= 70) return 'On Track'
    if (score >= 50) return 'Dial It In'
    return 'Red Flag'
  }

  function getZoneColor(score: number | null): string {
    if (score === null) return 'bg-slate-100 text-slate-700 border-slate-200'
    if (score >= 85) return 'bg-green-50 text-green-800 border-green-200'
    if (score >= 70) return 'bg-blue-50 text-blue-800 border-blue-200'
    if (score >= 50) return 'bg-amber-50 text-amber-800 border-amber-200'
    return 'bg-red-50 text-red-800 border-red-200'
  }

  function getMetricColor(value: number | null, inverted: boolean = false): string {
    if (value === null) return 'text-slate-700'
    if (inverted) {
      // Low is good (green), high is bad (red)
      if (value <= 3) return 'text-green-800'
      if (value <= 6) return 'text-amber-800'
      return 'text-red-800'
    } else {
      // High is good (green), low is bad (red)
      if (value >= 7) return 'text-green-800'
      if (value >= 5) return 'text-amber-800'
      return 'text-red-800'
    }
  }

  function getMetricEmoji(value: number | null, inverted: boolean = false): string {
    if (value === null) return '—'
    if (inverted) {
      if (value <= 3) return '🟢'
      if (value <= 6) return '🟡'
      return '🔴'
    } else {
      if (value >= 7) return '🟢'
      if (value >= 5) return '🟡'
      return '🔴'
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen min-w-0 bg-[#f6f7fa] text-slate-950" style={athletePageStyle}>
        <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
          <p className="mb-3 text-sm font-extrabold tracking-wide text-purple-600">FUEL DIFFERENT</p>
          <h1 className="mb-6 text-[32px] font-black leading-tight tracking-tight sm:text-5xl">Fuel Journal</h1>
          <Card>
            <CardContent>
              <p role="status" aria-live="polite" className="py-8 text-center font-semibold text-slate-700">Loading your journal...</p>
            </CardContent>
          </Card>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen min-w-0 bg-[#f6f7fa] text-slate-950" style={athletePageStyle}>
      <div className="mx-auto max-w-3xl px-4 py-6 pb-12 sm:px-6 sm:py-10">
        {/* Header */}
        <header className="mb-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className="text-sm font-extrabold tracking-wide text-purple-600">FUEL DIFFERENT</p>
            <button
              type="button"
              onClick={() => router.back()}
              className={`inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-bold text-purple-600 transition-colors hover:bg-purple-600/10 ${athleteFocusStyle}`}
            >
              ← Back
            </button>
          </div>
          <h1 className="mb-3 text-[32px] font-black leading-tight tracking-tight text-slate-950 sm:text-5xl">Fuel Journal</h1>
          <p className="max-w-2xl text-base leading-relaxed text-slate-700">
            Your personal wellness reflections. Track patterns and see how your daily habits impact your Fuel Score.
          </p>
        </header>

        {/* Month Filter */}
        {entries.length > 0 && (() => {
          const months = new Set<string>()
          entries.forEach(entry => {
            const [year, month] = entry.date.split('-')
            months.add(`${year}-${month}`)
          })
          const sortedMonths = Array.from(months).sort().reverse()

          return (
            <nav aria-label="Journal month" className="mb-6 flex flex-wrap gap-2">
              {sortedMonths.map(month => {
                const [year, monthNum] = month.split('-')
                const monthName = new Date(parseInt(year), parseInt(monthNum) - 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
                return (
                  <button
                    key={month}
                    type="button"
                    aria-pressed={selectedMonth === month}
                    onClick={() => setSelectedMonth(month)}
                    className={`min-h-11 rounded-xl border px-4 py-2 text-sm font-bold transition-colors ${athleteFocusStyle} ${
                      selectedMonth === month
                        ? 'border-purple-600 bg-white text-purple-600 ring-1 ring-purple-600'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-purple-600 hover:text-purple-600'
                    }`}
                  >
                    {monthName}
                  </button>
                )
              })}
            </nav>
          )
        })()}

        {/* Entries */}
        {entries.length === 0 ? (
          <Card>
            <CardContent>
              <div className="py-8 text-center sm:py-12">
                <h2 className="mb-3 text-2xl font-extrabold tracking-tight text-slate-950">No journal entries yet.</h2>
                <p className="mx-auto mb-6 max-w-sm text-base leading-relaxed text-slate-700">
                  Start by completing your daily check-in to create your first journal entry.
                </p>
                <Button
                  onClick={() => router.push('/athlete/checkin')}
                  className="w-full sm:w-auto"
                >
                  Start Check-in
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {entries
              .filter(entry => {
                const [year, month] = entry.date.split('-')
                return `${year}-${month}` === selectedMonth
              })
              .map((entry) => {
              const isExpanded = expandedDate === entry.date
              const zoneLabel = getZoneLabel(entry.wellness_score)
              const zoneColor = getZoneColor(entry.wellness_score)
              const dateObj = new Date(entry.date)
              const dateStr = dateObj.toLocaleDateString('en-US', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })

              return (
                <div key={entry.date} id={`entry-${entry.date}`} className="min-w-0 scroll-mt-6">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-controls={`details-${entry.date}`}
                    onClick={() => setExpandedDate(isExpanded ? null : entry.date)}
                    className={`group w-full min-w-0 rounded-2xl text-left ${athleteFocusStyle}`}
                  >
                    <Card className={`transition-colors group-hover:border-purple-600 ${isExpanded ? 'border-purple-600' : ''}`}>
                      <CardContent>
                        <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 flex-1 text-left">
                            <p className="text-lg font-extrabold tracking-tight text-slate-950">{dateStr}</p>
                            <p className="mt-2 break-words text-sm leading-relaxed text-slate-700">
                              {entry.notes && entry.notes.length > 0
                                ? entry.notes.substring(0, 60) + (entry.notes.length > 60 ? '...' : '')
                                : 'No notes'}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                            <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border px-3 py-2 ${zoneColor}`}>
                              <span className="text-3xl font-black leading-none tracking-tight">{entry.wellness_score !== null ? entry.wellness_score : '—'}</span>
                              <span className="text-sm font-bold">{zoneLabel}</span>
                            </div>
                            <span aria-hidden="true" className={`text-sm text-purple-600 transition-transform motion-reduce:transition-none ${isExpanded ? 'rotate-180' : ''}`}>
                              ▼
                            </span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </button>

                  {/* Expanded Details */}
                  {isExpanded && (
                    <div id={`details-${entry.date}`} className="mt-3 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                      {/* Metrics Grid */}
                      <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3">
                        <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3">
                          <p className="mb-2 text-sm font-bold text-slate-700">Sleep Quality</p>
                          <div className="flex flex-wrap items-center gap-2">
                            <span aria-hidden="true" className={`text-base ${getMetricColor(entry.sleep_quality, false)}`}>
                              {getMetricEmoji(entry.sleep_quality, false)}
                            </span>
                            <span className={`text-2xl font-black tracking-tight ${getMetricColor(entry.sleep_quality, false)}`}>
                              {entry.sleep_quality !== null ? `${entry.sleep_quality}/10` : '—'}
                            </span>
                          </div>
                        </div>

                        <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3">
                          <p className="mb-2 text-sm font-bold text-slate-700">Energy</p>
                          <div className="flex flex-wrap items-center gap-2">
                            <span aria-hidden="true" className={`text-base ${getMetricColor(entry.energy, false)}`}>
                              {getMetricEmoji(entry.energy, false)}
                            </span>
                            <span className={`text-2xl font-black tracking-tight ${getMetricColor(entry.energy, false)}`}>
                              {entry.energy !== null ? `${entry.energy}/10` : '—'}
                            </span>
                          </div>
                        </div>

                        <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3">
                          <p className="mb-2 text-sm font-bold text-slate-700">Stress</p>
                          <div className="flex flex-wrap items-center gap-2">
                            <span aria-hidden="true" className={`text-base ${getMetricColor(entry.stress, true)}`}>
                              {getMetricEmoji(entry.stress, true)}
                            </span>
                            <span className={`text-2xl font-black tracking-tight ${getMetricColor(entry.stress, true)}`}>
                              {entry.stress !== null ? `${entry.stress}/10` : '—'}
                            </span>
                          </div>
                        </div>

                        <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3">
                          <p className="mb-2 text-sm font-bold text-slate-700">Soreness</p>
                          <div className="flex flex-wrap items-center gap-2">
                            <span aria-hidden="true" className={`text-base ${getMetricColor(entry.soreness, true)}`}>
                              {getMetricEmoji(entry.soreness, true)}
                            </span>
                            <span className={`text-2xl font-black tracking-tight ${getMetricColor(entry.soreness, true)}`}>
                              {entry.soreness !== null ? `${entry.soreness}/10` : '—'}
                            </span>
                          </div>
                        </div>

                        <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3">
                          <p className="mb-2 text-sm font-bold text-slate-700">Hydration</p>
                          <div className="flex flex-wrap items-center gap-2">
                            <span aria-hidden="true" className={`text-base ${getMetricColor(entry.hydration_status, false)}`}>
                              {getMetricEmoji(entry.hydration_status, false)}
                            </span>
                            <span className={`text-2xl font-black tracking-tight ${getMetricColor(entry.hydration_status, false)}`}>
                              {entry.hydration_status !== null ? `${entry.hydration_status}/10` : '—'}
                            </span>
                          </div>
                        </div>

                        <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3">
                          <p className="mb-2 text-sm font-bold text-slate-700">Hunger</p>
                          <div className="flex flex-wrap items-center gap-2">
                            <span aria-hidden="true" className={`text-base ${getMetricColor(entry.hunger, true)}`}>
                              {getMetricEmoji(entry.hunger, true)}
                            </span>
                            <span className={`text-2xl font-black tracking-tight ${getMetricColor(entry.hunger, true)}`}>
                              {entry.hunger !== null ? `${entry.hunger}/10` : '—'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Training Type */}
                      {entry.training_type && (
                        <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-4">
                          <p className="mb-2 text-sm font-bold text-slate-700">Training Type</p>
                          <p className="break-words text-base font-bold capitalize text-slate-950">{entry.training_type}</p>
                        </div>
                      )}

                      {/* Journal Notes */}
                      {entry.notes && entry.notes.length > 0 && (
                        <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-4">
                          <p className="mb-2 text-sm font-bold text-slate-700">Your Notes</p>
                          <p className="whitespace-pre-wrap break-words text-base leading-relaxed text-slate-800">
                            {entry.notes}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
        
        {/* No entries for selected month */}
        {entries.length > 0 && entries.filter(e => {
          const [year, month] = e.date.split('-')
          return `${year}-${month}` === selectedMonth
        }).length === 0 && (
          <Card>
            <CardContent>
              <div className="text-center py-8">
                <p role="status" className="font-semibold text-slate-700">No entries for this month.</p>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </main>
  )
}
