'use client'

import { useState, useEffect, useMemo } from 'react'
import { useRouter, useParams, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import InBodyProgressCharts from '@/components/InBodyProgressCharts'
import ChatPanel from '@/components/ChatPanel'
import WellnessSpotlight from '@/components/WellnessSpotlight'
import RouteLoading from '@/components/ui/RouteLoading'
import { athletePageStyle } from '@/components/athlete-ui'
import LightningBolt from '@/components/ui/LightningBolt'
import { getCyclePhase, type CyclePhaseInfo } from '@/lib/cycle-tracker'
import { getZoneInfo } from '@/lib/fuel-score'

function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatGoal(goal: string | null): string {
  const map: Record<string, string> = {
    gain_lean_mass: 'Gain Lean Mass',
    lose_body_fat: 'Lose Body Fat',
    maintain_performance: 'Maintain & Perform',
    in_season_maintenance: 'In-Season Maintenance',
    recover_rebuild: 'Recover & Rebuild',
  }
  return goal ? map[goal] || goal.replace(/_/g, ' ') : 'Not set'
}

function formatSport(sport: string | null): string {
  if (!sport) return 'N/A'
  return sport.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}

function formatSeason(s: string | null): string {
  const map: Record<string, string> = {
    offseason: 'Offseason', preseason: 'Preseason', in_season: 'In-Season',
    postseason: 'Postseason', summer: 'Summer',
  }
  return s ? map[s] || s.replace(/_/g, ' ') : 'N/A'
}

interface DayData {
  date: string
  label: string
  calories: number
  protein: number
  mealCount: number
}

export default function CoachAthleteDetailPage() {
  const router = useRouter()
  const params = useParams()
  const searchParams = useSearchParams()
  const athleteId = params.id as string
  const supabase = createClient()
  const fromTeam = searchParams.get('from_team')
  const fromView = searchParams.get('from_view')
  const cameFromCoachDashboard = fromTeam !== null || fromView !== null

  const [loading, setLoading] = useState(true)
  const [athlete, setAthlete] = useState<any>(null)
  const [profile, setProfile] = useState<any>(null)
  const [recs, setRecs] = useState<any>(null)
  const [dailyData, setDailyData] = useState<DayData[]>([])
  const [recentCheckins, setRecentCheckins] = useState<Array<{ date: string; wellness_score: number | null; training_type?: string | null; energy?: number; stress?: number; soreness?: number; sleep_quality?: number }>>([])
  const [timeRange, setTimeRange] = useState<number>(14)

  // Coach Notes state
  const [notes, setNotes] = useState<Array<{ id: string; note: string; created_at: string }>>([])
  const [newNote, setNewNote] = useState('')
  const [savingNote, setSavingNote] = useState(false)
  const [notesLoading, setNotesLoading] = useState(true)
  const [isAdmin, setIsAdmin] = useState(false)
  const [currentUserId, setCurrentUserId] = useState<string>('')

  // Password reset state
  const [resetSending, setResetSending] = useState(false)
  const [resetSent, setResetSent] = useState(false)

  // Supplements state
  const [supplements, setSupplements] = useState<any[]>([])
  const [supplementsLoading, setSupplementsLoading] = useState(true)
  const [reviewingSupp, setReviewingSupp] = useState<string | null>(null)
  const [reviewNotes, setReviewNotes] = useState('')
  const [savingReview, setSavingReview] = useState(false)

  // Biometric scans state
  const [biometricScans, setBiometricScans] = useState<any[]>([])
  const [biometricsLoading, setBiometricsLoading] = useState(true)
  const [showBiometricForm, setShowBiometricForm] = useState(false)
  const [biometricScanning, setBiometricScanning] = useState(false)
  const [biometricScanPreview, setBiometricScanPreview] = useState<string | null>(null)
  const [biometricScanFile, setBiometricScanFile] = useState<File | null>(null)
  const [biometricScanError, setBiometricScanError] = useState<string | null>(null)
  const [cycleInfo, setCycleInfo] = useState<CyclePhaseInfo | null>(null)
  const [savingBiometric, setSavingBiometric] = useState(false)
  const SCAN_TYPES = [
    { value: 'inbody_580', label: 'InBody 580' },
    { value: 'dexa', label: 'DEXA Scan' },
    { value: 'bod_pod', label: 'Bod Pod' },
    { value: 'skinfold', label: 'Skinfold Calipers' },
    { value: 'bia_scale', label: 'BIA Scale' },
    { value: 'other', label: 'Other' },
  ]
  const emptyBiometricForm = {
    scan_date: new Date().toISOString().split('T')[0],
    scan_type: 'inbody_580',
    intracellular_water_lbs: '', extracellular_water_lbs: '', dry_lean_mass_lbs: '', body_fat_mass_lbs: '',
    total_body_water_lbs: '', fat_free_mass_lbs: '', weight_lbs: '',
    skeletal_muscle_mass_lbs: '',
    bmi: '', percent_body_fat: '',
    seg_lean_right_arm_lbs: '', seg_lean_left_arm_lbs: '', seg_lean_trunk_lbs: '', seg_lean_right_leg_lbs: '', seg_lean_left_leg_lbs: '',
    ecw_tbw_ratio: '',
    visceral_fat_area_cm2: '',
    notes: '',
  }
  const [biometricForm, setBiometricForm] = useState(emptyBiometricForm)

  // Macro override state
  const [editingMacros, setEditingMacros] = useState(false)
  const [savingMacros, setSavingMacros] = useState(false)
  const [macroForm, setMacroForm] = useState({
    daily_calories: 0,
    daily_protein_g: 0,
    daily_carbs_g: 0,
    daily_fat_g: 0,
  })

  async function saveMacroOverride() {
    setSavingMacros(true)
    const { error } = await supabase
      .from('nutrition_recommendations')
      .upsert({
        athlete_id: athleteId,
        daily_calories: macroForm.daily_calories,
        daily_protein_g: macroForm.daily_protein_g,
        daily_carbs_g: macroForm.daily_carbs_g,
        daily_fat_g: macroForm.daily_fat_g,
        reasoning: 'Manually overridden by ' + (isAdmin ? 'admin' : 'coach'),
        updated_at: new Date().toISOString(),
      }, { onConflict: 'athlete_id' })

    if (!error) {
      setRecs({
        ...recs,
        daily_calories: macroForm.daily_calories,
        daily_protein_g: macroForm.daily_protein_g,
        daily_carbs_g: macroForm.daily_carbs_g,
        daily_fat_g: macroForm.daily_fat_g,
      })
      setEditingMacros(false)
    } else {
      alert('Failed to save: ' + error.message)
    }
    setSavingMacros(false)
  }

  function startEditMacros() {
    setMacroForm({
      daily_calories: recs?.daily_calories || 0,
      daily_protein_g: recs?.daily_protein_g || 0,
      daily_carbs_g: recs?.daily_carbs_g || 0,
      daily_fat_g: recs?.daily_fat_g || 0,
    })
    setEditingMacros(true)
  }

  useEffect(() => {
    loadAthleteData()
    loadNotes()
    loadSupplements()
    loadBiometrics()
  }, [athleteId, timeRange])

  async function loadBiometrics() {
    setBiometricsLoading(true)
    const { data } = await supabase
      .from('biometric_scans')
      .select('*')
      .eq('athlete_id', athleteId)
      .order('scan_date', { ascending: false })
    if (data) setBiometricScans(data)
    setBiometricsLoading(false)
  }

  async function handleBiometricPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setBiometricScanFile(file)
    setBiometricScanPreview(URL.createObjectURL(file))
    setBiometricScanError(null)
    setBiometricScanning(true)
    try {
      const formData = new FormData()
      formData.append('photo', file)
      formData.append('scanType', SCAN_TYPES.find(t => t.value === biometricForm.scan_type)?.label || 'Other')
      const res = await fetch('/api/biometrics/scan-photo', { method: 'POST', body: formData })
      const result = await res.json()
      if (!res.ok) { setBiometricScanError(result.error || 'Failed to read scan.'); setBiometricScanning(false); return }
      const d = result.data
      setBiometricForm(prev => {
        const updated = { ...prev }
        for (const key of Object.keys(emptyBiometricForm)) {
          if (key === 'scan_date' || key === 'notes') continue
          if (d[key] != null) (updated as any)[key] = d[key].toString()
        }
        return updated
      })
      setBiometricScanning(false)
    } catch { setBiometricScanError('Failed to process photo.'); setBiometricScanning(false) }
  }

  async function saveBiometricScan() {
    setSavingBiometric(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    let photoUrl: string | null = null
    if (biometricScanFile) {
      const fileName = `${athleteId}/${Date.now()}-${biometricScanFile.name}`
      const { data: uploadData, error: uploadError } = await supabase.storage.from('biometric-scans').upload(fileName, biometricScanFile)
      if (!uploadError && uploadData) {
        const { data: urlData } = supabase.storage.from('biometric-scans').getPublicUrl(uploadData.path)
        photoUrl = urlData.publicUrl
      }
    }
    const pn = (v: string) => v ? parseFloat(v) || null : null
    const { error } = await supabase.from('biometric_scans').insert({
      athlete_id: athleteId, scan_date: biometricForm.scan_date,
      intracellular_water_lbs: pn(biometricForm.intracellular_water_lbs), extracellular_water_lbs: pn(biometricForm.extracellular_water_lbs),
      dry_lean_mass_lbs: pn(biometricForm.dry_lean_mass_lbs), body_fat_mass_lbs: pn(biometricForm.body_fat_mass_lbs),
      total_body_water_lbs: pn(biometricForm.total_body_water_lbs), fat_free_mass_lbs: pn(biometricForm.fat_free_mass_lbs), weight_lbs: pn(biometricForm.weight_lbs),
      skeletal_muscle_mass_lbs: pn(biometricForm.skeletal_muscle_mass_lbs),
      bmi: pn(biometricForm.bmi), percent_body_fat: pn(biometricForm.percent_body_fat),
      seg_lean_right_arm_lbs: pn(biometricForm.seg_lean_right_arm_lbs), seg_lean_left_arm_lbs: pn(biometricForm.seg_lean_left_arm_lbs),
      seg_lean_trunk_lbs: pn(biometricForm.seg_lean_trunk_lbs), seg_lean_right_leg_lbs: pn(biometricForm.seg_lean_right_leg_lbs), seg_lean_left_leg_lbs: pn(biometricForm.seg_lean_left_leg_lbs),
      ecw_tbw_ratio: pn(biometricForm.ecw_tbw_ratio),
      visceral_fat_area_cm2: pn(biometricForm.visceral_fat_area_cm2),
      source: 'coach', scan_type: biometricForm.scan_type, entered_by: user.id, notes: biometricForm.notes || null, photo_url: photoUrl,
    })
    if (error) { alert('Error saving: ' + error.message) } else {
      // Update athlete record too
      const updates: any = {}
      if (biometricForm.percent_body_fat) updates.body_fat_percentage = parseFloat(biometricForm.percent_body_fat)
      if (biometricForm.weight_lbs) updates.weight_lbs = parseFloat(biometricForm.weight_lbs)
      if (Object.keys(updates).length > 0) await supabase.from('athletes').update(updates).eq('id', athleteId)
      setShowBiometricForm(false)
      setBiometricScanPreview(null); setBiometricScanFile(null); setBiometricScanError(null)
      setBiometricForm({ ...emptyBiometricForm })
      loadBiometrics()
      loadAthleteData()
    }
    setSavingBiometric(false)
  }

  async function loadSupplements() {
    setSupplementsLoading(true)
    const { data } = await supabase
      .from('supplements')
      .select('*')
      .eq('athlete_id', athleteId)
      .order('created_at', { ascending: false })
    if (data) setSupplements(data)
    setSupplementsLoading(false)
  }

  async function reviewSupplement(suppId: string, status: 'approved' | 'denied' | 'needs_info') {
    setSavingReview(true)
    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase
      .from('supplements')
      .update({
        status,
        reviewed_by: user?.id,
        reviewer_notes: reviewNotes || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', suppId)

    if (!error) {
      setReviewingSupp(null)
      setReviewNotes('')
      loadSupplements()
    } else {
      alert('Failed to update: ' + error.message)
    }
    setSavingReview(false)
  }

  async function loadNotes() {
    setNotesLoading(true)
    const { data } = await supabase
      .from('coach_notes')
      .select('id, note, created_at')
      .eq('athlete_id', athleteId)
      .order('created_at', { ascending: false })
    setNotes(data || [])
    setNotesLoading(false)
  }

  async function addNote() {
    if (!newNote.trim()) return
    setSavingNote(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { error } = await supabase.from('coach_notes').insert({
      coach_id: user.id,
      athlete_id: athleteId,
      note: newNote.trim(),
    })

    if (!error) {
      setNewNote('')
      loadNotes()
    }
    setSavingNote(false)
  }

  async function deleteNote(noteId: string) {
    await supabase.from('coach_notes').delete().eq('id', noteId)
    loadNotes()
  }

  function formatNoteDate(dateStr: string): string {
    const d = new Date(dateStr)
    const now = new Date()
    const diffMs = now.getTime() - d.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    if (diffMins < 1) return 'Just now'
    if (diffMins < 60) return `${diffMins}m ago`
    if (diffHours < 24) return `${diffHours}h ago`
    if (diffDays < 7) return `${diffDays}d ago`
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined })
  }

  async function handlePasswordReset() {
    if (!profile?.id || resetSending) return
    setResetSending(true)
    try {
      const response = await fetch('/api/auth/staff-password-reset', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: profile.id }),
      })
      const result = await response.json()
      if (!response.ok) {
        alert(result.error || 'Unable to request a password reset. Please try again.')
      } else {
        setResetSent(true)
      }
    } catch {
      alert('Unable to request a password reset. Check your connection and try again.')
    } finally {
      setResetSending(false)
    }
  }

  async function loadAthleteData() {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push('/login'); return }

    // Check if user is admin — admins can view any athlete
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    const adminCheck = userProfile && ['admin', 'super_admin'].includes(userProfile.role)
    setIsAdmin(!!adminCheck)
    setCurrentUserId(user.id)
    const isAdmin = adminCheck

    if (!isAdmin) {
      // Verify coach has access to this athlete (via team membership OR direct assignment)
      let hasAccess = false

      // Check team-based access
      const { data: coachTeams } = await supabase
        .from('teams')
        .select('id')
        .eq('coach_id', user.id)

      if (coachTeams && coachTeams.length > 0) {
        const teamIds = coachTeams.map(t => t.id)
        const { data: membership } = await supabase
          .from('team_members')
          .select('team_id')
          .eq('athlete_id', athleteId)
          .in('team_id', teamIds)
          .limit(1)
          .single()

        if (membership) hasAccess = true
      }

      // Check direct coach assignment
      if (!hasAccess) {
        const { data: directAssignment } = await supabase
          .from('athlete_coach_assignments')
          .select('id')
          .eq('athlete_id', athleteId)
          .eq('coach_id', user.id)
          .limit(1)
          .single()

        if (directAssignment) hasAccess = true
      }

      if (!hasAccess) {
        const p = new URLSearchParams()
        if (fromTeam) p.set('team', fromTeam)
        if (fromView) p.set('view', fromView)
        const q = p.toString()
        router.push(q ? `/coach/dashboard?${q}` : '/coach/dashboard')
        return
      }
    }

    // Get athlete data
    const { data: athleteData } = await supabase
      .from('athletes')
      .select('*, profile:profiles(full_name, email, phone, created_at), created_at')
      .eq('id', athleteId)
      .single()

    if (!athleteData) {
      const p = new URLSearchParams()
      if (fromTeam) p.set('team', fromTeam)
      if (fromView) p.set('view', fromView)
      const q = p.toString()
      router.push(q ? `/coach/dashboard?${q}` : '/coach/dashboard')
      return
    }

    setAthlete(athleteData)
    setProfile(athleteData.profile)
    // Load cycle phase for female athletes who opted in and share with coach
    if (athleteData.sex === 'female' && athleteData.cycle_tracking_enabled && athleteData.last_period_start && athleteData.share_cycle_with_coach) {
      setCycleInfo(getCyclePhase(athleteData.last_period_start, athleteData.avg_cycle_length || 28))
    }

    // Get recommendations
    const { data: recsData } = await supabase
      .from('nutrition_recommendations')
      .select('*')
      .eq('athlete_id', athleteId)
      .single()

    setRecs(recsData)

    // Get meal summaries for the time range (restricted view - macros only, no meal details)
    const endDate = new Date()
    const startDate = new Date()
    startDate.setDate(startDate.getDate() - timeRange)

    // Clamp start date to athlete signup date (don't show dates before they joined)
    const athleteSignupDate = athleteData.created_at ? new Date(athleteData.created_at) : null
    if (athleteSignupDate && athleteSignupDate > startDate) {
      startDate.setTime(athleteSignupDate.getTime())
      startDate.setHours(0, 0, 0, 0)
    }

    const { data: mealSummaries } = await supabase
      .from('coach_meal_summary')
      .select('date, total_calories, total_protein, meal_count')
      .eq('athlete_id', athleteId)
      .gte('date', getLocalDateString(startDate))
      .lte('date', getLocalDateString(endDate))

    // Build daily data array (view already aggregates per day)
    const dailyMap: Record<string, { calories: number; protein: number; mealCount: number }> = {}
    for (const summary of (mealSummaries || [])) {
      dailyMap[summary.date] = {
        calories: summary.total_calories || 0,
        protein: summary.total_protein || 0,
        mealCount: summary.meal_count || 0
      }
    }

    // Only generate days from signup date (or range start) to today
    const days: DayData[] = []
    const dayMs = 1000 * 60 * 60 * 24
    const totalDaysInRange = Math.floor((endDate.getTime() - startDate.getTime()) / dayMs)
    for (let i = totalDaysInRange; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      // Skip dates before signup
      if (athleteSignupDate && d < athleteSignupDate && i > 0) continue
      const dateStr = getLocalDateString(d)
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
      const label = i === 0 ? 'Today' : i === 1 ? 'Yesterday' : `${dayNames[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}`
      const data = dailyMap[dateStr] || { calories: 0, protein: 0, mealCount: 0 }
      days.push({ date: dateStr, label, ...data })
    }
    setDailyData(days)

    // Get last 14 days of check-ins for WellnessSpotlight
    const wellnessStart = new Date()
    wellnessStart.setDate(wellnessStart.getDate() - 14)
    const { data: checkinData } = await supabase
      .from('coach_wellness_summary')
      .select('date, wellness_score, training_type, energy, stress, soreness, sleep_quality, hydration, hunger')
      .eq('athlete_id', athleteId)
      .gte('date', getLocalDateString(wellnessStart))
      .order('date', { ascending: false })
    setRecentCheckins(checkinData || [])

    setLoading(false)
  }

  // Computed stats
  const stats = useMemo(() => {
    if (dailyData.length === 0) return { daysActive: 0, compliance: 0, hasTargets: false, avgCalories: 0, avgProtein: 0, streak: 0, maxCalories: 0 }
    const activeDays = dailyData.filter(d => d.mealCount > 0)
    const daysActive = activeDays.length
    const avgCalories = activeDays.length > 0 ? Math.round(activeDays.reduce((s, d) => s + d.calories, 0) / activeDays.length) : 0
    const avgProtein = activeDays.length > 0 ? Math.round(activeDays.reduce((s, d) => s + d.protein, 0) / activeDays.length) : 0
    const maxCalories = Math.max(...dailyData.map(d => d.calories), 1)

    // Compliance: 40% logging consistency + 60% macro accuracy
    // Weighted toward results — hitting macros matters more than just tracking
    const tCal = recs?.daily_calories || 0
    const tPro = recs?.daily_protein_g || 0
    const hasTargets = tCal > 0 && tPro > 0
    let compliance = 0
    const totalDaysInPeriod = dailyData.length
    const loggingPct = totalDaysInPeriod > 0 ? daysActive / totalDaysInPeriod : 0
    if (hasTargets && daysActive > 0) {
      const compliantDays = dailyData.filter(d => {
        if (d.mealCount === 0) return false
        const calPct = d.calories / tCal
        const proPct = d.protein / tPro
        return calPct >= 0.8 && calPct <= 1.2 && proPct >= 0.8 && proPct <= 1.2
      }).length
      const adherencePct = compliantDays / daysActive
      compliance = Math.round((loggingPct * 0.4 + adherencePct * 0.6) * 100)
    } else if (hasTargets) {
      // Has targets but never logged — 0%
      compliance = 0
    } else {
      // No targets set — compliance is just logging consistency
      compliance = totalDaysInPeriod > 0 ? Math.round(loggingPct * 100) : 0
    }

    // Streak
    let streak = 0
    for (let i = dailyData.length - 1; i >= 0; i--) {
      if (dailyData[i].mealCount > 0) streak++
      else if (i < dailyData.length - 1) break // Allow today to be empty
      else continue // Skip today if empty, check yesterday
    }

    return { daysActive, compliance, hasTargets, avgCalories, avgProtein, streak, maxCalories }
  }, [dailyData, recs])

  if (loading) {
    return <RouteLoading appearance="light" compact label="Loading athlete data..." />
  }

  const targetCal = recs?.daily_calories || 0
  const targetPro = recs?.daily_protein_g || 0

  return (
    <main style={athletePageStyle} className="min-h-screen bg-[#f6f7fa] text-slate-950 [&_button]:min-h-11 [&_button]:focus-visible:outline-2 [&_button]:focus-visible:outline-offset-2 [&_button]:focus-visible:outline-purple-600 [&_input]:min-h-11 [&_select]:min-h-11">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur md:sticky md:top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4">
          <button
            onClick={() => {
              const dashUrl = (isAdmin && !cameFromCoachDashboard) ? '/admin' : '/coach/dashboard'
              const params = new URLSearchParams()
              if (fromTeam) params.set('team', fromTeam)
              if (fromView) params.set('view', fromView)
              const qs = params.toString()
              router.push(qs ? `${dashUrl}?${qs}` : dashUrl)
            }}
            className="flex items-center gap-2 min-h-11 rounded-lg text-purple-600 hover:text-purple-800 text-sm font-bold mb-2 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
            {(isAdmin && !cameFromCoachDashboard) ? 'Back to Admin Dashboard' : 'Back to Dashboard'}
          </button>
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-700"><LightningBolt className="h-6 w-4" /><span>Fuel Different <span className="font-medium">/ Athlete overview</span></span></div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <div className="w-14 h-14 rounded-2xl bg-purple-600/10 flex items-center justify-center text-purple-600 text-2xl font-black flex-shrink-0">
                {profile?.full_name?.charAt(0)?.toUpperCase() || '?'}
              </div>
              <div className="min-w-0">
                <h1 className="break-words text-3xl font-black leading-tight tracking-tight text-purple-600 sm:text-4xl">{profile?.full_name || 'Unknown'}</h1>
                <p className="text-slate-700 text-sm">
                  {formatSport(athlete?.sport)}{athlete?.position ? ` · ${athlete.position}` : ''} · {formatSeason(athlete?.season_phase)}
                </p>
              </div>
            </div>
            <Link href={`/coach/athlete/${athleteId}/resources`} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#AAFF00] px-4 py-3 text-sm font-bold text-slate-950 hover:bg-[#9aeb00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-600">
              Assign Resource
            </Link>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Athlete Info Card */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <h3 className="text-purple-600 font-extrabold text-xl tracking-tight">Athlete Info</h3>
            {profile?.id && (
              <div className="flex items-center gap-2">
                {resetSent ? (
                  <span className="text-green-800 text-sm">If eligible, a reset email has been requested.</span>
                ) : (
                  <button
                    onClick={handlePasswordReset}
                    disabled={resetSending}
                    className="text-sm px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 hover:text-purple-600 rounded-lg transition-colors disabled:opacity-50"
                  >
                    {resetSending ? 'Sending...' : '🔑 Reset Password'}
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <p className="text-slate-600 text-sm uppercase tracking-wider">Weight</p>
              <p className="text-purple-600 text-lg font-bold">{athlete?.weight_lbs ? `${athlete.weight_lbs} lbs` : 'N/A'}</p>
            </div>
            <div>
              <p className="text-slate-600 text-sm uppercase tracking-wider">Height</p>
              <p className="text-purple-600 text-lg font-bold">
                {athlete?.height_inches ? `${Math.floor(athlete.height_inches / 12)}'${athlete.height_inches % 12}"` : 'N/A'}
              </p>
            </div>
            <div>
              <p className="text-slate-600 text-sm uppercase tracking-wider">Goal</p>
              <p className="text-purple-600 text-lg font-bold">{formatGoal(athlete?.goal_phase)}</p>
            </div>
            <div>
              <p className="text-slate-600 text-sm uppercase tracking-wider">Grade</p>
              <p className="text-purple-600 text-lg font-bold">{athlete?.grade || 'N/A'}</p>
            </div>
          </div>
        </div>

        {/* Cycle Phase Indicator — only shows if athlete opted in AND shares with coach */}
        {cycleInfo && (
          <div className="border border-purple-200 bg-white rounded-2xl p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">{cycleInfo.emoji}</span>
                <div>
                  <h3 className="text-xl font-extrabold text-purple-600">{cycleInfo.label} Phase</h3>
                  <p className="text-sm text-slate-700">Day {cycleInfo.dayOfCycle} • {cycleInfo.daysUntilNextPeriod}d until next period</p>
                </div>
              </div>
              <span className="text-sm text-slate-600 italic">Shared by athlete</span>
            </div>
            <p className="text-slate-800 text-sm mt-2">{cycleInfo.description}</p>
            <div className="bg-slate-50 rounded-lg p-2 mt-2">
              <p className="text-purple-600 text-sm font-semibold">🍽 Coaching Insight: {cycleInfo.nutritionTip}</p>
            </div>
            {cycleInfo.phase === 'luteal' && (
              <p className="text-amber-800 text-sm mt-2 italic">
                Note: Weight may fluctuate 2-5 lbs due to water retention during luteal phase.
              </p>
            )}
          </div>
        )}

        <div className="grid min-w-0 gap-6 lg:grid-cols-2">
          <WellnessSpotlight checkins={recentCheckins} role="coach" appearance="light" />
          <section aria-labelledby="athlete-activity-heading" className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 id="athlete-activity-heading" className="text-xl font-extrabold tracking-tight text-purple-600">Daily activity & check-ins</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">Recent Fuel Scores and the activities shared by this athlete.</p>
            {recentCheckins.length === 0 ? (
              <p className="mt-5 rounded-xl bg-slate-50 p-4 text-base text-slate-700">No recent check-ins yet. Logged activity will appear here.</p>
            ) : (
              <div className="mt-4 divide-y divide-slate-200">
                {recentCheckins.slice(0, 7).map(checkin => {
                  const zone = checkin.wellness_score != null ? getZoneInfo(checkin.wellness_score) : null
                  const scoreColors: Record<string, string> = { 'text-green-400': 'text-green-800', 'text-blue-400': 'text-blue-800', 'text-amber-400': 'text-amber-800', 'text-red-400': 'text-red-800' }
                  return (
                    <div key={checkin.date} className="flex min-w-0 flex-wrap items-start justify-between gap-x-3 gap-y-2 py-3">
                      <div className="flex flex-wrap items-center gap-3">
                        <time dateTime={checkin.date} className="w-16 text-sm font-bold text-slate-800">{new Date(checkin.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</time>
                        <div className={zone ? scoreColors[zone.color] || 'text-slate-800' : 'text-slate-600'}>
                          <span className="text-xl font-black tabular-nums">{checkin.wellness_score ?? '—'}</span>
                          {zone && <span className="ml-2 text-sm font-semibold">{zone.label}</span>}
                        </div>
                      </div>
                      <div className="flex min-w-0 flex-wrap gap-2">
                        {checkin.training_type ? checkin.training_type.split(',').map((type: string, index: number) => (
                          <span key={index} className="max-w-full break-words rounded-lg bg-purple-600/10 px-3 py-1.5 text-sm font-semibold text-purple-600">{type.trim()}</span>
                        )) : <span className="text-sm text-slate-600">No activity logged</span>}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>

        {/* Nutrition Targets */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <h3 className="text-purple-600 font-extrabold text-xl tracking-tight">Daily Targets</h3>
            {!editingMacros ? (
              <button
                onClick={startEditMacros}
                className="px-3 py-1 text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors"
              >
                Edit Macros
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  onClick={() => setEditingMacros(false)}
                  className="px-3 py-1 text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={saveMacroOverride}
                  disabled={savingMacros}
                  className="px-3 py-1 text-sm font-semibold bg-[#AAFF00] hover:bg-[#9aeb00] disabled:bg-slate-100 text-slate-950 rounded-lg transition-colors"
                >
                  {savingMacros ? 'Saving...' : 'Save'}
                </button>
              </div>
            )}
          </div>
          {!editingMacros ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="text-center">
                <p className="text-3xl sm:text-4xl font-black tabular-nums text-purple-600">{targetCal > 0 ? targetCal : '—'}</p>
                <p className="text-slate-600 text-sm">Calories</p>
              </div>
              <div className="text-center">
                <p className="text-3xl sm:text-4xl font-black tabular-nums text-purple-600">{recs?.daily_protein_g ? `${recs.daily_protein_g}g` : '—'}</p>
                <p className="text-slate-600 text-sm">Protein</p>
              </div>
              <div className="text-center">
                <p className="text-3xl sm:text-4xl font-black tabular-nums text-purple-600">{recs?.daily_carbs_g ? `${recs.daily_carbs_g}g` : '—'}</p>
                <p className="text-slate-600 text-sm">Carbs</p>
              </div>
              <div className="text-center">
                <p className="text-3xl sm:text-4xl font-black tabular-nums text-purple-600">{recs?.daily_fat_g ? `${recs.daily_fat_g}g` : '—'}</p>
                <p className="text-slate-600 text-sm">Fat</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label className="text-slate-600 text-sm block mb-1">Calories</label>
                <input
                  type="number"
                  aria-label="Daily calories" value={macroForm.daily_calories}
                  onChange={e => setMacroForm(prev => ({ ...prev, daily_calories: parseInt(e.target.value) || 0 }))}
                  className="w-full bg-slate-100 border border-slate-300 text-slate-950 rounded-lg px-3 py-2 text-center text-lg font-bold focus:outline-none focus:border-purple-500"
                />
              </div>
              <div>
                <label className="text-slate-600 text-sm block mb-1">Protein (g)</label>
                <input
                  type="number"
                  aria-label="Daily protein in grams" value={macroForm.daily_protein_g}
                  onChange={e => setMacroForm(prev => ({ ...prev, daily_protein_g: parseInt(e.target.value) || 0 }))}
                  className="w-full bg-slate-100 border border-slate-300 text-slate-950 rounded-lg px-3 py-2 text-center text-lg font-bold focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-slate-600 text-sm block mb-1">Carbs (g)</label>
                <input
                  type="number"
                  aria-label="Daily carbs in grams" value={macroForm.daily_carbs_g}
                  onChange={e => setMacroForm(prev => ({ ...prev, daily_carbs_g: parseInt(e.target.value) || 0 }))}
                  className="w-full bg-slate-100 border border-slate-300 text-slate-950 rounded-lg px-3 py-2 text-center text-lg font-bold focus:outline-none focus:border-purple-500"
                />
              </div>
              <div>
                <label className="text-slate-600 text-sm block mb-1">Fat (g)</label>
                <input
                  type="number"
                  aria-label="Daily fat in grams" value={macroForm.daily_fat_g}
                  onChange={e => setMacroForm(prev => ({ ...prev, daily_fat_g: parseInt(e.target.value) || 0 }))}
                  className="w-full bg-slate-100 border border-slate-300 text-slate-950 rounded-lg px-3 py-2 text-center text-lg font-bold focus:outline-none focus:border-yellow-500"
                />
              </div>
            </div>
          )}
          {recs?.reasoning && recs.reasoning.startsWith('Manually') && (
            <p className="text-sm text-amber-800 mt-3 text-center"><span className="text-green-800">●</span> {recs.reasoning}</p>
          )}
        </div>

        {/* Stats Summary */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 text-center relative group">
            <p className="text-slate-700 text-sm uppercase tracking-wider">
              Compliance
              <span className="text-slate-600 cursor-help text-sm ml-1">ⓘ</span>
            </p>
            <div className="absolute bottom-full left-0 mb-2 bg-slate-100 text-slate-950 text-base px-3 py-2 rounded-lg shadow-lg opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity pointer-events-none max-w-64 w-56 whitespace-normal z-50">
              40% logging consistency + 60% macro accuracy (80–120%)
            </div>
            {stats.hasTargets ? (
              <p className={`text-3xl font-black tabular-nums mt-2 ${
                stats.compliance >= 70 ? 'text-green-800' : stats.compliance >= 40 ? 'text-amber-800' : 'text-red-800'
              }`}>{stats.compliance}%</p>
            ) : (
              <p className="text-sm text-slate-600 italic mt-2">No targets set</p>
            )}
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 text-center">
            <p className="text-slate-700 text-sm uppercase tracking-wider">Streak</p>
            <p className="text-3xl font-black tabular-nums text-purple-600 mt-1">{stats.streak} <span className="text-sm text-slate-600">days</span></p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 text-center">
            <p className="text-slate-700 text-sm uppercase tracking-wider">Days Active</p>
            <p className="text-3xl font-black tabular-nums text-purple-600 mt-1">{stats.daysActive}<span className="text-sm text-slate-600">/{dailyData.length}</span></p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 text-center">
            <p className="text-slate-700 text-sm uppercase tracking-wider">Avg Calories</p>
            <p className="text-3xl font-black tabular-nums text-purple-600 mt-1">{stats.avgCalories}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 text-center">
            <p className="text-slate-700 text-sm uppercase tracking-wider">Avg Protein</p>
            <p className="text-3xl font-black tabular-nums text-purple-600 mt-1">{stats.avgProtein}g</p>
          </div>
        </div>

        {/* Daily Calorie Chart */}
        <div className="grid min-w-0 gap-6 lg:grid-cols-2">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <h3 className="text-purple-600 font-extrabold text-xl tracking-tight">Daily Calories</h3>
              <div className="flex bg-slate-100 rounded-lg p-0.5">
                {[7, 14, 30].map(d => (
                  <button
                    key={d}
                    onClick={() => setTimeRange(d)}
                    aria-pressed={timeRange === d}
                    className={`px-3 py-1 text-sm font-semibold rounded-md transition-colors ${
                      timeRange === d ? 'bg-purple-600 text-white' : 'text-slate-700 hover:text-purple-600'
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>

            {/* Bar chart */}
            <div className="flex items-end gap-1 h-40">
              {dailyData.map((d, i) => {
                const maxVal = Math.max(stats.maxCalories, targetCal)
                const height = maxVal > 0 ? (d.calories / maxVal) * 100 : 0
                const targetLine = maxVal > 0 ? (targetCal / maxVal) * 100 : 0
                const isToday = i === dailyData.length - 1
                const hitTarget = d.calories >= targetCal * 0.8

                return (
                  <div key={d.date} tabIndex={0} role="img" aria-label={`${d.label}: ${d.calories} calories, ${d.protein}g protein, ${d.mealCount} meals`} className="h-full flex-1 flex flex-col justify-end items-center relative group rounded-sm focus-visible:outline-2 focus-visible:outline-purple-600" style={{ minWidth: 0 }}>
                    {/* Tooltip */}
                    <div className={`absolute bottom-full ${i < dailyData.length / 2 ? 'left-0' : 'right-0'} mb-2 bg-slate-100 text-slate-950 text-base px-2 py-1 rounded shadow-lg opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity pointer-events-none max-w-32 w-32 whitespace-normal z-10`}>
                      {d.label}: {d.calories} cal · {d.protein}g pro · {d.mealCount} meals
                    </div>
                    <div
                      className={`w-full rounded-t transition-all ${
                        d.mealCount === 0 ? 'bg-slate-100' :
                        hitTarget ? 'bg-green-500' :
                        d.calories > 0 ? 'bg-yellow-500' : 'bg-slate-100'
                      } ${isToday ? 'ring-2 ring-purple-500 ring-offset-1 ring-offset-white' : ''}`}
                      style={{ height: `${Math.max(height, 2)}%` }}
                    />
                  </div>
                )
              })}
            </div>

            {/* Target line label */}
            <div className="flex flex-wrap items-center gap-3 mt-4 text-sm text-slate-700">
              <div className="flex items-center gap-1">
                <span className="w-3 h-3 rounded-sm bg-green-500 inline-block" /> Hit target (80%+)
              </div>
              <div className="flex items-center gap-1">
                <span className="w-3 h-3 rounded-sm bg-yellow-500 inline-block" /> Below target
              </div>
              <div className="flex items-center gap-1">
                <span className="w-3 h-3 rounded-sm bg-slate-100 inline-block" /> No logs
              </div>
            </div>
          </div>

          {/* Daily Protein Chart */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5">
            <h3 className="text-purple-600 font-extrabold mb-4 text-xl tracking-tight">Daily Protein</h3>
            <div className="flex items-end gap-1 h-32">
              {dailyData.map((d, i) => {
                const maxPro = Math.max(...dailyData.map(x => x.protein), targetPro)
                const height = maxPro > 0 ? (d.protein / maxPro) * 100 : 0
                const hitTarget = d.protein >= targetPro * 0.8
                const isToday = i === dailyData.length - 1

                return (
                  <div key={d.date} tabIndex={0} role="img" aria-label={`${d.label}: ${d.calories} calories, ${d.protein}g protein, ${d.mealCount} meals`} className="h-full flex-1 flex flex-col justify-end items-center relative group rounded-sm focus-visible:outline-2 focus-visible:outline-purple-600" style={{ minWidth: 0 }}>
                    <div className={`absolute bottom-full ${i < dailyData.length / 2 ? 'left-0' : 'right-0'} mb-2 bg-slate-100 text-slate-950 text-base px-2 py-1 rounded shadow-lg opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity pointer-events-none max-w-32 w-32 whitespace-normal z-10`}>
                      {d.label}: {d.protein}g protein
                    </div>
                    <div
                      className={`w-full rounded-t transition-all ${
                        d.mealCount === 0 ? 'bg-slate-100' :
                        hitTarget ? 'bg-blue-500' :
                        d.protein > 0 ? 'bg-blue-500/40' : 'bg-slate-100'
                      } ${isToday ? 'ring-2 ring-purple-500 ring-offset-1 ring-offset-white' : ''}`}
                      style={{ height: `${Math.max(height, 2)}%` }}
                    />
                  </div>
                )
              })}
            </div>
            <div className="flex flex-wrap items-center gap-3 mt-4 text-sm text-slate-700">
              <div className="flex items-center gap-1">
                <span className="w-3 h-3 rounded-sm bg-blue-500 inline-block" /> Hit target (80%+)
              </div>
              <div className="flex items-center gap-1">
                <span className="w-3 h-3 rounded-sm bg-blue-500/40 inline-block" /> Below target
              </div>
            </div>
          </div>
        </div>

        {/* Daily Log History */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200">
            <h3 className="text-purple-600 font-extrabold text-xl tracking-tight">Daily Log History</h3>
          </div>
          <div className="divide-y divide-slate-200">
            {[...dailyData].reverse().slice(0, 14).map(d => {
              const calPct = targetCal > 0 ? Math.round((d.calories / targetCal) * 100) : 0
              const proPct = targetPro > 0 ? Math.round((d.protein / targetPro) * 100) : 0
              return (
                <div key={d.date} className="px-5 py-4 flex flex-wrap sm:flex-nowrap items-center gap-3 sm:gap-4">
                  <div className="w-24 flex-shrink-0">
                    <p className="text-purple-600 text-lg font-bold">{d.label}</p>
                    <p className="text-slate-600 text-sm">{d.mealCount} meal{d.mealCount !== 1 ? 's' : ''}</p>
                  </div>
                  <div className="min-w-0 basis-full sm:basis-auto flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-1 mb-2">
                        <span className="text-slate-700 text-sm">Calories</span>
                        <span className="text-slate-800 text-sm tabular-nums">{d.calories}/{targetCal}</span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-1.5">
                        <div
                          className={`h-1.5 rounded-full ${calPct >= 80 ? 'bg-green-500' : calPct > 0 ? 'bg-yellow-500' : 'bg-slate-600'}`}
                          style={{ width: `${Math.min(calPct, 100)}%` }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-1 mb-2">
                        <span className="text-slate-700 text-sm">Protein</span>
                        <span className="text-slate-800 text-sm tabular-nums">{d.protein}/{targetPro}g</span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-1.5">
                        <div
                          className={`h-1.5 rounded-full ${proPct >= 80 ? 'bg-blue-500' : proPct > 0 ? 'bg-blue-500/40' : 'bg-slate-600'}`}
                          style={{ width: `${Math.min(proPct, 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="flex-shrink-0">
                    {d.mealCount > 0 ? (
                      <span className={`text-sm font-bold ${calPct >= 80 ? 'text-green-800' : 'text-amber-800'}`}>
                        {calPct}%
                      </span>
                    ) : (
                      <span className="text-sm text-slate-600">—</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Supplements Review */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-lg">💊</span>
              <h3 className="font-extrabold text-purple-600 text-xl tracking-tight">Supplements</h3>
              {supplements.filter(s => s.status === 'pending').length > 0 && (
                <span className="bg-yellow-500/20 text-amber-800 text-sm font-semibold px-2 py-0.5 rounded-full">
                  {supplements.filter(s => s.status === 'pending').length} pending
                </span>
              )}
            </div>
          </div>
          {supplementsLoading ? (
            <div className="px-5 py-8 text-center">
              <div className="w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto" />
            </div>
          ) : supplements.length === 0 ? (
            <div className="px-5 py-8 text-center">
              <p className="text-slate-600 text-sm">No supplement requests from this athlete.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {supplements.map(s => {
                const statusStyles: Record<string, string> = {
                  pending: 'bg-yellow-500/10 text-amber-800 border-yellow-500/30',
                  approved: 'bg-green-500/10 text-green-800 border-green-500/30',
                  denied: 'bg-red-500/10 text-red-800 border-red-500/30',
                  needs_info: 'bg-blue-500/10 text-blue-800 border-blue-500/30',
                }
                const riskStyles: Record<string, string> = {
                  low: 'text-green-800',
                  moderate: 'text-amber-800',
                  high: 'text-red-800',
                  banned: 'text-red-500 font-bold',
                }
                return (
                  <div key={s.id} className="px-5 py-4">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        <h4 className="font-extrabold text-purple-600">{s.name}</h4>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          {s.brand && <span className="text-slate-700 text-sm">{s.brand}</span>}
                          {s.category && <span className="text-slate-600 text-sm capitalize">· {s.category.replace('_', ' ')}</span>}
                          {s.risk_level && <span className={`text-sm capitalize ${riskStyles[s.risk_level] || 'text-slate-700'}`}>· {s.risk_level} risk</span>}
                        </div>
                      </div>
                      <span className={`text-sm px-2.5 py-1 rounded-full border capitalize whitespace-nowrap ${statusStyles[s.status] || ''}`}>
                        {s.status.replace('_', ' ')}
                      </span>
                    </div>
                    {s.ai_explanation && (
                      <p className="text-slate-700 text-sm leading-relaxed mb-2 bg-slate-50 rounded-lg p-3">
                        <span className="text-slate-600 font-semibold">AI Review:</span> {s.ai_explanation}
                      </p>
                    )}
                    {s.reviewer_notes && (
                      <p className="text-slate-800 text-sm leading-relaxed mb-2 bg-purple-500/10 border border-purple-500/20 rounded-lg p-3">
                        <span className="text-purple-600 font-semibold">Coach Notes:</span> {s.reviewer_notes}
                      </p>
                    )}
                    {reviewingSupp === s.id ? (
                      <div className="mt-3 space-y-3">
                        <textarea
                          aria-label="Supplement review notes" value={reviewNotes}
                          onChange={e => setReviewNotes(e.target.value)}
                          placeholder="Add notes (optional)..."
                          className="w-full bg-slate-100 border border-slate-300 rounded-lg px-3 py-2 text-base text-slate-950 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500 resize-none"
                          rows={2}
                        />
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <button
                            onClick={() => reviewSupplement(s.id, 'approved')}
                            disabled={savingReview}
                            className="flex-1 px-3 py-2 bg-green-700 hover:bg-green-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors"
                          >
                            ✓ Approve
                          </button>
                          <button
                            onClick={() => reviewSupplement(s.id, 'denied')}
                            disabled={savingReview}
                            className="flex-1 px-3 py-2 bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors"
                          >
                            ✕ Deny
                          </button>
                          <button
                            onClick={() => reviewSupplement(s.id, 'needs_info')}
                            disabled={savingReview}
                            className="flex-1 px-3 py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors"
                          >
                            ? Need Info
                          </button>
                          <button
                            onClick={() => { setReviewingSupp(null); setReviewNotes('') }}
                            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold rounded-lg transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        onClick={() => { setReviewingSupp(s.id); setReviewNotes(s.reviewer_notes || '') }}
                        className="mt-2 text-sm text-purple-600 hover:text-purple-800 transition-colors"
                      >
                        {s.status === 'pending' ? 'Review this supplement' : 'Update review'}
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Body Composition / Biometric Scans */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-lg">📊</span>
              <h3 className="text-purple-600 font-extrabold text-xl tracking-tight">Body Composition</h3>
              <span className="text-slate-600 text-sm">{biometricScans.length} scan{biometricScans.length !== 1 ? 's' : ''}</span>
            </div>
            <button
              onClick={() => { setShowBiometricForm(!showBiometricForm); setBiometricForm({ ...emptyBiometricForm }); setBiometricScanPreview(null); setBiometricScanFile(null); setBiometricScanError(null) }}
              className="text-sm px-3 py-1.5 bg-[#AAFF00] hover:bg-[#9aeb00] text-slate-950 rounded-lg transition-colors"
            >
              {showBiometricForm ? 'Cancel' : '+ Add Scan'}
            </button>
          </div>

          {/* Add Scan Form */}
          {showBiometricForm && (
            <div className="px-5 py-4 border-b border-slate-200 space-y-4">
              {/* Scan Type Selector */}
              <div>
                <label className="block text-sm text-slate-700 mb-1">Scan Type</label>
                <select aria-label="Scan type" value={biometricForm.scan_type} onChange={e => setBiometricForm(prev => ({ ...prev, scan_type: e.target.value }))} className="w-full bg-slate-100 border border-slate-300 rounded-lg px-3 py-2 text-slate-950 text-base">
                  {SCAN_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
              {/* Photo Upload */}
              <div className="bg-slate-50 rounded-lg p-4 border border-dashed border-slate-300 text-center">
                <p className="text-purple-600 text-lg font-bold mb-1">📸 Scan {SCAN_TYPES.find(t => t.value === biometricForm.scan_type)?.label || 'Body Comp'} Printout (Optional)</p>
                <p className="text-slate-700 text-sm mb-3">Upload a photo of the printout and we&apos;ll extract the numbers automatically</p>
                {!biometricScanPreview ? (
                  <label className="inline-flex min-h-11 items-center cursor-pointer px-4 py-3 bg-[#AAFF00] hover:bg-[#9aeb00] text-slate-950 text-base font-bold rounded-lg transition-colors">
                    📷 Upload Photo
                    <input type="file" accept="image/*" onChange={handleBiometricPhoto} className="hidden" />
                  </label>
                ) : (
                  <div className="space-y-2">
                    <img src={biometricScanPreview} alt="Scan" className="max-h-32 mx-auto rounded-lg border border-slate-300" />
                    {biometricScanning && <div className="flex items-center justify-center gap-2 text-purple-600"><div className="animate-spin h-4 w-4 border-2 border-purple-400 border-t-transparent rounded-full"></div><span className="text-sm">Reading scan...</span></div>}
                    {biometricScanError && <p className="text-amber-800 text-sm">⚠️ {biometricScanError}</p>}
                    {!biometricScanning && !biometricScanError && <p className="text-green-800 text-sm">✅ Numbers extracted! Review below.</p>}
                    <button onClick={() => { setBiometricScanPreview(null); setBiometricScanFile(null); setBiometricScanError(null) }} className="text-slate-700 hover:text-purple-600 text-sm underline">Remove photo</button>
                  </div>
                )}
              </div>
              {/* Date */}
              <div>
                <label className="block text-sm text-slate-700 mb-1">Scan Date</label>
                <input type="date" aria-label="Scan date" value={biometricForm.scan_date} onChange={e => setBiometricForm(prev => ({ ...prev, scan_date: e.target.value }))} className="w-full bg-slate-100 border border-slate-300 rounded-lg px-3 py-2 text-slate-950 text-base" />
              </div>
              {/* Body Composition Analysis */}
              <div>
                <p className="text-sm text-slate-700 mb-2 font-semibold">Body Composition Analysis</p>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {[{k:'weight_lbs',l:'Weight (lbs)',p:'130.3'},{k:'intracellular_water_lbs',l:'ICW (lbs)',p:'36.6'},{k:'extracellular_water_lbs',l:'ECW (lbs)',p:'24.3'},{k:'dry_lean_mass_lbs',l:'Dry Lean (lbs)',p:'21.6'},{k:'body_fat_mass_lbs',l:'Body Fat Mass (lbs)',p:'47.8'},{k:'total_body_water_lbs',l:'TBW (lbs)',p:'60.8'},{k:'fat_free_mass_lbs',l:'FFM (lbs)',p:'82.5'}].map(f => (
                    <div key={f.k}>
                      <label className="block text-sm text-slate-600 mb-0.5">{f.l}</label>
                      <input type="number" step="0.1" aria-label={f.l} value={(biometricForm as any)[f.k]} onChange={e => setBiometricForm(prev => ({ ...prev, [f.k]: e.target.value }))} placeholder={f.p} className="w-full bg-slate-100 border border-slate-300 rounded-lg px-2 py-1.5 text-slate-950 text-base placeholder-slate-500" />
                    </div>
                  ))}
                </div>
              </div>
              {/* Muscle-Fat & Obesity */}
              <div>
                <p className="text-sm text-slate-700 mb-2 font-semibold">Muscle-Fat & Obesity Analysis</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {[{k:'skeletal_muscle_mass_lbs',l:'SMM (lbs)',p:'43.4'},{k:'bmi',l:'BMI',p:'24.0'},{k:'percent_body_fat',l:'PBF (%)',p:'36.7'}].map(f => (
                    <div key={f.k}>
                      <label className="block text-sm text-slate-600 mb-0.5">{f.l}</label>
                      <input type="number" step="0.1" aria-label={f.l} value={(biometricForm as any)[f.k]} onChange={e => setBiometricForm(prev => ({ ...prev, [f.k]: e.target.value }))} placeholder={f.p} className="w-full bg-slate-100 border border-slate-300 rounded-lg px-2 py-1.5 text-slate-950 text-base placeholder-slate-500" />
                    </div>
                  ))}
                </div>
              </div>
              {/* Segmental Lean */}
              <div>
                <p className="text-sm text-slate-700 mb-2 font-semibold">Segmental Lean Analysis (lbs)</p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {[{k:'seg_lean_right_arm_lbs',l:'R. Arm'},{k:'seg_lean_left_arm_lbs',l:'L. Arm'},{k:'seg_lean_trunk_lbs',l:'Trunk'},{k:'seg_lean_right_leg_lbs',l:'R. Leg'},{k:'seg_lean_left_leg_lbs',l:'L. Leg'}].map(f => (
                    <div key={f.k}>
                      <label className="block text-sm text-slate-600 mb-0.5">{f.l}</label>
                      <input type="number" step="0.1" aria-label={f.l} value={(biometricForm as any)[f.k]} onChange={e => setBiometricForm(prev => ({ ...prev, [f.k]: e.target.value }))} className="w-full bg-slate-100 border border-slate-300 rounded-lg px-2 py-1.5 text-slate-950 text-base placeholder-slate-500" />
                    </div>
                  ))}
                </div>
              </div>
              {/* ECW/TBW & Visceral Fat */}
              <div>
                <p className="text-sm text-slate-700 mb-2 font-semibold">ECW/TBW & Visceral Fat</p>
                <div className="grid grid-cols-2 gap-2">
                  {[{k:'ecw_tbw_ratio',l:'ECW/TBW',p:'0.398'},{k:'visceral_fat_area_cm2',l:'VFA (cm²)',p:'128.0'}].map(f => (
                    <div key={f.k}>
                      <label className="block text-sm text-slate-600 mb-0.5">{f.l}</label>
                      <input type="number" step="0.001" aria-label={f.l} value={(biometricForm as any)[f.k]} onChange={e => setBiometricForm(prev => ({ ...prev, [f.k]: e.target.value }))} placeholder={f.p} className="w-full bg-slate-100 border border-slate-300 rounded-lg px-2 py-1.5 text-slate-950 text-base placeholder-slate-500" />
                    </div>
                  ))}
                </div>
              </div>
              {/* Notes */}
              <div>
                <label className="block text-sm text-slate-700 mb-1">Notes</label>
                <input type="text" aria-label="Scan notes" value={biometricForm.notes} onChange={e => setBiometricForm(prev => ({ ...prev, notes: e.target.value }))} placeholder="e.g. Fasted morning scan" className="w-full bg-slate-100 border border-slate-300 rounded-lg px-3 py-2 text-slate-950 text-base placeholder-slate-500" />
              </div>
              <button onClick={saveBiometricScan} disabled={savingBiometric || biometricScanning} className="w-full px-4 py-3 bg-[#AAFF00] hover:bg-[#9aeb00] disabled:opacity-50 text-slate-950 text-base font-bold rounded-lg transition-colors">
                {savingBiometric ? 'Saving...' : '💾 Save Scan'}
              </button>
            </div>
          )}

          {/* Progress Charts */}
          {!biometricsLoading && biometricScans.length >= 1 && (
            <div className="px-5 py-4">
              <InBodyProgressCharts scans={biometricScans} compact appearance="light" />
            </div>
          )}

          {/* Scan History */}
          {biometricsLoading ? (
            <div className="p-6 text-center"><div className="w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto" /></div>
          ) : biometricScans.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-slate-600 text-sm">No body composition scans yet.</p>
              <p className="text-slate-600 text-sm mt-1">Add a scan above or the athlete can self-report from their dashboard.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {biometricScans.map((scan: any, idx: number) => {
                const prev = biometricScans[idx + 1] || null
                const fmtChg = (cur: number|null, prv: number|null, unit: string = '', invert = false) => {
                  if (cur == null || prv == null) return null
                  const diff = cur - prv
                  if (diff === 0) return { text: '—', color: 'text-slate-600' }
                  const arrow = diff > 0 ? '↑' : '↓'
                  const isGood = invert ? diff < 0 : diff > 0
                  return { text: `${arrow}${Math.abs(diff).toFixed(1)}${unit}`, color: isGood ? 'text-green-800' : 'text-red-800' }
                }
                return (
                  <div key={scan.id} className="px-5 py-4">
                    <div className="flex items-center justify-between mb-2">
                      <div>
                        <span className="text-purple-600 text-lg font-bold">{new Date(scan.scan_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                        <span className="text-slate-600 text-sm ml-2">{scan.source === 'coach' ? '👨‍🏫 Coach' : '🏃 Athlete'}{scan.notes ? ` · ${scan.notes}` : ''}</span>
                      </div>
                      <button onClick={async () => { if (confirm('Delete this scan?')) { await supabase.from('biometric_scans').delete().eq('id', scan.id); loadBiometrics() } }} aria-label="Delete scan" className="min-h-11 min-w-11 rounded-lg text-red-800 hover:bg-red-50 text-sm transition-colors">Delete</button>
                    </div>
                    {/* Body Composition */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-center text-sm">
                      {scan.weight_lbs != null && <div className="bg-slate-50 rounded-lg p-2"><p className="text-slate-600">Weight</p><p className="text-slate-950 text-xl font-black tabular-nums">{scan.weight_lbs} lbs</p>{(() => { const c = fmtChg(scan.weight_lbs, prev?.weight_lbs, ''); return c ? <p className={c.color}>{c.text}</p> : null })()}</div>}
                      {scan.body_fat_mass_lbs != null && <div className="bg-slate-50 rounded-lg p-2"><p className="text-slate-600">Body fat mass</p><p className="text-red-800 text-xl font-black tabular-nums">{scan.body_fat_mass_lbs} lbs</p>{(() => { const c = fmtChg(scan.body_fat_mass_lbs, prev?.body_fat_mass_lbs, '', true); return c ? <p className={c.color}>{c.text}</p> : null })()}</div>}
                      {scan.percent_body_fat != null && <div className="bg-slate-50 rounded-lg p-2"><p className="text-slate-600">Body fat</p><p className="text-purple-600 text-xl font-black tabular-nums">{scan.percent_body_fat}%</p>{(() => { const c = fmtChg(scan.percent_body_fat, prev?.percent_body_fat, '%', true); return c ? <p className={c.color}>{c.text}</p> : null })()}</div>}
                      {scan.skeletal_muscle_mass_lbs != null && <div className="bg-slate-50 rounded-lg p-2"><p className="text-slate-600">Skeletal muscle</p><p className="text-blue-800 text-xl font-black tabular-nums">{scan.skeletal_muscle_mass_lbs}</p>{(() => { const c = fmtChg(scan.skeletal_muscle_mass_lbs, prev?.skeletal_muscle_mass_lbs, ''); return c ? <p className={c.color}>{c.text}</p> : null })()}</div>}
                      {scan.fat_free_mass_lbs != null && <div className="bg-slate-50 rounded-lg p-2"><p className="text-slate-600">Fat-free mass</p><p className="text-green-800 text-xl font-black tabular-nums">{scan.fat_free_mass_lbs}</p></div>}
                      {scan.bmi != null && <div className="bg-slate-50 rounded-lg p-2"><p className="text-slate-600">BMI</p><p className="text-amber-800 text-xl font-black tabular-nums">{scan.bmi}</p></div>}
                      {scan.total_body_water_lbs != null && <div className="bg-slate-50 rounded-lg p-2"><p className="text-slate-600">Body water</p><p className="text-cyan-800 text-xl font-black tabular-nums">{scan.total_body_water_lbs}</p></div>}
                      {scan.ecw_tbw_ratio != null && <div className="bg-slate-50 rounded-lg p-2"><p className="text-slate-600">ECW/TBW</p><p className={`text-xl font-black tabular-nums ${scan.ecw_tbw_ratio <= 0.39 ? 'text-green-800' : 'text-amber-800'}`}>{scan.ecw_tbw_ratio}</p></div>}
                      {scan.visceral_fat_area_cm2 != null && <div className="bg-slate-50 rounded-lg p-2"><p className="text-slate-600">Visceral fat area</p><p className={`text-xl font-black tabular-nums ${scan.visceral_fat_area_cm2 <= 100 ? 'text-green-800' : scan.visceral_fat_area_cm2 <= 150 ? 'text-amber-800' : 'text-red-800'}`}>{scan.visceral_fat_area_cm2} cm²</p></div>}
                    </div>
                    {/* Segmental Lean */}
                    {(scan.seg_lean_right_arm_lbs || scan.seg_lean_trunk_lbs || scan.seg_lean_right_leg_lbs) && (
                      <div className="mt-2">
                        <p className="text-sm text-slate-600 mb-1">Segmental Lean (lbs)</p>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center text-sm">
                          <div><p className="text-slate-600">R.Arm</p><p className="text-slate-800">{scan.seg_lean_right_arm_lbs ?? '—'}</p></div>
                          <div><p className="text-slate-600">L.Arm</p><p className="text-slate-800">{scan.seg_lean_left_arm_lbs ?? '—'}</p></div>
                          <div><p className="text-slate-600">Trunk</p><p className="text-slate-800">{scan.seg_lean_trunk_lbs ?? '—'}</p></div>
                          <div><p className="text-slate-600">R.Leg</p><p className="text-slate-800">{scan.seg_lean_right_leg_lbs ?? '—'}</p></div>
                          <div><p className="text-slate-600">L.Leg</p><p className="text-slate-800">{scan.seg_lean_left_leg_lbs ?? '—'}</p></div>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Coach Notes */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <svg className="w-4 h-4 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
              <h3 className="text-purple-600 font-extrabold text-xl tracking-tight">Coach Notes</h3>
            </div>
            <span className="text-slate-600 text-sm">{notes.length} note{notes.length !== 1 ? 's' : ''}</span>
          </div>

          {/* Add Note Input */}
          <div className="px-5 py-4 border-b border-slate-200">
            <div className="flex flex-col sm:flex-row gap-3">
              <textarea
                aria-label="Private coach note" value={newNote}
                onChange={e => setNewNote(e.target.value)}
                placeholder="Add a private note about this athlete..."
                rows={2}
                className="min-w-0 flex-1 bg-white border border-slate-200 text-slate-950 rounded-lg px-4 py-2.5 text-base focus:outline-none focus:border-purple-600 placeholder-slate-500 resize-none"
                onKeyDown={e => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault()
                    addNote()
                  }
                }}
              />
              <button
                onClick={addNote}
                disabled={!newNote.trim() || savingNote}
                className="px-4 py-2 bg-[#AAFF00] hover:bg-[#9aeb00] disabled:bg-slate-100 disabled:text-slate-600 text-slate-950 text-base font-bold rounded-lg transition-colors self-end"
              >
                {savingNote ? 'Saving...' : 'Add Note'}
              </button>
            </div>
            <p className="text-slate-600 text-sm mt-1.5">Press Cmd+Enter to save. Notes are private — only you can see them.</p>
          </div>

          {/* Notes List */}
          {notesLoading ? (
            <div className="p-6 text-center">
              <div className="w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto" />
            </div>
          ) : notes.length === 0 ? (
            <div className="p-8 text-center">
              <svg className="w-8 h-8 text-slate-600 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
              <p className="text-slate-600 text-sm">No notes yet. Add your first note above.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {notes.map(n => (
                <div key={n.id} className="px-5 py-3 group hover:bg-slate-50 transition-colors">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-slate-800 text-sm whitespace-pre-wrap">{n.note}</p>
                      <p className="text-slate-600 text-sm mt-1">{formatNoteDate(n.created_at)}</p>
                    </div>
                    <button
                      onClick={() => deleteNote(n.id)}
                      className="min-h-11 min-w-11 p-2 text-slate-600 hover:text-red-800 transition-all flex-shrink-0"
                      aria-label="Delete note" title="Delete note"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Chat / Messaging */}
        {athlete && profile && currentUserId && athlete.profile_id && (
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <ChatPanel
              appearance="light"
              athleteId={athleteId}
              currentUserId={currentUserId}
              otherUserId={athlete.profile_id}
              otherUserName={profile.full_name || 'Athlete'}
              otherUserRole={athlete.user_type === 'member' ? 'General Fitness' : 'Athlete'}
              skipMarkRead
            />
          </div>
        )}
      </div>
    </main>
  )
}
