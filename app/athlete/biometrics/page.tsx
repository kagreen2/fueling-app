'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button, Card, CardContent, Input, TextArea, athletePageStyle, athleteFocusStyle } from '@/components/athlete-ui'
import InBodyProgressCharts from '@/components/InBodyProgressCharts'
import { getLocalDateString } from '@/lib/utils/date'
import { getCyclePhase, type CyclePhaseInfo } from '@/lib/cycle-tracker'

interface BiometricScan {
  id: string
  athlete_id: string
  scan_date: string
  // Body Composition Analysis
  intracellular_water_lbs: number | null
  extracellular_water_lbs: number | null
  dry_lean_mass_lbs: number | null
  body_fat_mass_lbs: number | null
  total_body_water_lbs: number | null
  fat_free_mass_lbs: number | null
  weight_lbs: number | null
  // Muscle-Fat Analysis
  skeletal_muscle_mass_lbs: number | null
  // Obesity Analysis
  bmi: number | null
  percent_body_fat: number | null
  // Segmental Lean Analysis
  seg_lean_right_arm_lbs: number | null
  seg_lean_left_arm_lbs: number | null
  seg_lean_trunk_lbs: number | null
  seg_lean_right_leg_lbs: number | null
  seg_lean_left_leg_lbs: number | null
  // ECW/TBW
  ecw_tbw_ratio: number | null
  // Visceral Fat
  visceral_fat_area_cm2: number | null
  // Metadata
  source: string
  notes: string | null
  photo_url: string | null
  created_at: string
}

const cyclePhaseStyles = {
  menstrual: 'border-red-200 bg-red-50 text-red-800',
  follicular: 'border-green-200 bg-green-50 text-green-800',
  ovulatory: 'border-amber-200 bg-amber-50 text-amber-800',
  luteal: 'border-purple-600/20 bg-purple-600/5 text-purple-600',
  unknown: 'border-slate-200 bg-slate-50 text-slate-800',
}

// All InBody 580 form fields as strings for input handling
const SCAN_TYPES = [
  { value: 'inbody_580', label: 'InBody 580' },
  { value: 'dexa', label: 'DEXA Scan' },
  { value: 'bod_pod', label: 'Bod Pod' },
  { value: 'skinfold', label: 'Skinfold Calipers' },
  { value: 'bia_scale', label: 'BIA Scale' },
  { value: 'other', label: 'Other' },
] as const

const emptyForm = {
  scan_date: getLocalDateString(),
  scan_type: 'inbody_580',
  // Body Composition Analysis
  intracellular_water_lbs: '', extracellular_water_lbs: '', dry_lean_mass_lbs: '', body_fat_mass_lbs: '',
  total_body_water_lbs: '', fat_free_mass_lbs: '', weight_lbs: '',
  // Muscle-Fat Analysis
  skeletal_muscle_mass_lbs: '',
  // Obesity Analysis
  bmi: '', percent_body_fat: '',
  // Segmental Lean Analysis
  seg_lean_right_arm_lbs: '', seg_lean_left_arm_lbs: '', seg_lean_trunk_lbs: '', seg_lean_right_leg_lbs: '', seg_lean_left_leg_lbs: '',
  // ECW/TBW
  ecw_tbw_ratio: '',
  // Visceral Fat
  visceral_fat_area_cm2: '',
  notes: '',
}

type FormData = typeof emptyForm

function formatChange(current: number | null, previous: number | null, unit: string = '', invert: boolean = false) {
  if (current == null || previous == null) return null
  const diff = current - previous
  if (diff === 0) return { text: 'No change', color: 'text-slate-700' }
  const arrow = diff > 0 ? '↑' : '↓'
  const isGood = invert ? diff < 0 : diff > 0
  return { text: `${arrow} ${Math.abs(diff).toFixed(1)}${unit}`, color: isGood ? 'text-green-800' : 'text-red-800' }
}

export default function BiometricsPage() {
  const router = useRouter()
  const supabase = createClient()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [loading, setLoading] = useState(true)
  const [athleteId, setAthleteId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [scans, setScans] = useState<BiometricScan[]>([])
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [saving, setSaving] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [scanPreview, setScanPreview] = useState<string | null>(null)
  const [scanFile, setScanFile] = useState<File | null>(null)
  const [scanError, setScanError] = useState<string | null>(null)
  const [expandedScan, setExpandedScan] = useState<string | null>(null)
  const [goalWeight, setGoalWeight] = useState<number | null>(null)
  const [currentWeight, setCurrentWeight] = useState<number | null>(null)
  const [cycleInfo, setCycleInfo] = useState<CyclePhaseInfo | null>(null)

  useEffect(() => { loadData() }, [])

  async function loadData() {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }
      setUserId(user.id)
      const { data: athlete } = await supabase.from('athletes').select('id, goal_weight_lbs, weight_lbs, sex, cycle_tracking_enabled, last_period_start, avg_cycle_length').eq('profile_id', user.id).single()
      if (!athlete) { router.push('/athlete/onboarding'); return }
      setAthleteId(athlete.id)
      if (athlete.goal_weight_lbs) setGoalWeight(athlete.goal_weight_lbs)
      if (athlete.weight_lbs) setCurrentWeight(athlete.weight_lbs)
      if (athlete.cycle_tracking_enabled && athlete.last_period_start) {
        setCycleInfo(getCyclePhase(athlete.last_period_start, athlete.avg_cycle_length || 28))
      }
      const { data: scansData } = await supabase.from('biometric_scans').select('*').eq('athlete_id', athlete.id).order('scan_date', { ascending: false })
      if (scansData) {
        setScans(scansData)
        // Update current weight from latest scan if available
        if (scansData.length > 0 && scansData[0].weight_lbs) {
          setCurrentWeight(scansData[0].weight_lbs)
        }
      }
      setLoading(false)
    } catch (error) { console.error('Error loading biometrics:', error); setLoading(false) }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setScanFile(file)
    setScanPreview(URL.createObjectURL(file))
    setScanError(null)
    setScanning(true)
    try {
      const fd = new FormData()
      fd.append('photo', file)
      fd.append('scanType', SCAN_TYPES.find(t => t.value === form.scan_type)?.label || 'Other')
      const res = await fetch('/api/biometrics/scan-photo', { method: 'POST', body: fd })
      const result = await res.json()
      if (!res.ok) { setScanError(result.error || 'Failed to read scan. You can enter values manually.'); setScanning(false); return }
      const d = result.data
      // Map all OCR fields to form
      setForm(prev => {
        const updated = { ...prev }
        for (const key of Object.keys(emptyForm)) {
          if (key === 'scan_date' || key === 'notes') continue
          if (d[key] != null) (updated as any)[key] = d[key].toString()
        }
        return updated
      })
      setScanning(false)
    } catch { setScanError('Failed to process photo. You can enter values manually.'); setScanning(false) }
  }

  async function handleSave() {
    if (!athleteId || !userId) return
    setSaving(true)
    try {
      let photoUrl: string | null = null
      if (scanFile) {
        const fileName = `${athleteId}/${Date.now()}-${scanFile.name}`
        const { data: uploadData, error: uploadError } = await supabase.storage.from('biometric-scans').upload(fileName, scanFile)
        if (!uploadError && uploadData) {
          const { data: urlData } = supabase.storage.from('biometric-scans').getPublicUrl(uploadData.path)
          photoUrl = urlData.publicUrl
        }
      }
      const pn = (v: string) => v ? parseFloat(v) || null : null
      const { error } = await supabase.from('biometric_scans').insert({
        athlete_id: athleteId, scan_date: form.scan_date,
        intracellular_water_lbs: pn(form.intracellular_water_lbs), extracellular_water_lbs: pn(form.extracellular_water_lbs),
        dry_lean_mass_lbs: pn(form.dry_lean_mass_lbs), body_fat_mass_lbs: pn(form.body_fat_mass_lbs),
        total_body_water_lbs: pn(form.total_body_water_lbs), fat_free_mass_lbs: pn(form.fat_free_mass_lbs), weight_lbs: pn(form.weight_lbs),
        skeletal_muscle_mass_lbs: pn(form.skeletal_muscle_mass_lbs),
        bmi: pn(form.bmi), percent_body_fat: pn(form.percent_body_fat),
        seg_lean_right_arm_lbs: pn(form.seg_lean_right_arm_lbs), seg_lean_left_arm_lbs: pn(form.seg_lean_left_arm_lbs),
        seg_lean_trunk_lbs: pn(form.seg_lean_trunk_lbs), seg_lean_right_leg_lbs: pn(form.seg_lean_right_leg_lbs), seg_lean_left_leg_lbs: pn(form.seg_lean_left_leg_lbs),
        ecw_tbw_ratio: pn(form.ecw_tbw_ratio),
        visceral_fat_area_cm2: pn(form.visceral_fat_area_cm2),
        source: 'athlete', scan_type: form.scan_type, entered_by: userId, notes: form.notes || null, photo_url: photoUrl,
      })
      if (error) { alert('Error saving scan: ' + error.message); setSaving(false); return }
      // Update athlete record with latest weight and body fat
      const updates: any = {}
      if (form.percent_body_fat) updates.body_fat_percentage = parseFloat(form.percent_body_fat)
      if (form.weight_lbs) updates.weight_lbs = parseFloat(form.weight_lbs)
      if (Object.keys(updates).length > 0) await supabase.from('athletes').update(updates).eq('id', athleteId)

      // Auto-recalculate macros with the new body composition data
      try {
        await fetch('/api/recommendations/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ athlete_id: athleteId }),
        })
      } catch (recalcErr) {
        console.error('Macro recalculation failed (non-blocking):', recalcErr)
      }

      setForm({ ...emptyForm }); setScanPreview(null); setScanFile(null); setScanError(null); setShowForm(false); setSaving(false)
      loadData()
    } catch (err) { console.error('Save error:', err); alert('Failed to save scan data.'); setSaving(false) }
  }

  async function handleDelete(scanId: string) {
    if (!confirm('Delete this scan? This cannot be undone.')) return
    await supabase.from('biometric_scans').delete().eq('id', scanId)
    loadData()
  }

  if (loading) {
    return (
      <main style={athletePageStyle} className="min-h-screen bg-[#f6f7fa] px-4 flex items-center justify-center">
        <div role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <div aria-hidden="true" className="text-4xl mb-4">📊</div>
          <p className="font-semibold text-slate-700">Loading biometrics...</p>
        </div>
      </main>
    )
  }

  const latestScan = scans[0] || null
  const previousScan = scans[1] || null

  // Helper to render a metric card
  const MetricCard = ({ label, value, unit, color, prev, prevVal, invert }: { label: string; value: number | null; unit?: string; color?: string; prev?: BiometricScan | null; prevVal?: number | null; invert?: boolean }) => {
    if (value == null) return null
    const change = prev && prevVal != null ? formatChange(value, prevVal, unit ? ` ${unit}` : '', invert) : null
    return (
      <div className="min-w-0 bg-slate-50 border border-slate-200 rounded-xl p-4 text-center">
        <p className="text-sm font-semibold text-slate-700 mb-2">{label}</p>
        <p className={`break-words text-3xl font-black tracking-tight ${color || 'text-slate-950'}`}>{value}{unit === '%' || unit === '°' ? unit : ''}</p>
        {unit && unit !== '%' && unit !== '°' && <p className="text-xs text-slate-600">{unit}</p>}
        {change && <p className={`text-xs mt-1 ${change.color}`}>{change.text}</p>}
      </div>
    )
  }

  return (
    <main style={athletePageStyle} className="min-h-screen bg-[#f6f7fa] text-slate-950 pb-12">
      {/* Compact task header — no additional navigation queries */}
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-5xl mx-auto px-4 py-4 sm:px-6">
          <button onClick={() => router.push('/athlete/dashboard')} className={`inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-bold text-purple-600 hover:bg-purple-600/5 ${athleteFocusStyle}`}>← Dashboard</button>
          <div className="mt-3 flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <p className="mb-2 text-xs font-extrabold uppercase tracking-widest text-purple-600">Your biometrics</p>
              <h1 className="text-[32px] font-black leading-[1.05] tracking-tight text-slate-950 sm:text-5xl">Body Composition</h1>
              <p className="mt-3 text-base text-slate-700">Track your progress across scan types</p>
            </div>
            <Button onClick={() => { setShowForm(true); setForm({ ...emptyForm }) }} className="w-full shrink-0 sm:w-auto">+ New Scan</Button>
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 py-6 sm:px-6 sm:py-8 space-y-6">

        {/* Cycle Phase Card */}
        {cycleInfo && (
          <div className={`border rounded-2xl p-5 sm:p-6 ${cyclePhaseStyles[cycleInfo.phase]}`}>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="text-2xl">{cycleInfo.emoji}</span>
                <div>
                  <h3 className="text-xl font-extrabold">{cycleInfo.label} Phase</h3>
                  <p className="mt-1 text-sm text-slate-700">Day {cycleInfo.dayOfCycle} • {cycleInfo.daysUntilNextPeriod} days until next period</p>
                </div>
              </div>
            </div>
            <p className="text-slate-800 text-sm leading-relaxed mb-4">{cycleInfo.description}</p>
            <div className="bg-white border border-slate-200 rounded-xl p-4 mb-2">
              <p className="text-purple-600 text-sm font-bold mb-1">🍽 Nutrition</p>
              <p className="text-slate-800 text-sm leading-relaxed">{cycleInfo.nutritionTip}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 mb-2">
              <p className="text-blue-800 text-sm font-bold mb-1">🧊 Recovery</p>
              <p className="text-slate-800 text-sm leading-relaxed">{cycleInfo.recoveryTip}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
              <p className="text-green-800 text-sm font-bold mb-1">💊 Supplement</p>
              <p className="text-slate-800 text-sm leading-relaxed">{cycleInfo.supplementTip}</p>
            </div>
            {cycleInfo.phase === 'luteal' && (
              <p className="text-amber-800 text-sm mt-3 leading-relaxed">
                ⚠️ Weight may fluctuate 2-5 lbs due to water retention during this phase — this is normal and temporary.
              </p>
            )}
          </div>
        )}

        {/* Goal Weight Progress Card */}
        {goalWeight && currentWeight && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
              <div>
                <h3 className="text-xl font-extrabold text-slate-950 sm:text-2xl">Goal Weight Progress</h3>
                <p className="mt-1 text-sm text-slate-700">Tracking toward your target</p>
              </div>
              <div className="text-right">
                <p className="text-3xl font-black tracking-tight text-purple-600">{currentWeight} lbs</p>
                <p className="text-xs text-slate-600">→ {goalWeight} lbs</p>
              </div>
            </div>
            {(() => {
              const startWeight = scans.length > 0 ? (scans[scans.length - 1]?.weight_lbs || currentWeight) : currentWeight
              const totalToLose = Math.abs(startWeight - goalWeight)
              const lost = Math.abs(startWeight - currentWeight)
              const progress = totalToLose > 0 ? Math.min(100, Math.max(0, (lost / totalToLose) * 100)) : 0
              const remaining = Math.abs(currentWeight - goalWeight)
              const isAtGoal = remaining < 1
              return (
                <div>
                  <div className="w-full bg-slate-200 rounded-full h-3 mb-3">
                    <div
                      className={`h-3 rounded-full transition-all ${isAtGoal ? 'bg-green-700' : 'bg-purple-600'}`}
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 text-sm">
                    <span className="text-slate-600">{startWeight} lbs (start)</span>
                    {isAtGoal ? (
                      <span className="text-green-800 font-medium">🎉 Goal reached!</span>
                    ) : (
                      <span className="text-slate-700">{remaining.toFixed(1)} lbs to go</span>
                    )}
                    <span className="text-purple-600 font-medium">{goalWeight} lbs (goal)</span>
                  </div>
                </div>
              )
            })()}
          </div>
        )}

        {/* Progress Charts */}
        {scans.length >= 1 && (
          <InBodyProgressCharts scans={scans} appearance="light" />
        )}

        {/* Latest Scan — Additional Details (only data NOT in summary cards above) */}
        {latestScan && (
          <Card>
            <div className="flex min-w-0 items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="text-xl font-extrabold text-slate-950 sm:text-2xl">Latest Scan Details</h2>
                <p className="text-slate-700 text-sm leading-relaxed">
                  {new Date(latestScan.scan_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                  {' · '}{latestScan.source === 'coach' ? 'Coach entered' : 'Self-reported'}
                </p>
              </div>
            </div>
            <CardContent className="space-y-4">
              {/* Additional Body Comp metrics not in summary cards */}
              <div>
                <p className="text-sm text-slate-700 font-bold mb-3 uppercase tracking-wide">Additional Metrics</p>
                <div className="grid grid-cols-1 min-[400px]:grid-cols-2 sm:grid-cols-4 gap-2">
                  <MetricCard label="BMI" value={latestScan.bmi} color="text-amber-800" />
                  <MetricCard label="TBW" value={latestScan.total_body_water_lbs} unit="lbs" color="text-cyan-800" />
                  <MetricCard label="ICW" value={latestScan.intracellular_water_lbs} unit="lbs" color="text-cyan-800" />
                  <MetricCard label="ECW" value={latestScan.extracellular_water_lbs} unit="lbs" color="text-cyan-800" />
                  <MetricCard label="Dry Lean" value={latestScan.dry_lean_mass_lbs} unit="lbs" color="text-blue-800" />
                  {latestScan.ecw_tbw_ratio != null && (
                    <MetricCard label="ECW/TBW" value={latestScan.ecw_tbw_ratio} color={latestScan.ecw_tbw_ratio <= 0.39 ? 'text-green-800' : 'text-amber-800'} />
                  )}
                  {latestScan.visceral_fat_area_cm2 != null && (
                    <MetricCard label="VFA" value={latestScan.visceral_fat_area_cm2} unit="cm²" color={latestScan.visceral_fat_area_cm2 <= 100 ? 'text-green-800' : latestScan.visceral_fat_area_cm2 <= 150 ? 'text-amber-800' : 'text-red-800'} />
                  )}
                </div>
              </div>

              {/* Segmental Lean Analysis */}
              {(latestScan.seg_lean_right_arm_lbs || latestScan.seg_lean_trunk_lbs || latestScan.seg_lean_right_leg_lbs) && (
                <div>
                  <p className="text-sm text-slate-700 font-bold mb-3 uppercase tracking-wide">Segmental Lean (lbs)</p>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-sm">
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-2"><p className="text-slate-700 text-sm">R.Arm</p><p className="text-slate-950 font-bold">{latestScan.seg_lean_right_arm_lbs ?? '—'}</p></div>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-2"><p className="text-slate-700 text-sm">L.Arm</p><p className="text-slate-950 font-bold">{latestScan.seg_lean_left_arm_lbs ?? '—'}</p></div>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-2"><p className="text-slate-700 text-sm">Trunk</p><p className="text-slate-950 font-bold">{latestScan.seg_lean_trunk_lbs ?? '—'}</p></div>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-2"><p className="text-slate-700 text-sm">R.Leg</p><p className="text-slate-950 font-bold">{latestScan.seg_lean_right_leg_lbs ?? '—'}</p></div>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-2"><p className="text-slate-700 text-sm">L.Leg</p><p className="text-slate-950 font-bold">{latestScan.seg_lean_left_leg_lbs ?? '—'}</p></div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* New Scan Form */}
        {showForm && (
          <Card className="border-purple-600/30 border-2">
            <div className="flex min-w-0 items-start justify-between gap-3 mb-4">
              <h2 className="text-2xl font-extrabold tracking-tight text-slate-950">New Body Composition Scan</h2>
              <button onClick={() => { setShowForm(false); setScanPreview(null); setScanFile(null); setScanError(null) }} aria-label="Close new scan form" className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 ${athleteFocusStyle}`}>✕</button>
            </div>
            <CardContent className="space-y-6">

              {/* Scan Type Selector */}
              <div>
                <label htmlFor="scan-type" className="block text-base font-bold text-slate-950 mb-2">Scan Type</label>
                <select id="scan-type" value={form.scan_type} onChange={e => setForm(prev => ({ ...prev, scan_type: e.target.value }))} className={`w-full min-w-0 min-h-11 bg-white border border-slate-300 rounded-xl px-4 py-3 text-slate-950 text-base ${athleteFocusStyle}`}>
                  {SCAN_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>

              {/* Photo Upload — available for all scan types */}
              <div className="bg-slate-50 rounded-2xl p-4 sm:p-5 border border-dashed border-slate-300">
                <div className="text-center">
                  <p className="text-lg text-slate-950 font-extrabold mb-2">📸 Scan Your {SCAN_TYPES.find(t => t.value === form.scan_type)?.label || 'Body Comp'} Printout</p>
                  <p className="text-slate-700 text-sm mb-3">Take a photo or upload your printout — we&apos;ll read the numbers automatically</p>
                  <p className="text-slate-700 text-sm mb-4 leading-snug max-w-md mx-auto">By uploading your body composition scan, you consent to Fuel Different collecting, processing, and securely storing your body composition data to provide personalized nutrition recommendations. This data is shared only with your assigned coach and is never sold. You may request deletion at any time. <a href="/privacy" target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-11 items-center rounded text-purple-600 underline ${athleteFocusStyle}`}>Privacy Policy</a></p>
                  {!scanPreview ? (
                    <div className="flex flex-col sm:flex-row gap-3 justify-center">
                      <label htmlFor="scan-camera" className="inline-flex min-h-11 items-center justify-center gap-2 px-4 py-3 bg-[#AAFF00] hover:bg-[#9aeb00] text-slate-950 font-bold rounded-xl cursor-pointer transition-colors text-sm focus-within:ring-2 focus-within:ring-purple-600 focus-within:ring-offset-2">
                        📷 Take Photo
                        <input id="scan-camera" type="file" accept="image/*" capture="environment" onChange={handlePhotoUpload} className="sr-only" />
                      </label>
                      <label htmlFor="scan-library" className="inline-flex min-h-11 items-center justify-center gap-2 px-4 py-3 bg-white hover:bg-slate-100 text-slate-950 font-bold rounded-xl cursor-pointer transition-colors text-sm border border-slate-300 focus-within:ring-2 focus-within:ring-purple-600 focus-within:ring-offset-2">
                        🖼️ Photo Library
                        <input id="scan-library" type="file" accept="image/*" onChange={handlePhotoUpload} className="sr-only" />
                      </label>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-3">
                      <img src={scanPreview} alt="Scan preview" className="max-h-48 max-w-full object-contain mx-auto rounded-xl border border-slate-300" />
                      {scanning && <div role="status" className="flex items-center justify-center gap-2 text-purple-600"><div className="animate-spin motion-reduce:animate-none h-4 w-4 border-2 border-purple-600 border-t-transparent rounded-full"></div><span className="text-sm">Reading your scan...</span></div>}
                      {scanError && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-800 text-sm">⚠️ {scanError}</p>}
                      {!scanning && !scanError && <p role="status" className="rounded-xl border border-green-200 bg-green-50 p-3 text-green-800 text-sm">✅ Numbers extracted! Review and edit below.</p>}
                      <button onClick={() => { setScanPreview(null); setScanFile(null); setScanError(null); if (fileInputRef.current) fileInputRef.current.value = '' }} className={`min-h-11 rounded-lg px-3 text-slate-700 hover:text-purple-600 text-sm font-bold underline ${athleteFocusStyle}`}>Remove photo</button>
                    </div>
                  )}
                </div>
              </div>

              {/* Scan Date */}
              <div>
                <label htmlFor="scan-date" className="block text-base font-bold text-slate-950 mb-2">Scan Date</label>
                <input id="scan-date" type="date" value={form.scan_date} onChange={e => setForm(prev => ({ ...prev, scan_date: e.target.value }))} className={`w-full min-w-0 min-h-11 bg-white border border-slate-300 rounded-xl px-4 py-3 text-slate-950 text-base ${athleteFocusStyle}`} />
              </div>

              {/* Body Composition Analysis */}
              <div>
                <h3 className="text-lg font-extrabold text-slate-950 mb-4">Body Composition Analysis</h3>
                <div className="grid grid-cols-1 min-[400px]:grid-cols-2 md:grid-cols-4 gap-3">
                  {[
                    { key: 'weight_lbs', label: 'Weight (lbs)', p: '130.3' },
                    { key: 'intracellular_water_lbs', label: 'Intracellular Water (lbs)', p: '36.6' },
                    { key: 'extracellular_water_lbs', label: 'Extracellular Water (lbs)', p: '24.3' },
                    { key: 'dry_lean_mass_lbs', label: 'Dry Lean Mass (lbs)', p: '21.6' },
                    { key: 'body_fat_mass_lbs', label: 'Body Fat Mass (lbs)', p: '47.8' },
                    { key: 'total_body_water_lbs', label: 'Total Body Water (lbs)', p: '60.8' },
                    { key: 'fat_free_mass_lbs', label: 'Fat Free Mass (lbs)', p: '82.5' },
                  ].map(f => (
                    <div key={f.key}>
                      <Input id={`scan-${f.key}`} label={f.label} type="number" step="0.1" value={(form as any)[f.key]} onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))} placeholder={f.p} />
                    </div>
                  ))}
                </div>
              </div>

              {/* Muscle-Fat & Obesity Analysis */}
              <div>
                <h3 className="text-lg font-extrabold text-slate-950 mb-4">Muscle-Fat & Obesity Analysis</h3>
                <div className="grid grid-cols-1 min-[400px]:grid-cols-2 sm:grid-cols-3 gap-3">
                  {[
                    { key: 'skeletal_muscle_mass_lbs', label: 'Skeletal Muscle Mass (lbs)', p: '43.4' },
                    { key: 'bmi', label: 'BMI', p: '24.0' },
                    { key: 'percent_body_fat', label: 'Percent Body Fat (%)', p: '36.7' },
                  ].map(f => (
                    <div key={f.key}>
                      <Input id={`scan-${f.key}`} label={f.label} type="number" step="0.1" value={(form as any)[f.key]} onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))} placeholder={f.p} />
                    </div>
                  ))}
                </div>
              </div>

              {/* Segmental Lean Analysis */}
              <div>
                <h3 className="text-lg font-extrabold text-slate-950 mb-4">Segmental Lean Analysis (lbs)</h3>
                <div className="grid grid-cols-1 min-[400px]:grid-cols-2 sm:grid-cols-5 gap-3">
                  {[
                    { key: 'seg_lean_right_arm_lbs', label: 'R. Arm' },
                    { key: 'seg_lean_left_arm_lbs', label: 'L. Arm' },
                    { key: 'seg_lean_trunk_lbs', label: 'Trunk' },
                    { key: 'seg_lean_right_leg_lbs', label: 'R. Leg' },
                    { key: 'seg_lean_left_leg_lbs', label: 'L. Leg' },
                  ].map(f => (
                    <div key={f.key}>
                      <Input id={`scan-${f.key}`} label={f.label} type="number" step="0.1" value={(form as any)[f.key]} onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))} />
                    </div>
                  ))}
                </div>
              </div>

              {/* ECW/TBW & Visceral Fat */}
              <div>
                <h3 className="text-lg font-extrabold text-slate-950 mb-4">ECW/TBW & Visceral Fat</h3>
                <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
                  {[
                    { key: 'ecw_tbw_ratio', label: 'ECW/TBW Ratio', p: '0.398' },
                    { key: 'visceral_fat_area_cm2', label: 'Visceral Fat Area (cm²)', p: '128.0' },
                  ].map(f => (
                    <div key={f.key}>
                      <Input id={`scan-${f.key}`} label={f.label} type="number" step="0.001" value={(form as any)[f.key]} onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))} placeholder={f.p} />
                    </div>
                  ))}
                </div>
              </div>

              {/* Notes */}
              <div>
                <TextArea id="scan-notes" label="Notes (optional)" value={form.notes} onChange={e => setForm(prev => ({ ...prev, notes: e.target.value }))} placeholder="e.g. Fasted scan, morning weigh-in" rows={2} />
              </div>

              {/* Save */}
              <div className="flex flex-col gap-3 sm:flex-row">
                <Button onClick={handleSave} disabled={saving || scanning} aria-busy={saving || undefined} className="flex-1">{saving ? 'Saving...' : '💾 Save Scan'}</Button>
                <Button onClick={() => { setShowForm(false); setScanPreview(null); setScanFile(null); setScanError(null) }} variant="secondary">Cancel</Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Scan History */}
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-950 mb-4">Scan History</h2>
          {scans.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <div className="text-4xl mb-3">📊</div>
                <p className="text-xl font-extrabold text-slate-950 mb-2">No body composition scans yet</p>
                <p className="text-slate-600 text-sm mb-4">Add your first body composition scan to start tracking your progress</p>
                <Button onClick={() => { setShowForm(true); setForm({ ...emptyForm }) }}>+ Add First Scan</Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {scans.map((scan, idx) => {
                const prev = scans[idx + 1] || null
                const isExpanded = expandedScan === scan.id
                return (
                  <Card key={scan.id}>
                    <button type="button" aria-expanded={isExpanded} aria-controls={`scan-details-${scan.id}`} className={`flex min-h-11 w-full min-w-0 items-start justify-between gap-3 rounded-xl p-2 text-left hover:bg-slate-50 transition-colors ${athleteFocusStyle}`} onClick={() => setExpandedScan(isExpanded ? null : scan.id)}>
                      <span className="flex min-w-0 flex-1 items-center gap-4">
                        <span className="block min-w-0">
                          <span className="block text-lg text-slate-950 font-bold">{new Date(scan.scan_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                          <span className="mt-1 block break-words text-slate-700 text-sm leading-relaxed">{SCAN_TYPES.find(t => t.value === (scan as any).scan_type)?.label || 'InBody 580'} · {scan.source === 'coach' ? '👨‍🏫 Coach' : '🏃 Self'}{scan.notes ? ` · ${scan.notes}` : ''}</span>
                        </span>
                      </span>
                      <span className="flex items-center gap-4">
                        <span className="hidden sm:flex gap-4 text-sm">
                          {scan.weight_lbs != null && <span className="text-slate-800">{scan.weight_lbs} lbs</span>}
                          {scan.percent_body_fat != null && <span className="text-purple-600">{scan.percent_body_fat}% BF</span>}
                          {scan.skeletal_muscle_mass_lbs != null && <span className="text-blue-800">{scan.skeletal_muscle_mass_lbs} SMM</span>}
                        </span>
                        <span className="text-slate-700 text-sm">{isExpanded ? '▲' : '▼'}</span>
                      </span>
                    </button>
                    {isExpanded && (
                      <div id={`scan-details-${scan.id}`} className="pt-0 pb-4 border-t border-slate-200 space-y-4">
                        {/* Body Composition */}
                        <div className="mt-3">
                          <p className="text-sm text-slate-700 font-bold mb-3 uppercase tracking-wide">Body Composition</p>
                          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 md:grid-cols-4 gap-3">
                            <MetricCard label="Weight" value={scan.weight_lbs} unit="lbs" prev={prev} prevVal={prev?.weight_lbs} />
                            <MetricCard label="Body Fat Mass" value={scan.body_fat_mass_lbs} unit="lbs" color="text-red-800" prev={prev} prevVal={prev?.body_fat_mass_lbs} invert />
                            <MetricCard label="Fat Free Mass" value={scan.fat_free_mass_lbs} unit="lbs" color="text-green-800" prev={prev} prevVal={prev?.fat_free_mass_lbs} />
                            <MetricCard label="SMM" value={scan.skeletal_muscle_mass_lbs} unit="lbs" color="text-blue-800" prev={prev} prevVal={prev?.skeletal_muscle_mass_lbs} />
                            <MetricCard label="TBW" value={scan.total_body_water_lbs} unit="lbs" color="text-cyan-800" />
                            <MetricCard label="ICW" value={scan.intracellular_water_lbs} unit="lbs" color="text-cyan-800" />
                            <MetricCard label="ECW" value={scan.extracellular_water_lbs} unit="lbs" color="text-cyan-800" />
                            <MetricCard label="Dry Lean" value={scan.dry_lean_mass_lbs} unit="lbs" color="text-blue-800" />
                          </div>
                        </div>
                        {/* Obesity */}
                        <div>
                          <p className="text-sm text-slate-700 font-bold mb-3 uppercase tracking-wide">Obesity Analysis</p>
                          <div className="grid grid-cols-2 gap-3">
                            <MetricCard label="BMI" value={scan.bmi} color="text-amber-800" />
                            <MetricCard label="PBF" value={scan.percent_body_fat} unit="%" color="text-purple-600" prev={prev} prevVal={prev?.percent_body_fat} invert />
                          </div>
                        </div>
                        {/* Segmental Lean */}
                        {(scan.seg_lean_right_arm_lbs || scan.seg_lean_trunk_lbs) && (
                          <div>
                            <p className="text-sm text-slate-700 font-bold mb-3 uppercase tracking-wide">Segmental Lean (lbs)</p>
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-sm">
                              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2"><p className="text-slate-600">R.Arm</p><p className="text-slate-950 font-bold">{scan.seg_lean_right_arm_lbs ?? '—'}</p></div>
                              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2"><p className="text-slate-600">L.Arm</p><p className="text-slate-950 font-bold">{scan.seg_lean_left_arm_lbs ?? '—'}</p></div>
                              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2"><p className="text-slate-600">Trunk</p><p className="text-slate-950 font-bold">{scan.seg_lean_trunk_lbs ?? '—'}</p></div>
                              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2"><p className="text-slate-600">R.Leg</p><p className="text-slate-950 font-bold">{scan.seg_lean_right_leg_lbs ?? '—'}</p></div>
                              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2"><p className="text-slate-600">L.Leg</p><p className="text-slate-950 font-bold">{scan.seg_lean_left_leg_lbs ?? '—'}</p></div>
                            </div>
                          </div>
                        )}
                        {/* ECW/TBW & VFA */}
                        {(scan.ecw_tbw_ratio != null || scan.visceral_fat_area_cm2 != null) && (
                          <div>
                            <p className="text-sm text-slate-700 font-bold mb-3 uppercase tracking-wide">ECW/TBW & Visceral Fat</p>
                            <div className="grid grid-cols-1 min-[400px]:grid-cols-2 sm:grid-cols-3 gap-3">
                              <MetricCard label="ECW/TBW" value={scan.ecw_tbw_ratio} color={scan.ecw_tbw_ratio != null && scan.ecw_tbw_ratio <= 0.39 ? 'text-green-800' : 'text-amber-800'} />
                              <MetricCard label="VFA" value={scan.visceral_fat_area_cm2} unit="cm²" color={scan.visceral_fat_area_cm2 != null && scan.visceral_fat_area_cm2 <= 100 ? 'text-green-800' : 'text-amber-800'} />
                            </div>
                          </div>
                        )}
                        <div className="mt-3 pt-3 border-t border-slate-200 flex justify-end">
                          <button onClick={() => handleDelete(scan.id)} className={`min-h-11 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-red-800 hover:bg-red-100 text-sm font-bold ${athleteFocusStyle}`}>🗑 Delete Scan</button>
                        </div>
                      </div>
                    )}
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
