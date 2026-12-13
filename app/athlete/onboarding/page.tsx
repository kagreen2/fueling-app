'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'
import { Button, athletePageStyle, athleteFocusStyle } from '@/components/athlete-ui'
import { getLocalDateString } from '@/lib/utils/date'
import OrgBrand from '@/components/OrgBrand'
import { ArrowLeft, ArrowRight, BarChart3, Camera, Check, Dumbbell, Hand, ImagePlus, ShieldCheck, Trophy } from 'lucide-react'

type Fuel42Status = {
  eligible: boolean
  needsBaseOnboarding: boolean
  needsChallengeIntake: boolean
  challengeIntakeComplete: boolean
  challengeProfileReady: boolean
}

// Steps change based on user type
const ATHLETE_STEPS = [
  'User type',
  'Personal info',
  'Sport & team',
  'Body stats',
  'Goals',
  'Training',
]

const MEMBER_STEPS = [
  'User type',
  'Personal info',
  'Body stats',
  'Goals',
  'Training',
]

const FUEL42_STEPS = [
  'Personal info',
  'Body stats',
  'Goals',
  'Training',
]

const fieldStyle = `w-full min-w-0 min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-950 placeholder:text-slate-500 transition-colors hover:border-slate-400 focus:border-purple-600 ${athleteFocusStyle}`
const choiceStyle = `group min-h-11 min-w-0 rounded-xl border text-left leading-relaxed transition-colors motion-reduce:transition-none ${athleteFocusStyle}`

export default function OnboardingPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createClient()
  const requestedFuel42 = searchParams.get('challenge') === 'fuel42'
  const [fuel42Status, setFuel42Status] = useState<Fuel42Status | null>(null)
  const [fuel42StatusLoading, setFuel42StatusLoading] = useState(true)
  const [fuel42StatusError, setFuel42StatusError] = useState('')
  const isFuel42 = fuel42Status?.eligible === true
  const [step, setStep] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [teamLookup, setTeamLookup] = useState<{ name: string; sport: string | null } | null>(null)
  const [teamLookupError, setTeamLookupError] = useState('')

  // InBody scan upload state
  const [inbodyScanFile, setInbodyScanFile] = useState<File | null>(null)
  const [inbodyScanPreview, setInbodyScanPreview] = useState<string | null>(null)
  const [inbodyScanning, setInbodyScanning] = useState(false)
  const [inbodyScanError, setInbodyScanError] = useState<string | null>(null)
  const [inbodyData, setInbodyData] = useState<any>(null)

  // Verify challenge access from the authenticated enrollment record. A URL parameter alone never enables FUEL 42 mode.
  useEffect(() => {
    let active = true

    async function loadFuel42Status() {
      try {
        const response = await fetch('/api/challenges/fuel42/status', { cache: 'no-store' })
        if (response.status === 401) {
          router.push('/login')
          return
        }

        const result = await response.json()
        if (!active) return

        if (!response.ok) {
          setFuel42Status(null)
          if (requestedFuel42) setFuel42StatusError(result.error || 'Unable to verify your FUEL 42 access.')
          return
        }

        setFuel42Status(result)
        if (result.eligible) {
          setForm(previous => ({ ...previous, userType: 'member' }))
          setStep(0)
        } else if (requestedFuel42) {
          setFuel42StatusError('This account is not linked to an active FUEL 42 purchase. Please use the secure setup link sent by Iron Flag Fitness.')
        }
      } catch {
        if (active && requestedFuel42) setFuel42StatusError('Unable to verify your FUEL 42 access. Please try again.')
      } finally {
        if (active) setFuel42StatusLoading(false)
      }
    }

    loadFuel42Status()
    return () => { active = false }
  }, [requestedFuel42, router])

  // Pre-fill invite code from URL params (passed from signup page)
  useEffect(() => {
    if (isFuel42) {
      setForm(prev => ({ ...prev, userType: 'member' }))
      setStep(0)
    }
    const invite = searchParams.get('invite')
    if (invite) {
      setForm(prev => ({ ...prev, inviteCode: invite.toUpperCase(), userType: 'athlete' }))
      // Auto-lookup the team
      const lookupTeam = async () => {
        const { data: team } = await supabase
          .from('teams')
          .select('name, sport')
          .eq('invite_code', invite.toUpperCase())
          .single()
        if (team) setTeamLookup(team)
      }
      lookupTeam()
    }

    // Pick up invite code from localStorage (set during signup)
    const storedInvite = localStorage.getItem('fuel_invite_code')
    if (storedInvite && !invite) {
      setForm(prev => ({ ...prev, inviteCode: storedInvite.toUpperCase() }))
      // Auto-lookup the team
      const lookupStoredTeam = async () => {
        const { data: team } = await supabase
          .from('teams')
          .select('name, sport')
          .eq('invite_code', storedInvite.toUpperCase())
          .single()
        if (team) setTeamLookup(team)
      }
      lookupStoredTeam()
      localStorage.removeItem('fuel_invite_code')
    }

    // Pick up user type from signup page selection
    const storedUserType = localStorage.getItem('fuel_user_type')
    if (!isFuel42 && (storedUserType === 'athlete' || storedUserType === 'member')) {
      setForm(prev => ({ ...prev, userType: storedUserType }))
      setStep(1) // Skip the user type step since they already chose
    }
    localStorage.removeItem('fuel_user_type')
  }, [searchParams, supabase, isFuel42])

  const [form, setForm] = useState({
    // Step 0 — User type
    userType: '' as '' | 'athlete' | 'member',
    // Step 1 — Personal
    dob: '',
    sex: '',
    phone: '',
    school: '',
    grade: '',
    smsEmailConsent: false,
    // Step 2 (athlete) — Sport
    sport: '',
    position: '',
    teamLevel: '',
    seasonPhase: '',
    inviteCode: '',
    // Step 2/3 — Body
    heightFt: '',
    heightIn: '',
    weightLbs: '',
    // Step 3/4 — Goals
    goalPhase: '',
    goalWeight: '',  // Goal weight for fitness members (lbs)
    allergies: '',
    dietaryRestrictions: '',
    // Step 4/5 — Training
    trainingSchedule: '',
    // Member-specific fields
    activityLevel: '',
    trainingStyle: [] as string[],
    // Cycle tracking (female users, opt-in)
    cycleTrackingEnabled: false,
    lastPeriodStart: '',
    avgCycleLength: '28',
    cycleShareWithCoach: false,
  })

  const STEPS = isFuel42 ? FUEL42_STEPS : form.userType === 'member' ? MEMBER_STEPS : ATHLETE_STEPS

  function toggleTrainingStyle(value: string) {
    setForm(prev => {
      const current = prev.trainingStyle as unknown as string[]
      const updated = current.includes(value)
        ? current.filter(v => v !== value)
        : [...current, value]
      return { ...prev, trainingStyle: updated }
    })
  }

  function update(field: string, value: string | boolean | string[]) {
    setForm(prev => ({ ...prev, [field]: value }))
    // Clear team lookup when invite code changes
    if (field === 'inviteCode') {
      setTeamLookup(null)
      setTeamLookupError('')
    }
  }

  async function lookupTeam() {
    if (!form.inviteCode.trim()) return
    setTeamLookupError('')
    setTeamLookup(null)

    const { data, error: err } = await supabase
      .from('teams')
      .select('name, sport')
      .eq('invite_code', form.inviteCode.trim().toUpperCase())
      .single()

    if (err || !data) {
      setTeamLookupError('No team found with that code. Check with your coach and try again.')
    } else {
      setTeamLookup({ name: data.name, sport: data.sport })
    }
  }

  function next() {
    setError('')
    setStep(s => Math.min(s + 1, STEPS.length - 1))
  }

  function back() {
    setStep(s => Math.max(s - 1, 0))
  }

  // Get the current step name to determine which content to show
  const currentStepName = STEPS[step]

  async function handleInBodyUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setInbodyScanFile(file)
    setInbodyScanPreview(URL.createObjectURL(file))
    setInbodyScanError(null)
    setInbodyScanning(true)

    try {
      const fd = new FormData()
      fd.append('photo', file)
      const res = await fetch('/api/biometrics/scan-photo', { method: 'POST', body: fd })
      const result = await res.json()

      if (!res.ok) {
        setInbodyScanError(result.error || 'Failed to read scan. You can still enter your stats manually below.')
        setInbodyScanning(false)
        return
      }

      const d = result.data
      setInbodyData(d)

      // Auto-fill weight from InBody if available
      if (d.weight_lbs) {
        update('weightLbs', Math.round(d.weight_lbs).toString())
      }

      setInbodyScanning(false)
    } catch {
      setInbodyScanError('Failed to process photo. You can still enter your stats manually below.')
      setInbodyScanning(false)
    }
  }

  async function handleSubmit() {
    setLoading(true)
    setError('')

    // Validate DOB is reasonable (between 1920 and current year)
    if (form.dob) {
      const dobYear = parseInt(form.dob.split('-')[0])
      if (isNaN(dobYear) || dobYear < 1920 || dobYear > new Date().getFullYear()) {
        setError('Please enter a valid date of birth.')
        setLoading(false)
        return
      }
    }

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push('/login'); return }

    const heightInches =
      (parseInt(form.heightFt) || 0) * 12 + (parseInt(form.heightIn) || 0)

    const { data: existing } = await supabase
      .from('athletes')
      .select('id')
      .eq('profile_id', user.id)
      .single()

    let athleteId: string

    const athleteData = {
      dob: form.dob,
      sex: form.sex,
      school: form.school || null,
      grade: form.userType === 'athlete' ? form.grade : null,
      sport: form.userType === 'athlete' ? (form.sport || null) : null,
      position: form.userType === 'athlete' ? (form.position || null) : null,
      team_level: form.userType === 'athlete' ? (form.teamLevel || null) : null,
      height_inches: heightInches,
      weight_lbs: parseFloat(form.weightLbs) || null,
      goal_phase: form.goalPhase || 'maintain_performance',
      season_phase: form.userType === 'athlete' ? (form.seasonPhase || 'offseason') : 'offseason',
      allergies: form.allergies ? form.allergies.split(',').map((s: string) => s.trim()) : [],
      dietary_restrictions: form.dietaryRestrictions ? form.dietaryRestrictions.split(',').map((s: string) => s.trim()) : [],
      training_schedule: form.trainingSchedule,
      phone: form.phone || null,
      sms_email_consent: form.smsEmailConsent,
      sms_email_consent_date: form.smsEmailConsent ? new Date().toISOString() : null,
      onboarding_complete: true,
      user_type: form.userType || 'athlete',
      activity_level: form.userType === 'member' ? (form.activityLevel || null) : null,
      training_style: form.userType === 'member' ? ((form.trainingStyle as unknown as string[]).length > 0 ? (form.trainingStyle as unknown as string[]).join(',') : null) : null,
      goal_weight_lbs: form.userType === 'member' && form.goalWeight ? parseFloat(form.goalWeight) : null,
      cycle_tracking_enabled: form.sex === 'female' ? form.cycleTrackingEnabled : false,
      last_period_start: form.cycleTrackingEnabled && form.lastPeriodStart ? form.lastPeriodStart : null,
      avg_cycle_length: form.cycleTrackingEnabled ? (parseInt(form.avgCycleLength) || 28) : null,
    }

    if (existing) {
      athleteId = existing.id
      const { error: err } = await supabase
        .from('athletes')
        .update(athleteData)
        .eq('profile_id', user.id)
      if (err) { setError(err.message); setLoading(false); return }
    } else {
      const { data: newAthlete, error: err } = await supabase
        .from('athletes')
        .insert({
          profile_id: user.id,
          ...athleteData,
        })
        .select('id')
        .single()
      if (err) { setError(err.message); setLoading(false); return }
      athleteId = newAthlete.id
    }

    // Join team if invite code was provided (athletes only)
    if (form.inviteCode.trim()) {
      try {
        const { data: team } = await supabase
          .from('teams')
          .select('id, coach_id')
          .eq('invite_code', form.inviteCode.trim().toUpperCase())
          .single()

        if (team) {
          await supabase
            .from('team_members')
            .upsert({
              team_id: team.id,
              athlete_id: athleteId,
            }, { onConflict: 'team_id,athlete_id' })

          // Auto-assign the team's coach to this athlete
          if (team.coach_id) {
            await supabase
              .from('athlete_coach_assignments')
              .upsert({
                athlete_id: athleteId,
                coach_id: team.coach_id,
              }, { onConflict: 'athlete_id' })

            // Send welcome message from coach
            try {
              const { data: coachProfile } = await supabase
                .from('profiles')
                .select('full_name, first_name')
                .eq('id', team.coach_id)
                .single()
              const coachName = coachProfile?.first_name || coachProfile?.full_name?.split(' ')[0] || 'Your coach'
              const { data: { user: currentUser } } = await supabase.auth.getUser()
              const athleteFirstName = currentUser?.user_metadata?.full_name?.split(' ')[0] || ''
              await supabase.from('chat_messages').insert({
                sender_id: team.coach_id,
                receiver_id: user.id,
                athlete_id: athleteId,
                message: `Hey${athleteFirstName ? ' ' + athleteFirstName : ''}! I'm ${coachName}, your nutrition coach. I'll be here to help you hit your goals. If you ever have questions about your macros, meals, or anything else \u2014 just message me here. Let's get after it! \u26A1`,
                read: false,
              })
            } catch (e) {
              console.error('Failed to send welcome message:', e)
            }
          }
        }
      } catch (e) {
        console.error('Error joining team:', e)
      }
    }

    // If InBody data was uploaded, save it as a biometric scan record
    if (inbodyData) {
      try {
        let photoUrl: string | null = null
        if (inbodyScanFile) {
          const fileName = `${athleteId}/${Date.now()}-${inbodyScanFile.name}`
          const { data: uploadData, error: uploadError } = await supabase.storage.from('biometric-scans').upload(fileName, inbodyScanFile)
          if (!uploadError && uploadData) {
            const { data: urlData } = supabase.storage.from('biometric-scans').getPublicUrl(uploadData.path)
            photoUrl = urlData.publicUrl
          }
        }

        const pn = (v: any) => v != null ? parseFloat(v) || null : null
        await supabase.from('biometric_scans').insert({
          athlete_id: athleteId,
          scan_date: getLocalDateString(),
          weight_lbs: pn(inbodyData.weight_lbs),
          intracellular_water_lbs: pn(inbodyData.intracellular_water_lbs),
          extracellular_water_lbs: pn(inbodyData.extracellular_water_lbs),
          dry_lean_mass_lbs: pn(inbodyData.dry_lean_mass_lbs),
          body_fat_mass_lbs: pn(inbodyData.body_fat_mass_lbs),
          total_body_water_lbs: pn(inbodyData.total_body_water_lbs),
          fat_free_mass_lbs: pn(inbodyData.fat_free_mass_lbs),
          skeletal_muscle_mass_lbs: pn(inbodyData.skeletal_muscle_mass_lbs),
          bmi: pn(inbodyData.bmi),
          percent_body_fat: pn(inbodyData.percent_body_fat),
          seg_lean_right_arm_lbs: pn(inbodyData.seg_lean_right_arm_lbs),
          seg_lean_left_arm_lbs: pn(inbodyData.seg_lean_left_arm_lbs),
          seg_lean_trunk_lbs: pn(inbodyData.seg_lean_trunk_lbs),
          seg_lean_right_leg_lbs: pn(inbodyData.seg_lean_right_leg_lbs),
          seg_lean_left_leg_lbs: pn(inbodyData.seg_lean_left_leg_lbs),
          ecw_tbw_ratio: pn(inbodyData.ecw_tbw_ratio),
          visceral_fat_area_cm2: pn(inbodyData.visceral_fat_area_cm2),
          source: 'athlete',
          entered_by: user.id,
          notes: 'Uploaded during onboarding',
          photo_url: photoUrl,
        })

        // Also update athlete record with body fat from InBody
        const updates: any = {}
        if (inbodyData.percent_body_fat) updates.body_fat_percentage = parseFloat(inbodyData.percent_body_fat)
        if (Object.keys(updates).length > 0) {
          await supabase.from('athletes').update(updates).eq('id', athleteId)
        }
      } catch (e) {
        console.error('Error saving InBody scan:', e)
      }
    }

    // Generate personalized nutrition recommendations
    // (This will automatically use InBody data if a biometric scan exists)
    try {
      await fetch('/api/recommendations/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ athleteId }),
      })
    } catch (e) {
      console.error('Error generating recommendations:', e)
    }

    // Complete a server-verified FUEL 42 enrollment after the athlete record and first InBody scan exist.
    if (isFuel42) {
      try {
        const completeResponse = await fetch('/api/challenges/fuel42/complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ athleteId }),
        })
        if (!completeResponse.ok) {
          const completeResult = await completeResponse.json()
          setError(completeResult.error || 'Your profile was saved, but FUEL 42 setup could not be completed. Please try again or ask Kelly for help.')
          setLoading(false)
          return
        }
      } catch (e) {
        console.error('Error completing FUEL 42 enrollment:', e)
        setError('Your profile was saved, but FUEL 42 setup could not be completed. Please try again or ask Kelly for help.')
        setLoading(false)
        return
      }
    }

    // Mark any pending invitations as accepted
    try {
      await fetch('/api/coach/invitation-accepted', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: '' }), // API will use auth user's email
      })
    } catch (e) {
      // Non-critical — don't block onboarding
      console.error('Error marking invitation accepted:', e)
    }

    // Send push notification to admin: new user signed up
    try {
      const athleteName = user?.user_metadata?.full_name || 'New athlete'
      await fetch('/api/notifications/push-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'new_signup',
          data: {
            athleteName,
            email: user.email,
            sport: form.sport || null,
            school: form.school || null,
          },
        }),
      })
    } catch (e) {
      // Non-critical — don't block onboarding
      console.error('Error sending new signup notification:', e)
    }

    // Send push notification to coach if athlete joined a team
    if (form.inviteCode.trim()) {
      try {
        const { data: joinedTeam } = await supabase
          .from('teams')
          .select('id, name')
          .eq('invite_code', form.inviteCode.trim().toUpperCase())
          .single()

        if (joinedTeam) {
          const athleteName = user?.user_metadata?.full_name || 'New athlete'
          await fetch('/api/notifications/push-event', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              event: 'team_join',
              data: {
                athleteName,
                teamId: joinedTeam.id,
                teamName: joinedTeam.name,
              },
            }),
          })
        }
      } catch (e) {
        console.error('Error sending team join notification:', e)
      }
    }

    router.push(isFuel42 ? '/athlete/challenge/intake' : '/athlete/dashboard')
  }

  if (fuel42StatusLoading) {
    return (
      <main style={athletePageStyle} className="flex min-h-screen items-center justify-center bg-[#f6f7fa] p-4 text-slate-950 sm:p-6">
        <div role="status" className="w-full min-w-0 max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <OrgBrand appearance="light" size="md" className="mb-6 justify-center" />
          <div aria-hidden="true" className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-purple-600 border-t-transparent motion-reduce:animate-none" />
          <p className="mt-4 text-base font-semibold text-slate-700">Checking your program access…</p>
        </div>
      </main>
    )
  }

  return (
    <main style={athletePageStyle} className="min-h-screen min-w-0 bg-[#f6f7fa] px-4 py-6 text-slate-950 [overflow-wrap:anywhere] sm:px-6 sm:py-10">
      <div className="mx-auto w-full min-w-0 max-w-2xl">
        <header className="mb-8 flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-slate-200 pb-5">
          <OrgBrand appearance="light" size="md" className="min-w-0 max-w-full" />
          <Link href="/athlete/dashboard" className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 text-sm font-bold text-purple-600 hover:bg-purple-600/10 ${athleteFocusStyle}`}>
            <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Dashboard
          </Link>
        </header>
        {isFuel42 && (
          <div role="status" className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <p className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-purple-600"><ShieldCheck aria-hidden="true" className="h-5 w-5 shrink-0" /> FUEL 42 Purchase Verified</p>
            <p className="mt-2 text-sm leading-6 text-slate-800">Your challenge access is included. Complete this regular intake with Kelly, then you’ll continue to your private FUEL 42 goals—no additional payment is required.</p>
          </div>
        )}

        {fuel42StatusError && (
          <div role="alert" className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-800">
            {fuel42StatusError}
          </div>
        )}

        {/* Welcome-back nudge for returning users */}
        {step === 0 && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-600"><Hand className="h-5 w-5" /></span>
            <div className="min-w-0">
              <p className="mt-0.5 text-sm leading-relaxed text-slate-700">
                You're almost there — just a few quick steps to unlock your personalized nutrition plan.
              </p>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="mb-7">
          <h1 className="mb-3 text-[2rem] font-black leading-[1.08] tracking-tight text-purple-600 sm:text-5xl">{isFuel42 ? 'Build Your FUEL 42 Foundation' : "Let's Get Started"}</h1>
          <p className="text-base leading-relaxed text-slate-700">{isFuel42 ? 'A few quick details will personalize your 42-day challenge.' : 'Complete your profile to unlock personalized fueling insights'}</p>
        </div>

        {/* Progress bar */}
        <section aria-label="Profile setup progress" className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-bold text-slate-700">Step <span className="text-2xl font-black text-purple-600">{step + 1}</span> of {STEPS.length}</p>
            <p className="text-base font-extrabold text-slate-950" aria-live="polite">{STEPS[step]}</p>
          </div>
          <ol className="mb-3 flex justify-between gap-2" aria-label="Setup steps">
            {STEPS.map((s, i) => (
              <li
                key={s}
                aria-current={i === step ? 'step' : undefined}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${i <= step ? 'bg-purple-600/10 text-purple-600 aria-[current=step]:bg-purple-600 aria-[current=step]:text-white' : 'bg-slate-100 text-slate-600'}`}
              >
                <span className="sr-only">{s}: step </span>{i + 1}
              </li>
            ))}
          </ol>
          <div role="progressbar" aria-label="Profile setup" aria-valuemin={0} aria-valuemax={STEPS.length} aria-valuenow={step + 1} aria-valuetext={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`} className="h-2 w-full rounded-full bg-slate-200">
            <div
              className="h-2 rounded-full bg-purple-600 transition-all duration-300 motion-reduce:transition-none"
              style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
            />
          </div>
        </section>

        {/* Form Container */}
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
          
          {/* Step: User Type Selection */}
          {currentStepName === 'User type' && (
            <div className="flex min-w-0 flex-col gap-5">
              <h2 className="mb-1 text-2xl font-extrabold tracking-tight text-purple-600 sm:text-3xl">Welcome to Fuel Different</h2>
              <p className="text-slate-700 text-sm">How would you like to use the app?</p>
              
              <button
                type="button"
                onClick={() => { update('userType', 'athlete'); next() }}
                aria-pressed={form.userType === 'athlete'}
                className={`${choiceStyle} w-full px-4 py-5 sm:px-5 ${
                  form.userType === 'athlete'
                    ? 'border-purple-600 bg-purple-600/10 text-purple-600'
                    : 'border-slate-300 bg-white text-slate-950 hover:border-purple-600 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start gap-3 sm:gap-4">
                  <div aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-600">
                    <Trophy className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-extrabold text-lg">Athlete</div>
                    <div className="text-sm text-slate-700">I play a sport and want sport-specific nutrition guidance</div>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => { update('userType', 'member'); next() }}
                aria-pressed={form.userType === 'member'}
                className={`${choiceStyle} w-full px-4 py-5 sm:px-5 ${
                  form.userType === 'member'
                    ? 'border-purple-600 bg-purple-600/10 text-purple-600'
                    : 'border-slate-300 bg-white text-slate-950 hover:border-purple-600 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start gap-3 sm:gap-4">
                  <div aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-600">
                    <Dumbbell className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-extrabold text-lg">General Fitness</div>
                    <div className="text-sm text-slate-700">I train at the gym and want personalized nutrition coaching</div>
                  </div>
                </div>
              </button>
            </div>
          )}

          {/* Step: Personal info */}
          {currentStepName === 'Personal info' && (
            <div className="flex min-w-0 flex-col gap-5">
              <h2 className="mb-1 text-2xl font-extrabold tracking-tight text-purple-600 sm:text-3xl">Personal info</h2>
              
              <div>
                <label htmlFor="onboarding-dob" className="text-slate-950 text-base font-bold mb-2 block">Date of birth</label>
                <input id="onboarding-dob" type="date" value={form.dob} onChange={e => update('dob', e.target.value)} min="1920-01-01" max="2020-12-31" className={fieldStyle} required />
              </div>

              <div>
                <label htmlFor="onboarding-sex" className="text-slate-950 text-base font-bold mb-2 block">Sex</label>
                <select id="onboarding-sex" value={form.sex} onChange={e => update('sex', e.target.value)} className={fieldStyle}>
                  <option value="">Select...</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
              </div>

              <div>
                <label htmlFor="onboarding-phone" className="text-slate-950 text-base font-bold mb-2 block">Phone number</label>
                <input id="onboarding-phone" type="tel" value={form.phone} onChange={e => update('phone', e.target.value)} placeholder="(555) 123-4567" className={fieldStyle} />
                <p className="text-slate-600 text-sm mt-1">Used for account recovery and optional reminders</p>
              </div>

              {form.userType === 'athlete' && (
                <>
                  <div>
                    <label htmlFor="onboarding-school" className="text-slate-950 text-base font-bold mb-2 block">School</label>
                    <input id="onboarding-school" type="text" value={form.school} onChange={e => update('school', e.target.value)} placeholder="School name" className={fieldStyle} />
                  </div>

                  <div>
                    <label htmlFor="onboarding-grade" className="text-slate-950 text-base font-bold mb-2 block">Grade</label>
                    <select id="onboarding-grade" value={form.grade} onChange={e => update('grade', e.target.value)} className={fieldStyle}>
                      <option value="">Select...</option>
                      {['7th','8th','Freshman','Sophomore','Junior','Senior','College Freshman','College Sophomore','College Junior','College Senior'].map(g => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {/* SMS & Email Consent */}
              <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <label className="flex min-h-11 items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.smsEmailConsent}
                    onChange={e => setForm(prev => ({ ...prev, smsEmailConsent: e.target.checked }))}
                    className={`mt-1 h-5 w-5 shrink-0 rounded border-slate-300 accent-purple-600 ${athleteFocusStyle}`}
                  />
                  <span className="text-sm text-slate-700 leading-relaxed">
                    I agree to receive text (SMS) and email messages from Fuel Different, including nutrition reminders, check-in nudges, and program updates. Message frequency varies. Message & data rates may apply. Reply STOP to unsubscribe at any time.
                  </span>
                </label>
              </div>
            </div>
          )}

          {/* Step: Sport & team (athletes only) */}
          {currentStepName === 'Sport & team' && (
            <div className="flex min-w-0 flex-col gap-5">
              <h2 className="mb-1 text-2xl font-extrabold tracking-tight text-purple-600 sm:text-3xl">Sport & team</h2>
              
              <div>
                <label htmlFor="onboarding-sport" className="text-slate-950 text-base font-bold mb-2 block">Sport</label>
                <select id="onboarding-sport" value={form.sport} onChange={e => update('sport', e.target.value)} className={fieldStyle}>
                  <option value="">Select sport...</option>
                  <option value="baseball">Baseball</option>
                  <option value="basketball">Basketball</option>
                  <option value="cheerleading_dance">Cheerleading / Dance</option>
                  <option value="cross_country">Cross Country</option>
                  <option value="football">Football</option>
                  <option value="hockey">Hockey</option>
                  <option value="lacrosse">Lacrosse</option>
                  <option value="soccer">Soccer</option>
                  <option value="softball">Softball</option>
                  <option value="swimming">Swimming</option>
                  <option value="tennis">Tennis</option>
                  <option value="track_and_field">Track & Field</option>
                  <option value="volleyball">Volleyball</option>
                  <option value="wrestling">Wrestling</option>
                </select>
              </div>

              <div>
                <label htmlFor="onboarding-position" className="text-slate-950 text-base font-bold mb-2 block">Position</label>
                <input id="onboarding-position" type="text" value={form.position} onChange={e => update('position', e.target.value)} placeholder="e.g. Quarterback, Forward..." className={fieldStyle} />
              </div>

              <div>
                <label htmlFor="onboarding-teamLevel" className="text-slate-950 text-base font-bold mb-2 block">Team level</label>
                <select id="onboarding-teamLevel" value={form.teamLevel} onChange={e => update('teamLevel', e.target.value)} className={fieldStyle}>
                  <option value="">Select...</option>
                  <option value="youth">Youth</option>
                  <option value="middle_school">Middle School</option>
                  <option value="jv">JV</option>
                  <option value="varsity">Varsity</option>
                  <option value="college">College</option>
                </select>
              </div>

              <div>
                <label htmlFor="onboarding-seasonPhase" className="text-slate-950 text-base font-bold mb-2 block">Season phase</label>
                <select id="onboarding-seasonPhase" value={form.seasonPhase} onChange={e => update('seasonPhase', e.target.value)} className={fieldStyle}>
                  <option value="">Select...</option>
                  <option value="offseason">Offseason</option>
                  <option value="preseason">Preseason</option>
                  <option value="in_season">In season</option>
                  <option value="postseason">Postseason</option>
                  <option value="summer">Summer</option>
                </select>
              </div>

              {/* Team Invite Code */}
              <div className="mt-2 pt-5 border-t border-slate-200">
                <label htmlFor="onboarding-inviteCode" className="text-slate-950 text-base font-bold mb-1 block">Team invite code <span className="text-slate-600">(optional)</span></label>
                <p className="text-slate-600 text-sm mb-2">If your coach gave you a team code, enter it here to join their team.</p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input id="onboarding-inviteCode"
                    type="text"
                    value={form.inviteCode}
                    onChange={e => update('inviteCode', e.target.value.toUpperCase())}
                    placeholder="e.g. TEAM-ABC123"
                    maxLength={20}
                    className={`${fieldStyle} flex-1 uppercase tracking-wider font-mono`}
                  />
                  <Button
                    type="button"
                    onClick={lookupTeam}
                    disabled={!form.inviteCode.trim()}
                    variant="secondary" className="shrink-0"
                  >
                    Verify
                  </Button>
                </div>
                {teamLookup && (
                  <div role="status" className="mt-2 flex items-center gap-2 bg-green-50 border border-green-200 text-green-800 text-sm px-3 py-2 rounded-lg">
                    <Check aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span>Joining <strong>{teamLookup.name}</strong>{teamLookup.sport ? ` — ${teamLookup.sport.replace(/_/g, ' ')}` : ''}</span>
                  </div>
                )}
                {teamLookupError && (
                  <div role="alert" className="mt-2 text-red-800 text-sm leading-relaxed px-1">
                    {teamLookupError}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Step: Body stats */}
          {currentStepName === 'Body stats' && (
            <div className="flex min-w-0 flex-col gap-5">
              <h2 className="mb-1 text-2xl font-extrabold tracking-tight text-purple-600 sm:text-3xl">Body stats</h2>
              <p className="text-slate-700 text-sm">Used to calculate your personal fueling targets.</p>

              {/* InBody scan upload — optional */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
                <div className="flex items-start gap-3 mb-3">
                  <div aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-600"><BarChart3 className="h-5 w-5" /></div>
                  <div className="min-w-0">
                    <p className="text-purple-600 font-extrabold text-lg">Have an InBody scan?</p>
                    <p className="text-slate-700 text-sm leading-relaxed mt-1">Upload a photo of your InBody printout for the most accurate macro targets. This is optional — you can skip and enter your stats manually.</p>
                    <p className="text-slate-700 text-sm mt-3 leading-relaxed">By uploading your InBody scan, you consent to Fuel Different collecting, processing, and securely storing your body composition data to provide personalized nutrition recommendations. This data is shared only with your assigned coach and is never sold to third parties. You may request deletion at any time. <a href="/privacy" target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-11 items-center rounded text-purple-600 font-semibold underline underline-offset-4 ${athleteFocusStyle}`}>Privacy Policy</a></p>
                  </div>
                </div>

                {!inbodyScanPreview && !inbodyData && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <label className="relative flex min-h-11 min-w-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-3 transition-colors hover:border-purple-600 hover:bg-purple-600/5 focus-within:ring-2 focus-within:ring-purple-600 focus-within:ring-offset-2 focus-within:ring-offset-white">
                      <Camera aria-hidden="true" className="h-5 w-5 shrink-0 text-purple-600" />
                      <span className="text-sm text-slate-800 font-bold">Take Photo</span>
                      <input type="file" accept="image/*" capture="environment" onChange={handleInBodyUpload} className="sr-only" />
                    </label>
                    <label className="relative flex min-h-11 min-w-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-3 transition-colors hover:border-purple-600 hover:bg-purple-600/5 focus-within:ring-2 focus-within:ring-purple-600 focus-within:ring-offset-2 focus-within:ring-offset-white">
                      <ImagePlus aria-hidden="true" className="h-5 w-5 shrink-0 text-purple-600" />
                      <span className="text-sm text-slate-800 font-bold">Photo Library</span>
                      <input type="file" accept="image/*" onChange={handleInBodyUpload} className="sr-only" />
                    </label>
                  </div>
                )}

                {inbodyScanning && (
                  <div role="status" className="flex items-center justify-center gap-2 py-3 text-purple-600">
                    <div className="animate-spin h-4 w-4 shrink-0 border-2 border-purple-600 border-t-transparent rounded-full motion-reduce:animate-none"></div>
                    <span className="text-sm">Reading your InBody scan...</span>
                  </div>
                )}

                {inbodyScanError && (
                  <div role="alert" className="mt-2 bg-red-50 border border-red-200 text-red-800 text-sm px-3 py-2 rounded-lg">
                    {inbodyScanError}
                  </div>
                )}

                {inbodyData && !inbodyScanning && (
                  <div className="mt-2">
                    <div role="status" className="flex items-center gap-2 bg-green-50 border border-green-200 text-green-800 text-sm px-3 py-2 rounded-lg mb-3">
                      <Check aria-hidden="true" className="h-4 w-4 shrink-0" />
                      <span>InBody data extracted successfully!</span>
                    </div>
                    <div className="grid grid-cols-1 gap-3 text-sm min-[400px]:grid-cols-2">
                      {inbodyData.weight_lbs && (
                        <div className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-3">
                          <div className="text-slate-600 text-xs">Weight</div>
                          <div className="text-purple-600 text-2xl font-black tracking-tight">{Math.round(inbodyData.weight_lbs)} lbs</div>
                        </div>
                      )}
                      {inbodyData.percent_body_fat && (
                        <div className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-3">
                          <div className="text-slate-600 text-xs">Body Fat</div>
                          <div className="text-purple-600 text-2xl font-black tracking-tight">{inbodyData.percent_body_fat}%</div>
                        </div>
                      )}
                      {inbodyData.skeletal_muscle_mass_lbs && (
                        <div className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-3">
                          <div className="text-slate-600 text-xs">Skeletal Muscle</div>
                          <div className="text-purple-600 text-2xl font-black tracking-tight">{Math.round(inbodyData.skeletal_muscle_mass_lbs * 10) / 10} lbs</div>
                        </div>
                      )}
                      {inbodyData.fat_free_mass_lbs && (
                        <div className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-3">
                          <div className="text-slate-600 text-xs">Fat-Free Mass</div>
                          <div className="text-purple-600 text-2xl font-black tracking-tight">{Math.round(inbodyData.fat_free_mass_lbs * 10) / 10} lbs</div>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => { setInbodyData(null); setInbodyScanFile(null); setInbodyScanPreview(null); setInbodyScanError(null) }}
                      className={`mt-3 min-h-11 rounded-xl px-2 py-2 text-sm font-bold text-purple-600 underline underline-offset-4 hover:bg-purple-600/10 ${athleteFocusStyle}`}
                    >
                      Remove scan &amp; enter manually
                    </button>
                  </div>
                )}
              </div>

              {/* Manual entry fields — always shown */}
              <fieldset className="min-w-0">
                <legend className="mb-2 text-base font-bold text-slate-950">Height</legend>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex-1">
                    <label htmlFor="onboarding-heightFt" className="mb-2 block text-sm font-semibold text-slate-700">Feet</label>
                    <input id="onboarding-heightFt" type="number" value={form.heightFt} onChange={e => update('heightFt', e.target.value)} placeholder="Ft" className={fieldStyle} />
                  </div>
                  <div className="flex-1">
                    <label htmlFor="onboarding-heightIn" className="mb-2 block text-sm font-semibold text-slate-700">Inches</label>
                    <input id="onboarding-heightIn" type="number" value={form.heightIn} onChange={e => update('heightIn', e.target.value)} placeholder="In" className={fieldStyle} />
                  </div>
                </div>
              </fieldset>

              <div>
                <label htmlFor="onboarding-weightLbs" className="text-slate-950 text-base font-bold mb-2 block">Current weight (lbs){inbodyData?.weight_lbs ? ' — auto-filled from InBody' : ''}</label>
                <input id="onboarding-weightLbs" type="number" value={form.weightLbs} onChange={e => update('weightLbs', e.target.value)} placeholder="185" className={fieldStyle} />
              </div>
            </div>
          )}

          {/* Step: Goals */}
          {currentStepName === 'Goals' && (
            <div className="flex min-w-0 flex-col gap-5">
              <h2 className="mb-1 text-2xl font-extrabold tracking-tight text-purple-600 sm:text-3xl">Your goal</h2>
              
              <div>
                <p id="onboarding-primary-goal" className="text-slate-950 text-base font-bold mb-3 block">Primary goal</p>
                <div role="group" aria-labelledby="onboarding-primary-goal" className="flex flex-col gap-2">
                  {form.userType === 'athlete' ? (
                    // Athlete goals
                    [
                      { value: 'gain_lean_mass', label: 'Gain lean mass', desc: 'Build muscle while minimizing fat' },
                      { value: 'lose_body_fat', label: 'Lose body fat', desc: 'Reduce fat while keeping muscle' },
                      { value: 'maintain_performance', label: 'Maintain & perform', desc: 'Fuel training without changing weight' },
                      { value: 'in_season_maintenance', label: 'In-season maintenance', desc: 'Stay fueled and recovered during season' },
                      { value: 'recover_rebuild', label: 'Recover & rebuild', desc: 'Coming back from injury or offseason' },
                    ].map(g => (
                      <button
                        key={g.value}
                        type="button"
                        onClick={() => update('goalPhase', g.value)}
                        aria-pressed={form.goalPhase === g.value}
                        className={`${choiceStyle} w-full px-4 py-3 ${
                          form.goalPhase === g.value
                            ? 'border-purple-600 bg-purple-600/10 text-purple-600'
                            : 'border-slate-300 bg-white text-slate-950 hover:border-purple-600 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex min-w-0 items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="font-bold">{g.label}</div>
                            <div className="text-sm text-slate-600">{g.desc}</div>
                          </div>
                          <Check aria-hidden="true" className="invisible mt-1 h-5 w-5 shrink-0 text-purple-600 group-aria-pressed:visible" />
                        </div>
                      </button>
                    ))
                  ) : (
                    // General fitness goals
                    [
                      { value: 'lose_body_fat', label: 'Lose body fat', desc: 'Reduce fat while preserving muscle' },
                      { value: 'gain_lean_mass', label: 'Build muscle', desc: 'Gain lean mass and strength' },
                      { value: 'maintain_performance', label: 'Maintain weight', desc: 'Stay at current weight while improving fitness' },
                      { value: 'recover_rebuild', label: 'Improve overall health', desc: 'Better energy, recovery, and general wellness' },
                    ].map(g => (
                      <button
                        key={g.value}
                        type="button"
                        onClick={() => update('goalPhase', g.value)}
                        aria-pressed={form.goalPhase === g.value}
                        className={`${choiceStyle} w-full px-4 py-3 ${
                          form.goalPhase === g.value
                            ? 'border-purple-600 bg-purple-600/10 text-purple-600'
                            : 'border-slate-300 bg-white text-slate-950 hover:border-purple-600 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex min-w-0 items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="font-bold">{g.label}</div>
                            <div className="text-sm text-slate-600">{g.desc}</div>
                          </div>
                          <Check aria-hidden="true" className="invisible mt-1 h-5 w-5 shrink-0 text-purple-600 group-aria-pressed:visible" />
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>

              {form.userType === 'member' && (
                <div>
                  <label htmlFor="onboarding-goalWeight" className="text-slate-950 text-base font-bold mb-2 block">Goal weight (lbs) <span className="text-slate-600">(optional)</span></label>
                  <input id="onboarding-goalWeight" type="number" value={form.goalWeight} onChange={e => update('goalWeight', e.target.value)} placeholder="e.g. 165" className={fieldStyle} />
                  <p className="text-slate-600 text-sm mt-1">We'll track your progress toward this weight in your Body Comp tab.</p>
                </div>
              )}

              {/* Cycle Tracking Opt-in — Female users only */}
              {form.sex === 'female' && (
                <div className="rounded-xl border border-purple-600/20 bg-purple-600/5 p-4 space-y-4">
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => update('cycleTrackingEnabled', !form.cycleTrackingEnabled)}
                      role="switch"
                      aria-checked={form.cycleTrackingEnabled}
                      aria-labelledby="onboarding-cycleTrackingEnabled-label"
                      className={`${athleteFocusStyle} min-h-11 w-11 rounded-xl border-2 flex items-center justify-center shrink-0 transition-colors ${
                        form.cycleTrackingEnabled
                          ? 'bg-purple-600 border-purple-600'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {form.cycleTrackingEnabled && (
                        <Check aria-hidden="true" className="h-5 w-5 text-white" strokeWidth={3} />
                      )}
                    </button>
                    <div>
                      <p id="onboarding-cycleTrackingEnabled-label" className="text-slate-950 text-base font-bold">Enable cycle-based nutrition tracking</p>
                      <p className="text-slate-700 text-sm mt-1 leading-relaxed">
                        Your menstrual cycle affects your metabolism, energy, and macro needs. We can optimize your nutrition recommendations based on your cycle phase. <span className="text-purple-600">This data is private and only visible to you unless you choose to share it.</span>
                      </p>
                    </div>
                  </div>
                  {form.cycleTrackingEnabled && (
                    <div className="space-y-3 pt-2 border-t border-purple-600/20">
                      <div>
                        <label htmlFor="onboarding-lastPeriodStart" className="text-slate-950 text-sm font-bold mb-1 block">When did your last period start?</label>
                        <input id="onboarding-lastPeriodStart"
                          type="date"
                          value={form.lastPeriodStart}
                          onChange={e => update('lastPeriodStart', e.target.value)}
                          className={fieldStyle}
                        />
                      </div>
                      <div>
                        <label htmlFor="onboarding-avgCycleLength" className="text-slate-950 text-sm font-bold mb-1 block">Average cycle length (days)</label>
                        <input id="onboarding-avgCycleLength"
                          type="number"
                          value={form.avgCycleLength}
                          onChange={e => update('avgCycleLength', e.target.value)}
                          placeholder="28"
                          min="21"
                          max="40"
                          className={fieldStyle}
                        />
                        <p className="text-slate-600 text-sm mt-1">Most cycles are 24-35 days. Default is 28.</p>
                      </div>
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => update('cycleShareWithCoach', !form.cycleShareWithCoach)}
                          role="switch"
                          aria-checked={form.cycleShareWithCoach}
                          aria-labelledby="onboarding-cycleShareWithCoach-label"
                          className={`${athleteFocusStyle} min-h-11 w-11 rounded-xl border-2 flex items-center justify-center shrink-0 transition-colors ${
                            form.cycleShareWithCoach
                              ? 'bg-purple-600 border-purple-600'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {form.cycleShareWithCoach && (
                            <Check aria-hidden="true" className="h-5 w-5 text-white" strokeWidth={3} />
                          )}
                        </button>
                        <p id="onboarding-cycleShareWithCoach-label" className="text-slate-700 text-sm leading-relaxed">
                          Share cycle phase with my coach <span className="text-slate-600">(optional — helps them understand energy fluctuations)</span>
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label htmlFor="onboarding-allergies" className="text-slate-950 text-base font-bold mb-2 block">Allergies <span className="text-slate-600">(comma separated)</span></label>
                <input id="onboarding-allergies" type="text" value={form.allergies} onChange={e => update('allergies', e.target.value)} placeholder="e.g. peanuts, shellfish" className={fieldStyle} />
              </div>

              <div>
                <label htmlFor="onboarding-dietaryRestrictions" className="text-slate-950 text-base font-bold mb-2 block">Dietary restrictions <span className="text-slate-600">(comma separated)</span></label>
                <input id="onboarding-dietaryRestrictions" type="text" value={form.dietaryRestrictions} onChange={e => update('dietaryRestrictions', e.target.value)} placeholder="e.g. vegetarian, gluten-free" className={fieldStyle} />
              </div>
            </div>
          )}

          {/* Step: Training */}
          {currentStepName === 'Training' && (
            <div className="flex min-w-0 flex-col gap-5">
              <h2 className="mb-1 text-2xl font-extrabold tracking-tight text-purple-600 sm:text-3xl">Training</h2>

              {form.userType === 'member' && (
                <>
                  <div>
                    <p id="onboarding-activity-level" className="text-slate-950 text-base font-bold mb-3 block">Activity level</p>
                    <div role="group" aria-labelledby="onboarding-activity-level" className="flex flex-col gap-2">
                      {[
                        { value: 'sedentary', label: 'Sedentary', desc: 'Desk job, little to no exercise' },
                        { value: 'lightly_active', label: 'Lightly active', desc: 'Light exercise 1-3 days/week' },
                        { value: 'moderately_active', label: 'Moderately active', desc: 'Moderate exercise 3-5 days/week' },
                        { value: 'very_active', label: 'Very active', desc: 'Hard exercise 6-7 days/week' },
                        { value: 'extremely_active', label: 'Extremely active', desc: 'Very hard exercise, physical job, or 2x/day training' },
                      ].map(a => (
                        <button
                          key={a.value}
                          type="button"
                          onClick={() => update('activityLevel', a.value)}
                          aria-pressed={form.activityLevel === a.value}
                          className={`${choiceStyle} w-full px-4 py-3 ${
                            form.activityLevel === a.value
                              ? 'border-purple-600 bg-purple-600/10 text-purple-600'
                              : 'border-slate-300 bg-white text-slate-950 hover:border-purple-600 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex min-w-0 items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="font-bold">{a.label}</div>
                              <div className="text-sm text-slate-600">{a.desc}</div>
                            </div>
                            <Check aria-hidden="true" className="invisible mt-1 h-5 w-5 shrink-0 text-purple-600 group-aria-pressed:visible" />
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p id="onboarding-training-style" className="text-slate-950 text-base font-bold mb-3 block">Training style <span className="text-slate-600 font-normal">(select all that apply)</span></p>
                    <div role="group" aria-labelledby="onboarding-training-style" className="flex flex-col gap-2">
                      {[
                        { value: 'strength', label: 'Strength Training', desc: 'Weightlifting, powerlifting, bodybuilding' },
                        { value: 'crossfit', label: 'High Intensity Interval Training (HIIT)', desc: 'CrossFit, bootcamps, functional fitness' },
                        { value: 'cardio', label: 'Cardio / Endurance', desc: 'Running, cycling, swimming' },
                        { value: 'mixed', label: 'Mixed / General Fitness', desc: 'Combination of strength and cardio' },
                        { value: 'yoga_pilates', label: 'Yoga / Pilates', desc: 'Flexibility, mobility, and bodyweight' },
                        { value: 'dance', label: 'Dance', desc: 'Hip hop, pole, dance classes, Zumba' },
                      ].map(t => (
                        <button
                          key={t.value}
                          type="button"
                          onClick={() => toggleTrainingStyle(t.value)}
                          aria-pressed={(form.trainingStyle as unknown as string[]).includes(t.value)}
                          className={`${choiceStyle} w-full px-4 py-3 ${
                            (form.trainingStyle as unknown as string[]).includes(t.value)
                              ? 'border-purple-600 bg-purple-600/10 text-purple-600'
                              : 'border-slate-300 bg-white text-slate-950 hover:border-purple-600 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex min-w-0 items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="font-bold">{t.label}</div>
                              <div className="text-sm text-slate-600">{t.desc}</div>
                              <span aria-hidden="true" className="hidden text-xs font-bold text-purple-600 group-aria-pressed:inline">Selected</span>
                            </div>
                            <span aria-hidden="true" className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-purple-600 group-aria-pressed:border-purple-600 group-aria-pressed:bg-purple-600 group-aria-pressed:text-white">
                              <Check className="invisible h-4 w-4 group-aria-pressed:visible" strokeWidth={3} />
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              <div>
                <p id="onboarding-training-frequency" className="text-slate-950 text-base font-bold mb-3 block">Training frequency</p>
                <p className="text-slate-700 text-sm mb-3">How many days per week do you train?</p>
                <div role="group" aria-labelledby="onboarding-training-frequency" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {(form.userType === 'member' ? ['1', '2', '3', '4', '5', '6', '7'] : ['3', '4', '5', '6', '7']).map(days => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => update('trainingSchedule', days)}
                      aria-pressed={form.trainingSchedule === days}
                      className={`${athleteFocusStyle} min-h-11 py-3 rounded-xl border text-xl font-black transition-colors ${
                        form.trainingSchedule === days
                          ? 'border-purple-600 bg-purple-600/10 text-purple-600'
                          : 'border-slate-300 bg-white text-slate-950 hover:border-purple-600 hover:bg-slate-50'
                      }`}
                    >
                      {days}x
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Error message */}
          {error && (
            <div role="alert" className="bg-red-50 border border-red-200 text-red-800 text-sm px-4 py-3 rounded-lg mt-4">
              {error}
            </div>
          )}

          {/* Navigation buttons */}
          <div className="mt-8 flex flex-wrap gap-3 border-t border-slate-200 pt-5">
            {step > 0 && currentStepName !== 'User type' && (
              <Button
                variant="secondary"
                onClick={back}
                className="min-w-24 flex-1 basis-24 whitespace-nowrap"
              >
                <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" /> Back
              </Button>
            )}
            {currentStepName !== 'User type' && (
              step < STEPS.length - 1 ? (
                <Button
                  onClick={next}
                  className="min-w-0 flex-1 basis-36"
                >
                  Next <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
                </Button>
              ) : (
                <Button
                  onClick={handleSubmit}
                  disabled={loading}
                  aria-busy={loading}
                  className="min-w-0 flex-1 basis-36"
                >
                  {loading ? 'Completing...' : 'Complete Profile'}
                </Button>
              )
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
