'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { getLocalDateString } from '@/lib/utils/date'
import { calculateCheckinScore } from '@/lib/fuel-score'
import { getCyclePhase, type CyclePhaseInfo } from '@/lib/cycle-tracker'
import AthleteCheckinView, { type CheckinForm } from '@/components/AthleteCheckinView'

export default function CheckInPage() {
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [userType, setUserType] = useState<'athlete' | 'member'>('athlete')
  const [alreadyCheckedIn, setAlreadyCheckedIn] = useState(false)
  const [cycleInfo, setCycleInfo] = useState<CyclePhaseInfo | null>(null)
  const [showCycleSection, setShowCycleSection] = useState(false)
  const [periodStartedToday, setPeriodStartedToday] = useState(false)
  const [previousPeriodStart, setPreviousPeriodStart] = useState<string | null>(null)

  const [form, setForm] = useState<CheckinForm>({
    bodyWeight: '',
    sleep: 5,
    soreness: 5,
    energy: 5,
    hunger: 5,
    stress: 5,
    hydration: 5,
    trainingTypes: [] as string[],
    notes: '',
  })

  // Fetch user type and existing check-in on mount
  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        const { data: athlete } = await supabase
          .from('athletes')
          .select('id, user_type, sex, cycle_tracking_enabled, last_period_start, avg_cycle_length')
          .eq('profile_id', user.id)
          .single()
        if (athlete?.user_type) setUserType(athlete.user_type as 'athlete' | 'member')
        // Load cycle tracking info for female users who opted in
        if (athlete?.cycle_tracking_enabled && athlete?.last_period_start) {
          setShowCycleSection(true)
          setPreviousPeriodStart(athlete.last_period_start)
          const phase = getCyclePhase(athlete.last_period_start, athlete.avg_cycle_length || 28)
          setCycleInfo(phase)
        }

        // Check if there's already a check-in for today
        if (athlete) {
          const today = getLocalDateString()
          const { data: existing } = await supabase
            .from('daily_checkins')
            .select('*')
            .eq('athlete_id', athlete.id)
            .eq('date', today)
            .single()

          if (existing) {
            setAlreadyCheckedIn(true)
            // Pre-fill the form with existing data
            // Convert sleep_hours back to slider value (reverse of: 3 + (slider - 1) * 0.67)
            const sleepSlider = existing.sleep_quality || Math.round(((existing.sleep_hours || 5) - 3) / 0.67 + 1)
            setForm({
              bodyWeight: existing.body_weight_lbs ? String(existing.body_weight_lbs) : '',
              sleep: Math.min(10, Math.max(1, sleepSlider)),
              soreness: existing.soreness || 5,
              energy: existing.energy || 5,
              hunger: existing.hunger || 5,
              stress: existing.stress || 5,
              hydration: existing.hydration_status || 5,
              trainingTypes: existing.training_type ? existing.training_type.split(', ') : [],
              notes: existing.notes || '',
            })
          }
        }
      }
    })()
  }, [])

  function update<K extends keyof CheckinForm>(field: K, value: CheckinForm[K]) {
    setForm(prev => ({ ...prev, [field]: value }))
  }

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
      setError('No athlete profile found. Please complete onboarding first, or contact support at kelly@crossfitironflag.com.')
      setLoading(false)
      return
    }

    const today = getLocalDateString()

    // Fuel Score v2 — check-in portion (nutrition component added live on dashboard)
    const wellnessScore = calculateCheckinScore({
      sleep: form.sleep,
      stress: form.stress,
      energy: form.energy,
      soreness: form.soreness,
      hydration: form.hydration,
      hunger: form.hunger,
    })

    // Convert sleep slider (1-10) to approximate hours for backward compatibility
    // 1-2 = ~4hrs, 3-4 = ~5hrs, 5-6 = ~6.5hrs, 7-8 = ~7.5hrs, 9-10 = ~9hrs
    const sleepHoursApprox = 3 + (form.sleep - 1) * 0.67

    const { error: upsertError } = await supabase.from('daily_checkins').upsert({
      athlete_id: athlete.id,
      date: today,
      body_weight_lbs: parseFloat(form.bodyWeight) || null,
      sleep_hours: Math.round(sleepHoursApprox * 10) / 10,
      sleep_quality: form.sleep,
      soreness: form.soreness,
      energy: form.energy,
      hunger: form.hunger,
      stress: form.stress,
      hydration_status: form.hydration,
      training_type: form.trainingTypes.length > 0 ? form.trainingTypes.join(', ') : null,
      notes: form.notes || null,
      wellness_score: wellnessScore,
    }, { onConflict: 'athlete_id,date' })

    if (upsertError) {
      console.error('[Check-in Error]', upsertError)
      // Provide more specific error messages based on the error code
      if (upsertError.code === '42501' || upsertError.message?.includes('policy')) {
        setError('Permission error: Your account may not be fully set up. Please contact your coach or support at kelly@crossfitironflag.com.')
      } else if (upsertError.code === '23503') {
        setError('Account setup incomplete. Please complete onboarding first or contact support.')
      } else if (upsertError.code === '23514') {
        setError('Invalid data detected. Please check your entries and try again.')
      } else {
        setError(`Failed to save check-in: ${upsertError.message || 'Unknown error'}. Please try again or contact support.`)
      }
      // Report the error
      try {
        fetch('/api/error-report', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'critical',
            message: `Check-in save failed: ${upsertError.message}`,
            url: '/athlete/checkin',
            userId: user?.id,
            stack: JSON.stringify(upsertError),
          }),
        }).catch(() => {})
      } catch {}
      setLoading(false)
      return
    }

    setSaved(true)
    setLoading(false)
    // The dashboard loads current data on mount; no timed pause or document
    // reload is needed after the write has completed successfully.
    router.push('/athlete/dashboard')
  }

  function toggleTraining(type: string) {
    setForm(previous => ({
      ...previous,
      trainingTypes: previous.trainingTypes.includes(type)
        ? previous.trainingTypes.filter(value => value !== type)
        : [...previous.trainingTypes, type],
    }))
  }

  async function handlePeriodStart() {
    if (periodStartedToday || !cycleInfo) return
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const today = getLocalDateString()
      await supabase.from('athletes').update({ last_period_start: today }).eq('profile_id', user.id)
      const newPhase = getCyclePhase(today, cycleInfo.dayOfCycle > 0 ? Math.round(cycleInfo.dayOfCycle + cycleInfo.daysUntilNextPeriod - 1) : 28)
      setCycleInfo(newPhase)
      setPeriodStartedToday(true)
    }
  }

  async function handlePeriodUndo() {
    if (!cycleInfo) return
    const { data: { user } } = await supabase.auth.getUser()
    if (user && previousPeriodStart) {
      await supabase.from('athletes').update({ last_period_start: previousPeriodStart }).eq('profile_id', user.id)
      const revertedPhase = getCyclePhase(previousPeriodStart, cycleInfo.dayOfCycle > 0 ? Math.round(cycleInfo.dayOfCycle + cycleInfo.daysUntilNextPeriod - 1) : 28)
      setCycleInfo(revertedPhase)
      setPeriodStartedToday(false)
    }
  }

  return (
    <AthleteCheckinView
      form={form}
      userType={userType}
      alreadyCheckedIn={alreadyCheckedIn}
      cycleInfo={cycleInfo}
      showCycleSection={showCycleSection}
      periodStartedToday={periodStartedToday}
      loading={loading}
      saved={saved}
      error={error}
      onUpdate={update}
      onToggleTraining={toggleTraining}
      onSubmit={() => { setError(null); void handleSubmit() }}
      onPeriodStart={handlePeriodStart}
      onPeriodUndo={handlePeriodUndo}
    />
  )
}
