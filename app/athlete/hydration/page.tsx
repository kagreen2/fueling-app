'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button, Card, CardHeader, CardContent, ProgressRing, Input, TextArea, athletePageStyle, athleteFocusStyle } from '@/components/athlete-ui'
import { getLocalDateString } from '@/lib/utils/date'

const URINE_COLORS = [
  { level: 1, color: '#FFF9C4', label: 'Clear' },
  { level: 2, color: '#FFF176', label: 'Pale yellow' },
  { level: 3, color: '#FFEE58', label: 'Light yellow' },
  { level: 4, color: '#FDD835', label: 'Yellow' },
  { level: 5, color: '#F9A825', label: 'Dark yellow' },
  { level: 6, color: '#E65100', label: 'Amber' },
  { level: 7, color: '#BF360C', label: 'Orange' },
  { level: 8, color: '#7B1FA2', label: 'Brown' },
]

export default function HydrationPage() {
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [form, setForm] = useState({
    waterOz: 0,
    electrolyteOz: 0,
    urineColor: 0,
    notes: '',
  })

  useEffect(() => {
    async function loadToday() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data: athlete } = await supabase
        .from('athletes')
        .select('id')
        .eq('profile_id', user.id)
        .single()

      if (!athlete) return

      const today = getLocalDateString()
      const { data } = await supabase
        .from('hydration_logs')
        .select('*')
        .eq('athlete_id', athlete.id)
        .eq('date', today)
        .single()

      if (data) {
        setForm({
          waterOz: data.water_oz || 0,
          electrolyteOz: data.electrolyte_oz || 0,
          urineColor: data.urine_color_self_check || 0,
          notes: data.notes || '',
        })
      }
    }
    loadToday()
  }, [])

  function update(field: string, value: any) {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  function addWater(oz: number) {
    setForm(prev => ({ ...prev, waterOz: Math.max(0, prev.waterOz + oz) }))
  }

  function addElectrolyte(oz: number) {
    setForm(prev => ({ ...prev, electrolyteOz: Math.max(0, prev.electrolyteOz + oz) }))
  }

  const hydrationStatus = () => {
    const oz = form.waterOz
    if (oz >= 100) return { label: 'Excellent', color: 'border-green-200 bg-green-50 text-green-800', emoji: '💧' }
    if (oz >= 80) return { label: 'Good', color: 'border-green-200 bg-green-50 text-green-800', emoji: '💧' }
    if (oz >= 60) return { label: 'Moderate', color: 'border-amber-200 bg-amber-50 text-amber-800', emoji: '⚠️' }
    if (oz >= 40) return { label: 'Low', color: 'border-amber-200 bg-amber-50 text-amber-800', emoji: '⚠️' }
    return { label: 'Critical', color: 'border-red-200 bg-red-50 text-red-800', emoji: '🚨' }
  }

  const status = hydrationStatus()

  async function handleSubmit() {
    setLoading(true)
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

    const today = getLocalDateString()

    const { error: upsertError } = await supabase.from('hydration_logs').upsert({
      athlete_id: athlete.id,
      date: today,
      water_oz: form.waterOz,
      electrolyte_oz: form.electrolyteOz,
      urine_color_self_check: form.urineColor || null,
      notes: form.notes || null,
    }, { onConflict: 'athlete_id,date' })

    if (upsertError) {
      setError('Failed to save hydration log. Please try again.')
      setLoading(false)
      return
    }

    setSaved(true)
    setLoading(false)
    router.push('/athlete/dashboard')
  }

  if (saved) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f6f7fa] px-4 py-8 text-slate-950" style={athletePageStyle}>
        <div role="status" className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-10">
          <div aria-hidden="true" className="mb-5 text-6xl motion-safe:animate-bounce">💧</div>
          <h2 className="text-[32px] font-black leading-tight tracking-tight text-purple-600 sm:text-4xl">Hydration logged!</h2>
          <p className="mt-3 text-base text-slate-700">Great work staying hydrated!</p>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-[#f6f7fa] text-slate-950" style={athletePageStyle}>
      {/* Compact task header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-8">
          <button
            onClick={() => router.push('/athlete/dashboard')}
            className={`mb-4 inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-bold text-purple-600 transition-colors hover:bg-purple-600/10 ${athleteFocusStyle}`}
          >
            <span aria-hidden="true">←</span> Dashboard
          </button>
          <div className="flex min-w-0 flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="mb-2 text-sm font-extrabold tracking-wide text-purple-600">Fuel Different</p>
              <h1 className="text-[32px] font-black leading-tight tracking-tight sm:text-5xl">Hydration</h1>
            </div>
            <p className="text-sm font-medium text-slate-700 sm:pb-1 sm:text-base">
              {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="grid min-w-0 gap-5 md:grid-cols-2 md:items-start sm:gap-6">
          <div className="min-w-0 space-y-5 sm:space-y-6">
            {/* Water Tracker */}
            <Card>
              <CardHeader
                title="Water Intake"
                action={
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-bold ${status.color}`}>
                    <span aria-hidden="true">{status.emoji}</span> {status.label}
                  </span>
                }
              />
              <CardContent>
                <div className="mb-5 flex justify-center" role="img" aria-label={`${form.waterOz} ounces of water logged today. Goal: 100 ounces.`}>
                  <ProgressRing
                    percentage={Math.min((form.waterOz / 100) * 100, 100)}
                    size={184}
                    color="#2563EB"
                    value={form.waterOz}
                    unit="oz"
                    label="Today"
                  />
                </div>

                <p className={`mb-6 rounded-xl border px-3 py-3 text-center text-sm font-semibold ${form.waterOz >= 100 ? 'border-green-200 bg-green-50 text-green-800' : 'border-blue-200 bg-blue-50 text-blue-800'}`}>
                  Goal: 100+ oz <span className="px-1" aria-hidden="true">|</span> {form.waterOz >= 100 ? '✅ Goal reached!' : `${100 - form.waterOz} oz to go`}
                </p>

                <p className="mb-2 text-sm font-bold text-slate-800">Add water</p>
                <div className="mb-4 grid grid-cols-2 gap-2 min-[400px]:grid-cols-4" role="group" aria-label="Add water">
                  {[8, 16, 20, 32].map(oz => (
                    <button
                      key={oz}
                      onClick={() => addWater(oz)}
                      aria-label={`Add ${oz} ounces of water`}
                      className={`min-h-11 rounded-xl border border-purple-600/30 bg-purple-600/5 px-1 py-3 text-sm font-bold text-purple-600 transition-colors hover:bg-purple-600/10 ${athleteFocusStyle}`}
                    >
                      +{oz} oz
                    </button>
                  ))}
                </div>
                <p className="mb-2 text-sm font-bold text-slate-800">Remove water</p>
                <div className="mb-5 grid grid-cols-2 gap-2 min-[400px]:grid-cols-4" role="group" aria-label="Remove water">
                  {[8, 16, 20, 32].map(oz => (
                    <button
                      key={oz}
                      onClick={() => addWater(-oz)}
                      disabled={form.waterOz < oz}
                      aria-label={`Remove ${oz} ounces of water`}
                      className={`min-h-11 rounded-xl border px-1 py-3 text-sm font-bold transition-colors ${athleteFocusStyle} ${
                        form.waterOz >= oz
                          ? 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100'
                          : 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600'
                      }`}
                    >
                      −{oz} oz
                    </button>
                  ))}
                </div>

                <Input
                  id="hydration-water-total"
                  type="number"
                  value={form.waterOz || ''}
                  onChange={e => update('waterOz', parseInt(e.target.value) || 0)}
                  placeholder="Enter total oz"
                  label="Manual Entry (oz)"
                />
              </CardContent>
            </Card>

            {/* Electrolytes */}
            <Card>
              <CardHeader title="Electrolytes" />
              <CardContent>
                <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
                  <span className="text-sm font-bold text-amber-800">Total today</span>
                  <span className="text-4xl font-black tracking-tight text-amber-800">{form.electrolyteOz} <span className="text-base font-semibold">oz</span></span>
                </div>
                <p className="mb-2 text-sm font-bold text-slate-800">Add electrolytes</p>
                <div className="mb-4 grid grid-cols-2 gap-2 min-[400px]:grid-cols-4" role="group" aria-label="Add electrolytes">
                  {[8, 12, 16, 20].map(oz => (
                    <button
                      key={oz}
                      onClick={() => addElectrolyte(oz)}
                      aria-label={`Add ${oz} ounces of electrolytes`}
                      className={`min-h-11 rounded-xl border border-amber-200 bg-amber-50 px-1 py-3 text-sm font-bold text-amber-800 transition-colors hover:bg-amber-100 ${athleteFocusStyle}`}
                    >
                      +{oz} oz
                    </button>
                  ))}
                </div>
                <p className="mb-2 text-sm font-bold text-slate-800">Remove electrolytes</p>
                <div className="grid grid-cols-2 gap-2 min-[400px]:grid-cols-4" role="group" aria-label="Remove electrolytes">
                  {[8, 12, 16, 20].map(oz => (
                    <button
                      key={oz}
                      onClick={() => addElectrolyte(-oz)}
                      disabled={form.electrolyteOz < oz}
                      aria-label={`Remove ${oz} ounces of electrolytes`}
                      className={`min-h-11 rounded-xl border px-1 py-3 text-sm font-bold transition-colors ${athleteFocusStyle} ${
                        form.electrolyteOz >= oz
                          ? 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100'
                          : 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600'
                      }`}
                    >
                      −{oz} oz
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="min-w-0 space-y-5 sm:space-y-6">
            {/* Urine Color Check */}
            <Card>
              <CardHeader title="Urine Color Check" />
              <CardContent>
                <p id="hydration-color-help" className="mb-4 text-base leading-relaxed text-slate-700">
                  Tap the color that matches most closely
                </p>
                <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4" role="group" aria-label="Urine color check" aria-describedby="hydration-color-help">
                  {URINE_COLORS.map(c => (
                    <button
                      key={c.level}
                      onClick={() => update('urineColor', c.level)}
                      aria-pressed={form.urineColor === c.level}
                      aria-label={`Urine color level ${c.level}: ${c.label}`}
                      className={`min-h-11 min-w-0 rounded-xl border-2 bg-white p-2 text-center transition-colors ${athleteFocusStyle} ${
                        form.urineColor === c.level
                          ? 'border-purple-600 bg-purple-600/5'
                          : 'border-slate-200 hover:border-slate-400'
                      }`}
                      title={c.label}
                    >
                      <span aria-hidden="true" className="mb-2 block h-11 rounded-lg border border-slate-900/10" style={{ backgroundColor: c.color }} />
                      <span className="block text-sm font-bold leading-snug text-slate-950">{c.label}</span>
                      <span className={`mt-1 block text-xs font-semibold ${form.urineColor === c.level ? 'text-purple-600' : 'text-slate-600'}`}>
                        {form.urineColor === c.level ? 'Selected' : `Level ${c.level}`}
                      </span>
                    </button>
                  ))}
                </div>
                {form.urineColor === 0 && (
                  <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">No color selected. This check is optional.</p>
                )}
                {form.urineColor > 0 && (
                  <div role="status" className={`rounded-xl border p-3 text-center text-sm font-bold leading-relaxed ${
                    form.urineColor <= 3 ? 'border-green-200 bg-green-50 text-green-800' :
                    form.urineColor <= 5 ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-red-200 bg-red-50 text-red-800'
                  }`}>
                    {form.urineColor <= 2 ? '✅ Well hydrated' :
                     form.urineColor <= 3 ? '✅ Good hydration' :
                     form.urineColor <= 5 ? '⚠️ Drink more water' :
                     '🚨 Significantly dehydrated — drink water now'}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Notes */}
            <Card>
              <CardHeader title="Notes" />
              <CardContent>
                <TextArea
                  id="hydration-notes"
                  label="Practice, weather, or other details (optional)"
                  value={form.notes}
                  onChange={e => update('notes', e.target.value)}
                  placeholder="Hot practice today, sweated a lot..."
                  rows={3}
                />
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Save feedback and action stay in normal document flow */}
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          {error && (
            <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm font-semibold leading-relaxed text-red-800">{error}</p>
            </div>
          )}
          <Button
            onClick={() => { setError(null); handleSubmit(); }}
            isLoading={loading}
            size="lg"
          >
            Save Hydration Log
          </Button>
        </div>
      </div>
    </main>
  )
}
