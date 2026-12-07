'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { Button, Card, athleteFocusStyle, athletePageStyle } from '@/components/athlete-ui'

interface BodyScan {
  id: string
  athlete_id: string
  entered_by: string | null
  scan_date: string
  weight_lbs: number | null
  skeletal_muscle_mass_lbs: number | null
  body_fat_mass_lbs: number | null
  percent_body_fat: number | null
  fat_free_mass_lbs: number | null
  dry_lean_mass_lbs: number | null
  total_body_water_lbs: number | null
  intracellular_water_lbs: number | null
  extracellular_water_lbs: number | null
  ecw_tbw_ratio: number | null
  bmi: number | null
  bmr_calories: number | null
  visceral_fat_area_cm2: number | null
  inbody_score: number | null
  bone_mass_lbs: number | null
  notes: string | null
  source: string | null
  created_at: string | null
  // Mapped fields for display
  body_fat_percent: number | null
  body_fat_lbs: number | null
  visceral_fat_level: number | null
}

function fmt(val: number | null, decimals = 1): string {
  if (val === null || val === undefined) return '—'
  return Number(val).toFixed(decimals)
}

function delta(
  current: number | null,
  previous: number | null
): { value: string; dir: 'up' | 'down' | 'flat' } | null {
  if (current === null || previous === null) return null
  const diff = Number(current) - Number(previous)
  if (Math.abs(diff) < 0.05) return { value: '0.0', dir: 'flat' }
  return { value: Math.abs(diff).toFixed(1), dir: diff > 0 ? 'up' : 'down' }
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00')
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

// Accent color mapping using Tailwind classes
const ACCENT_CLASSES: Record<string, { border: string; text: string }> = {
  purple: { border: 'border-l-purple-600', text: 'text-purple-600' },
  red: { border: 'border-l-red-700', text: 'text-red-800' },
  green: { border: 'border-l-green-700', text: 'text-green-800' },
  blue: { border: 'border-l-blue-700', text: 'text-blue-800' },
  cyan: { border: 'border-l-cyan-700', text: 'text-cyan-800' },
  slate: { border: 'border-l-slate-500', text: 'text-slate-800' },
}

function MetricCard({
  label, value, unit, change, lowerIsBetter = false, accent = 'purple',
}: {
  label: string; value: string; unit: string
  change: { value: string; dir: 'up' | 'down' | 'flat' } | null
  lowerIsBetter?: boolean; accent?: string
}) {
  const isGood =
    !change || change.dir === 'flat' ? null
    : lowerIsBetter ? change.dir === 'down'
    : change.dir === 'up'
  const accentClasses = ACCENT_CLASSES[accent] || ACCENT_CLASSES.purple

  return (
    <Card className={`relative h-full border-l-4 ${accentClasses.border}`}>
      <p className="mb-3 text-sm font-bold leading-snug text-slate-800">{label}</p>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className={`break-words text-4xl font-black tracking-tight tabular-nums sm:text-5xl ${accentClasses.text}`}>{value}</span>
        {unit && <span className="text-sm font-semibold text-slate-700">{unit}</span>}
      </div>
      {change && change.dir !== 'flat' && (
        <p className={`mt-3 inline-block rounded-lg px-2.5 py-1.5 text-sm font-semibold leading-relaxed ${isGood ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
          {change.dir === 'up' ? '▲' : '▼'} {change.value} {unit} from last scan
        </p>
      )}
      {change && change.dir === 'flat' && (
        <p className="mt-3 text-sm font-medium text-slate-700">No change</p>
      )}
    </Card>
  )
}

function TrendBar({ scans, field, label, color }: { scans: BodyScan[]; field: keyof BodyScan; label: string; color: string }) {
  const values = scans.map((s) => Number(s[field])).filter((v) => !isNaN(v) && v > 0)
  if (values.length < 2) return null
  const min = Math.min(...values)
  const max = Math.max(...values)
  const range = max - min || 1

  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <p className="mb-4 text-sm font-bold text-slate-800">{label}</p>
      <div
        role="img"
        aria-label={`${label}, oldest to newest: ${values.map((v) => v.toFixed(1)).join(', ')}`}
        className="flex h-12 items-end gap-1 border-b border-slate-300"
      >
        {values.map((v, i) => (
          <div
            key={i}
            title={`${v.toFixed(1)}`}
            className="flex-1 rounded-t transition-all"
            style={{
              height: `${Math.max(4, ((v - min) / range) * 44 + 4)}px`,
              background: i === values.length - 1 ? color : `${color}44`,
            }}
          />
        ))}
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-start gap-2 text-xs leading-relaxed text-slate-700">
        <span>{formatDate(scans[0].scan_date)}</span>
        <span className="font-extrabold tabular-nums text-slate-950"><span className="sr-only">Latest value: </span>{values[values.length - 1].toFixed(1)}</span>
        <span className="text-right">{formatDate(scans[scans.length - 1].scan_date)}</span>
      </div>
    </div>
  )
}

function ScanRow({ scan, prev, isLatest }: { scan: BodyScan; prev: BodyScan | null; isLatest: boolean }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className={`mb-3 min-w-0 rounded-2xl border bg-white transition-colors ${
      isLatest
        ? 'border-purple-600/40'
        : 'border-slate-200'
    }`}>
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        aria-controls={`scan-details-${scan.id}`}
        className={`flex min-h-11 w-full flex-col items-start justify-between gap-4 rounded-2xl p-4 text-left transition-colors hover:bg-slate-50 sm:flex-row sm:items-center sm:p-5 ${athleteFocusStyle}`}
      >
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="sr-only">{expanded ? 'Collapse' : 'Expand'} scan details for </span>
          {isLatest && (
            <span className="rounded-full bg-purple-600/10 px-2.5 py-1 text-xs font-bold text-purple-600">
              Latest
            </span>
          )}
          <span className="text-base font-extrabold text-slate-950">{formatDate(scan.scan_date)}</span>
          {scan.source && (
            <span className="break-all rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{scan.source}</span>
          )}
        </span>
        <span className="flex w-full flex-wrap items-center gap-5 sm:w-auto sm:shrink-0">
          {scan.inbody_score !== null && (
            <span>
              <span className="block text-xs font-semibold text-slate-700">Score</span>
              <span className="block text-2xl font-black text-purple-600 tabular-nums">{scan.inbody_score}</span>
            </span>
          )}
          {scan.weight_lbs !== null && (
            <span>
              <span className="block text-xs font-semibold text-slate-700">Weight</span>
              <span className="block text-2xl font-black text-slate-950 tabular-nums">
                {fmt(scan.weight_lbs)} <span className="text-sm font-semibold text-slate-700">lbs</span>
              </span>
            </span>
          )}
          <span aria-hidden="true" className={`ml-auto text-xl font-bold text-purple-600 transition-transform duration-200 motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`}>
            ↓
          </span>
        </span>
      </button>

      {expanded && (
        <div id={`scan-details-${scan.id}`} className="border-t border-slate-200 px-4 pb-4 sm:px-5 sm:pb-5">
          <div className="mt-4 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 md:grid-cols-3">
            {[
              { label: 'Body Fat %', value: fmt(scan.body_fat_percent), unit: '%', change: delta(scan.body_fat_percent, prev?.body_fat_percent ?? null), lowerIsBetter: true, accent: 'red' },
              { label: 'Muscle Mass', value: fmt(scan.skeletal_muscle_mass_lbs), unit: 'lbs', change: delta(scan.skeletal_muscle_mass_lbs, prev?.skeletal_muscle_mass_lbs ?? null), accent: 'green' },
              { label: 'Body Fat', value: fmt(scan.body_fat_lbs), unit: 'lbs', change: delta(scan.body_fat_lbs, prev?.body_fat_lbs ?? null), lowerIsBetter: true, accent: 'red' },
              { label: 'Fat-Free Mass', value: fmt(scan.fat_free_mass_lbs), unit: 'lbs', change: delta(scan.fat_free_mass_lbs, prev?.fat_free_mass_lbs ?? null), accent: 'blue' },
              { label: 'BMR', value: fmt(scan.bmr_calories, 0), unit: 'kcal', change: null, accent: 'purple' },
              { label: 'BMI', value: fmt(scan.bmi), unit: '', change: delta(scan.bmi, prev?.bmi ?? null), lowerIsBetter: true, accent: 'slate' },
              { label: 'Total Body Water', value: fmt(scan.total_body_water_lbs), unit: 'lbs', change: null, accent: 'cyan' },
              { label: 'ECW/TBW Ratio', value: fmt(scan.ecw_tbw_ratio, 3), unit: '', change: null, accent: 'cyan' },
              { label: 'Visceral Fat', value: scan.visceral_fat_level?.toString() ?? '—', unit: '', change: delta(scan.visceral_fat_level, prev?.visceral_fat_level ?? null), lowerIsBetter: true, accent: 'red' },
              { label: 'Bone Mass', value: fmt(scan.bone_mass_lbs), unit: 'lbs', change: null, accent: 'slate' },
            ].map((s) => <MetricCard key={s.label} {...s} />)}
          </div>
          {scan.notes && (
            <div className="mt-4 rounded-xl border border-purple-600/20 bg-purple-600/5 p-4">
              <p className="mb-2 text-sm font-extrabold text-purple-600">Coach Notes</p>
              <p className="break-words text-base leading-relaxed text-slate-800">{scan.notes}</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function ProgressPage() {
  const supabase = createClient()
  const router = useRouter()
  const [scans, setScans] = useState<BodyScan[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [athleteName, setAthleteName] = useState('')

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }

      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, first_name')
        .eq('id', user.id)
        .single()
      if (profile) setAthleteName((profile as any).first_name || (profile as any).full_name || '')

      // Look up athlete record to get the correct athlete_id
      const { data: athlete } = await supabase.from('athletes').select('id').eq('profile_id', user.id).single()
      const athleteId = athlete?.id || user.id  // fallback to user.id if no athlete record

      const { data, error } = await supabase
        .from('biometric_scans')
        .select('*')
        .eq('athlete_id', athleteId)
        .order('scan_date', { ascending: true })

      if (error) { setError(error.message); setLoading(false); return }
      // Map biometric_scans columns to the display interface
      const mapped = (data || []).map((scan: any) => ({
        ...scan,
        body_fat_percent: scan.percent_body_fat ?? scan.body_fat_percent ?? null,
        body_fat_lbs: scan.body_fat_mass_lbs ?? scan.body_fat_lbs ?? null,
        visceral_fat_level: scan.visceral_fat_area_cm2 ?? scan.visceral_fat_level ?? null,
      }))
      setScans(mapped)
      setLoading(false)
    }
    load()
  }, [])

  const latest = scans[scans.length - 1] ?? null
  const previous = scans[scans.length - 2] ?? null

  if (loading) {
    return (
      <main style={athletePageStyle} className="flex min-h-screen items-center justify-center bg-[#f6f7fa] p-4 text-slate-950">
        <Card className="w-full max-w-md text-center">
          <div role="status" aria-live="polite">
            <div aria-hidden="true" className="mx-auto mb-4 h-9 w-9 animate-spin rounded-full border-2 border-purple-600 border-t-transparent motion-reduce:animate-none" />
            <p className="text-lg font-bold text-slate-800">Loading scan data...</p>
          </div>
        </Card>
      </main>
    )
  }

  if (error) {
    return (
      <main style={athletePageStyle} className="flex min-h-screen items-center justify-center bg-[#f6f7fa] p-4 text-slate-950">
        <Card className="w-full max-w-md text-center">
          <h1 className="mb-4 text-[32px] font-black leading-tight tracking-tight">Unable to load scans</h1>
          <p role="alert" className="mb-5 break-words rounded-xl border border-red-200 bg-red-50 p-4 text-base leading-relaxed text-red-800">Error: {error}</p>
          <Button
            onClick={() => window.location.reload()}
            className="w-full"
          >
            Retry
          </Button>
        </Card>
      </main>
    )
  }

  return (
    <main style={athletePageStyle} className="min-h-screen bg-[#f6f7fa] text-slate-950">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-5 gap-y-2 px-4 py-3 sm:px-6">
            <Button
              variant="ghost"
              onClick={() => router.push('/athlete/dashboard')}
              className="-ml-3"
            >
              <span aria-hidden="true">←</span> Dashboard
            </Button>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p className="text-sm font-extrabold text-purple-600">Body Composition</p>
              <p className="text-sm font-semibold text-slate-700">
                {scans.length === 0 ? 'No scans recorded' : `${scans.length} scan${scans.length > 1 ? 's' : ''}`}
              </p>
            </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-8 pb-16 sm:px-6 sm:py-10">

        {/* Page Title */}
        <div className="mb-8 min-w-0 sm:mb-10">
          <p className="mb-2 text-sm font-extrabold uppercase tracking-wider text-purple-600">Body composition</p>
          <h1 className="mb-3 break-words text-[32px] font-black leading-[1.08] tracking-tight sm:text-5xl">
            {athleteName ? `${athleteName}'s` : 'Your'} Progress
          </h1>
          {scans.length > 1 && (
            <p className="text-base leading-relaxed text-slate-700">
              Tracking since {formatDate(scans[0].scan_date)}
            </p>
          )}
        </div>

        {scans.length === 0 ? (
          <Card className="py-10 text-center sm:p-12">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-purple-600/10">
              <svg aria-hidden="true" className="h-8 w-8 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <h2 className="mb-3 text-2xl font-extrabold tracking-tight text-slate-950">No body scans on file yet</h2>
            <p className="mx-auto max-w-md text-base leading-relaxed text-slate-700">Your coach will add scans after your body composition assessment.</p>
          </Card>
        ) : (
          <>
            {/* Latest Snapshot */}
            {latest && (
              <section aria-labelledby="latest-snapshot-heading" className="mb-10">
                <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
                  <h2 id="latest-snapshot-heading" className="text-2xl font-extrabold tracking-tight text-slate-950">Latest Snapshot</h2>
                  <p className="text-sm font-semibold text-slate-700">{formatDate(latest.scan_date)}</p>
                </div>
                <div className="grid grid-cols-1 gap-4 min-[400px]:grid-cols-2 md:grid-cols-3">
                  <MetricCard label="Weight" value={fmt(latest.weight_lbs)} unit="lbs" change={delta(latest.weight_lbs, previous?.weight_lbs ?? null)} accent="purple" />
                  <MetricCard label="Body Fat %" value={fmt(latest.body_fat_percent)} unit="%" change={delta(latest.body_fat_percent, previous?.body_fat_percent ?? null)} lowerIsBetter accent="red" />
                  <MetricCard label="Muscle Mass" value={fmt(latest.skeletal_muscle_mass_lbs)} unit="lbs" change={delta(latest.skeletal_muscle_mass_lbs, previous?.skeletal_muscle_mass_lbs ?? null)} accent="green" />
                  <MetricCard label="Body Comp Score" value={latest.inbody_score?.toString() ?? '—'} unit="" change={delta(latest.inbody_score, previous?.inbody_score ?? null)} accent="purple" />
                  <MetricCard label="BMR" value={fmt(latest.bmr_calories, 0)} unit="kcal" change={null} accent="blue" />
                  <MetricCard label="Visceral Fat" value={latest.visceral_fat_level?.toString() ?? '—'} unit="" change={delta(latest.visceral_fat_level, previous?.visceral_fat_level ?? null)} lowerIsBetter accent="red" />
                </div>
              </section>
            )}

            {/* Trends */}
            {scans.length >= 2 && (
              <section aria-labelledby="scan-trends-heading" className="mb-10">
                <h2 id="scan-trends-heading" className="mb-4 text-2xl font-extrabold tracking-tight text-slate-950">
                  Trends Over Time
                </h2>
                <Card>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
                    <TrendBar scans={scans} field="weight_lbs" label="Weight (lbs)" color="#9333EA" />
                    <TrendBar scans={scans} field="body_fat_percent" label="Body Fat %" color="#ef4444" />
                    <TrendBar scans={scans} field="skeletal_muscle_mass_lbs" label="Muscle Mass (lbs)" color="#22c55e" />
                    <TrendBar scans={scans} field="inbody_score" label="Body Comp Score" color="#9333EA" />
                  </div>
                </Card>
              </section>
            )}

            {/* Scan History */}
            <section aria-labelledby="scan-history-heading">
              <h2 id="scan-history-heading" className="mb-4 text-2xl font-extrabold tracking-tight text-slate-950">
                Scan History
              </h2>
              {[...scans].reverse().map((scan, i) => (
                <ScanRow key={scan.id} scan={scan} prev={scans[scans.length - 2 - i] ?? null} isLatest={i === 0} />
              ))}
            </section>
          </>
        )}
      </div>
    </main>
  )
}
