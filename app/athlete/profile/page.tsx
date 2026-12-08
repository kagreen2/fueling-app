'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { PushNotificationToggle } from '@/components/PushNotificationManager'
import { Button, Card, CardHeader, CardContent, Input, athletePageStyle, athleteFocusStyle } from '@/components/athlete-ui'

interface ProfileData {
  id: string
  full_name: string
  email: string
  phone: string | null
  avatar_url: string | null
  role: string
  subscription_status: string | null
  created_at: string
}

interface AthleteData {
  id: string
  dob: string | null
  sex: string | null
  grade: string | null
  height_inches: number | null
  weight_lbs: number | null
  goal_phase: string | null
  season_phase: string | null
  school: string | null
  sport: string | null
  position: string | null
  team_level: string | null
  allergies: string[]
  dietary_restrictions: string[]
  training_schedule: string | null
  onboarding_complete: boolean
  user_type: string | null
  activity_level: string | null
  training_style: string | null
  cycle_tracking_enabled: boolean | null
  last_period_start: string | null
  avg_cycle_length: number | null
  share_cycle_with_coach: boolean | null
}

interface NutritionRecs {
  daily_calories: number
  daily_protein_g: number
  daily_carbs_g: number
  daily_fat_g: number
}

const GOAL_LABELS: Record<string, string> = {
  maintain_performance: 'Maintain Performance',
  build_muscle: 'Build Muscle',
  lose_body_fat: 'Lose Body Fat',
  recover_rebuild: 'Recover & Rebuild',
  increase_energy: 'Increase Energy',
}

const SEASON_LABELS: Record<string, string> = {
  offseason: 'Offseason',
  preseason: 'Preseason',
  in_season: 'In-Season',
  postseason: 'Postseason',
}

const SPORT_LABELS: Record<string, string> = {
  football: 'Football',
  boys_lacrosse: 'Boys Lacrosse',
  girls_lacrosse: 'Girls Lacrosse',
  boys_soccer: 'Boys Soccer',
  girls_soccer: 'Girls Soccer',
  boys_basketball: 'Boys Basketball',
  girls_basketball: 'Girls Basketball',
  baseball: 'Baseball',
  softball: 'Softball',
}

function formatHeight(inches: number | null ): string {
  if (!inches) return '—'
  const ft = Math.floor(inches / 12)
  const remaining = Math.round(inches % 12)
  return `${ft}'${remaining}"`
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '—'
  try {
    return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })
  } catch {
    return dateStr
  }
}

function calculateAge(dob: string | null): string {
  if (!dob) return '—'
  const birth = new Date(dob + 'T12:00:00')
  const today = new Date()
  let age = today.getFullYear() - birth.getFullYear()
  const monthDiff = today.getMonth() - birth.getMonth()
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age--
  }
  return `${age} years old`
}

export default function ProfilePage() {
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [profile, setProfile] = useState<ProfileData | null>(null)
  const [athlete, setAthlete] = useState<AthleteData | null>(null)
  const [recs, setRecs] = useState<NutritionRecs | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [portalLoading, setPortalLoading] = useState(false)
  const [teamCode, setTeamCode] = useState('')
  const [joiningTeam, setJoiningTeam] = useState(false)
  const [teamInfo, setTeamInfo] = useState<{ id: string; name: string; sport: string | null } | null>(null)
  const [teamError, setTeamError] = useState('')
  const [teamSuccess, setTeamSuccess] = useState('')
  const [currentTeams, setCurrentTeams] = useState<{ id: string; name: string; sport: string | null }[]>([])

  // Cycle tracking state
  const [cycleEnabled, setCycleEnabled] = useState(false)
  const [lastPeriodStart, setLastPeriodStart] = useState('')
  const [avgCycleLength, setAvgCycleLength] = useState('28')
  const [shareWithCoach, setShareWithCoach] = useState(false)
  const [cycleSaving, setCycleSaving] = useState(false)
  const [cycleSuccess, setCycleSuccess] = useState('')

  // Edit form state
  const [editForm, setEditForm] = useState({
    full_name: '',
    phone: '',
    weight_lbs: '',
    goal_phase: '',
    season_phase: '',
    training_schedule: '',
    allergies: '',
    dietary_restrictions: '',
  })

  useEffect(() => {
    loadProfile()
  }, [])

  async function loadProfile() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      router.push('/login')
      return
    }

    const { data: profileData } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single()

    if (profileData) setProfile(profileData)

    const { data: athleteData } = await supabase
      .from('athletes')
      .select('*')
      .eq('profile_id', user.id)
      .single()

    if (athleteData) {
      setAthlete(athleteData)

      // Load cycle tracking settings
      if (athleteData.sex === 'female') {
        setCycleEnabled(athleteData.cycle_tracking_enabled || false)
        setLastPeriodStart(athleteData.last_period_start || '')
        setAvgCycleLength(athleteData.avg_cycle_length?.toString() || '28')
        setShareWithCoach(athleteData.share_cycle_with_coach || false)
      }

      // Load nutrition recommendations
      const { data: recsData } = await supabase
        .from('nutrition_recommendations')
        .select('*')
        .eq('athlete_id', athleteData.id)
        .single()

      if (recsData) setRecs(recsData)

      // Load current team memberships
      const { data: memberships } = await supabase
        .from('team_members')
        .select('team_id')
        .eq('athlete_id', athleteData.id)

      if (memberships && memberships.length > 0) {
        const teamIds = memberships.map(m => m.team_id)
        const { data: teamsData } = await supabase
          .from('teams')
          .select('id, name, sport')
          .in('id', teamIds)
        if (teamsData) setCurrentTeams(teamsData)
      }
    }

    setLoading(false)
  }

  function startEditing() {
    if (!profile || !athlete) return
    setEditForm({
      full_name: profile.full_name || '',
      phone: profile.phone || '',
      weight_lbs: athlete.weight_lbs?.toString() || '',
      goal_phase: athlete.goal_phase || '',
      season_phase: athlete.season_phase || '',
      training_schedule: athlete.training_schedule || '',
      allergies: athlete.allergies?.join(', ') || '',
      dietary_restrictions: athlete.dietary_restrictions?.join(', ') || '',
    })
    setEditing(true)
    setError('')
    setSuccess('')
  }

  async function handleSave() {
    if (!profile || !athlete) return
    setSaving(true)
    setError('')

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      router.push('/login')
      return
    }

    // Update profile
    const { error: profileError } = await supabase
      .from('profiles')
      .update({
        full_name: editForm.full_name,
        phone: editForm.phone || null,
      })
      .eq('id', user.id)

    if (profileError) {
      setError('Failed to update profile: ' + profileError.message)
      setSaving(false)
      return
    }

    // Update athlete
    const { error: athleteError } = await supabase
      .from('athletes')
      .update({
        weight_lbs: (() => {
          const parsed = parseFloat(editForm.weight_lbs)
          if (isNaN(parsed) || parsed <= 0) return athlete.weight_lbs
          return parsed
        })(),
        goal_phase: editForm.goal_phase || athlete.goal_phase,
        season_phase: editForm.season_phase || athlete.season_phase,
        training_schedule: editForm.training_schedule || athlete.training_schedule,
        allergies: editForm.allergies ? editForm.allergies.split(',').map(s => s.trim()).filter(Boolean) : [],
        dietary_restrictions: editForm.dietary_restrictions ? editForm.dietary_restrictions.split(',').map(s => s.trim()).filter(Boolean) : [],
      })
      .eq('profile_id', user.id)

    if (athleteError) {
      setError('Failed to update athlete data: ' + athleteError.message)
      setSaving(false)
      return
    }

    // Regenerate nutrition recommendations with updated data
    let recsUpdated = false
    try {
      const recsRes = await fetch('/api/recommendations/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ athleteId: athlete.id }),
      })
      recsUpdated = recsRes.ok
    } catch (e) {
      console.error('Error regenerating recommendations:', e)
    }

    setEditing(false)
    setSaving(false)
    setSuccess(
      recsUpdated
        ? 'Profile updated! Your nutrition targets have been recalculated.'
        : 'Profile updated! However, nutrition targets could not be recalculated at this time.'
    )
    await loadProfile()

    setTimeout(() => setSuccess(''), 4000)
  }

  async function handleManageSubscription() {
    if (!profile) return
    setPortalLoading(true)
    setError('')

    try {
      const res = await fetch('/api/billing/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: profile.id }),
      })

      const data = await res.json()

      if (data.url) {
        window.location.href = data.url
      } else {
        setError(data.error || 'Unable to open billing portal. Please try again.')
        setPortalLoading(false)
      }
    } catch (err) {
      setError('Something went wrong. Please try again.')
      setPortalLoading(false)
    }
  }

  async function handleJoinTeam() {
    if (!teamCode.trim() || !athlete) return
    setJoiningTeam(true)
    setTeamError('')
    setTeamSuccess('')

    try {
      // Look up team by invite code
      const { data: team, error: lookupError } = await supabase
        .from('teams')
        .select('id, name, sport, coach_id')
        .eq('invite_code', teamCode.trim().toUpperCase())
        .single()

      if (lookupError || !team) {
        setTeamError('No team found with that invite code. Please check and try again.')
        setJoiningTeam(false)
        return
      }

      // Check if already a member
      if (currentTeams.some(t => t.id === team.id)) {
        setTeamError(`You're already a member of ${team.name}.`)
        setJoiningTeam(false)
        return
      }

      // Join the team
      const { error: joinError } = await supabase
        .from('team_members')
        .upsert({
          team_id: team.id,
          athlete_id: athlete.id,
        }, { onConflict: 'team_id,athlete_id' })

      if (joinError) {
        setTeamError('Failed to join team: ' + joinError.message)
        setJoiningTeam(false)
        return
      }

      // Auto-assign the team's coach to this athlete
      if (team.coach_id) {
        await supabase
          .from('athlete_coach_assignments')
          .upsert({
            athlete_id: athlete.id,
            coach_id: team.coach_id,
          }, { onConflict: 'athlete_id' })

        // Send welcome message from coach
        try {
          const { data: coachProfile } = await supabase
            .from('profiles')
            .select('full_name, first_name')
            .eq('id', team.coach_id)
            .single()
          const { data: { user } } = await supabase.auth.getUser()
          const coachName = (coachProfile as any)?.first_name || (coachProfile as any)?.full_name?.split(' ')[0] || 'Your coach'
          const athleteFirstName = user?.user_metadata?.full_name?.split(' ')[0] || ''
          await supabase.from('chat_messages').insert({
            sender_id: team.coach_id,
            receiver_id: user?.id,
            athlete_id: athlete.id,
            message: `Hey${athleteFirstName ? ' ' + athleteFirstName : ''}! I'm ${coachName}, your nutrition coach. I'll be here to help you hit your goals. If you ever have questions about your macros, meals, or anything else \u2014 just message me here. Let's get after it! \u26A1`,
            read: false,
          })
        } catch (e) {
          console.error('Failed to send welcome message:', e)
        }
      }

      setCurrentTeams(prev => [...prev, team])
      setTeamSuccess(`Successfully joined ${team.name}!`)
      setTeamCode('')

      // Send push notification to coach that a new athlete joined their team
      try {
        await fetch('/api/notifications/push-event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: 'team_join',
            data: {
              athleteName: profile?.full_name || 'An athlete',
              teamId: team.id,
              teamName: team.name,
            },
          }),
        })
      } catch (e) {
        // Non-critical — don't block team join
        console.error('Error sending team join notification:', e)
      }
    } catch (e) {
      setTeamError('Something went wrong. Please try again.')
    }
    setJoiningTeam(false)
  }

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push('/login')
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f6f7fa] px-4 py-12 text-slate-950" style={athletePageStyle}>
        <div role="status" className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div aria-hidden="true" className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-purple-600/20 border-t-purple-600 motion-reduce:animate-none" />
          <p className="text-lg font-bold">Loading profile...</p>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-[#f6f7fa] pb-12 text-slate-950" style={athletePageStyle}>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-4xl px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              onClick={() => router.push('/athlete/dashboard')}
              className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-bold text-purple-600 transition-colors hover:bg-purple-600/10 ${athleteFocusStyle}`}
            >
              <span aria-hidden="true">←</span> Dashboard
            </button>
            <p className="text-sm font-black tracking-tight text-purple-600">Fuel Different</p>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4 pb-3 pt-5 sm:pt-7">
            <div className="min-w-0">
              <h1 className="text-[32px] font-black leading-none tracking-tight sm:text-5xl">My Profile</h1>
              <p className="mt-3 text-base leading-relaxed text-slate-700">Manage your {athlete?.user_type === 'member' ? 'fitness' : 'athlete'} profile</p>
            </div>
            {!editing && (
              <Button onClick={startEditing}>Edit Profile</Button>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
        {/* Success Message */}
        {success && (
          <div role="status" className="mb-6 rounded-2xl border border-green-200 bg-green-50 p-4">
            <p className="text-sm font-semibold leading-relaxed text-green-800">{success}</p>
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div role="alert" className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4">
            <p className="text-sm font-semibold leading-relaxed text-red-800">{error}</p>
          </div>
        )}

        {/* Profile Header Card */}
        <Card className="mb-6 shadow-sm">
          <CardContent>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
              <div aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-purple-600/20 bg-purple-600/10 text-3xl font-black text-purple-600 sm:h-20 sm:w-20 sm:text-4xl">
                {profile?.full_name?.charAt(0)?.toUpperCase() || '👤'}
              </div>
              <div className="min-w-0 flex-1">
                {editing ? (
                  <Input
                    id="profile-full-name"
                    label="Full name"
                    type="text"
                    value={editForm.full_name}
                    onChange={e => setEditForm(prev => ({ ...prev, full_name: e.target.value }))}
                    className="text-lg font-bold"
                  />
                ) : (
                  <h2 className="break-words text-2xl font-black leading-tight tracking-tight sm:text-3xl">{profile?.full_name}</h2>
                )}
                <p className="mt-2 break-words text-base text-slate-700">{profile?.email}</p>
                <p className="mt-1 text-sm text-slate-600">
                  Member since {profile?.created_at ? new Date(profile.created_at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : '—'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="grid min-w-0 gap-x-6 sm:grid-cols-2">
          {/* Subscription Management Card */}
          {!editing && (
            <Card className="mb-6">
              <CardContent>
                <h2 className="text-xl font-extrabold tracking-tight">Subscription</h2>
                <p className={`mt-2 text-base font-semibold ${profile?.subscription_status === 'active' ? 'text-green-800' : profile?.subscription_status === 'past_due' ? 'text-amber-800' : 'text-slate-700'}`}>
                  {profile?.subscription_status === 'active'
                    ? 'Active — $25/month'
                    : profile?.subscription_status === 'past_due'
                    ? 'Past due — please update payment'
                    : 'Inactive'}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">
                  Update payment method, view invoices, or cancel subscription
                </p>
                <Button
                  onClick={handleManageSubscription}
                  disabled={portalLoading}
                  aria-busy={portalLoading}
                  variant="secondary"
                  className="mt-4 w-full sm:w-auto"
                >
                  {portalLoading ? 'Opening...' : 'Manage Billing'}
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Contact Info */}
          {!editing && (
            <Card className="mb-6">
              <CardHeader title="Contact info" />
              <CardContent>
                <p className="mb-1 text-sm font-bold text-slate-700">Phone</p>
                <p className="break-words text-base font-semibold text-slate-950">{profile?.phone || '—'}</p>
              </CardContent>
            </Card>
          )}
        </div>

        {editing && (
          <Card className="mb-6">
            <CardHeader title="Contact info" />
            <CardContent>
              <Input
                id="profile-phone"
                label="Phone"
                type="tel"
                value={editForm.phone}
                onChange={e => setEditForm(prev => ({ ...prev, phone: e.target.value }))}
                placeholder="(555) 123-4567"
              />
            </CardContent>
          </Card>
        )}

        {/* Athlete Details */}
        {athlete && (() => {
          const isAthlete = athlete.user_type !== 'member'
          return (
          <Card className="mb-6">
            <CardHeader title={isAthlete ? 'Athlete details' : 'Fitness details'} />
            <CardContent>
              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-5 min-[380px]:grid-cols-2 sm:gap-6">
                  <div className="min-w-0">
                    <p className="mb-1 text-sm font-bold text-slate-700">Date of Birth</p>
                    <p className="break-words text-base font-semibold text-slate-950">{formatDate(athlete.dob)}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="mb-1 text-sm font-bold text-slate-700">Age</p>
                    <p className="text-base font-semibold text-slate-950">{calculateAge(athlete.dob)}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="mb-1 text-sm font-bold text-slate-700">Sex</p>
                    <p className="text-base font-semibold capitalize text-slate-950">{athlete.sex || '—'}</p>
                  </div>
                  {isAthlete && (
                    <div className="min-w-0">
                      <p className="mb-1 text-sm font-bold text-slate-700">Grade</p>
                      <p className="text-base font-semibold text-slate-950">{athlete.grade || '—'}</p>
                    </div>
                  )}
                  {!isAthlete && (
                    <div className="min-w-0">
                      <p className="mb-1 text-sm font-bold text-slate-700">Activity Level</p>
                      <p className="break-words text-base font-semibold capitalize text-slate-950">{athlete.activity_level?.replace(/_/g, ' ') || '—'}</p>
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="mb-1 text-sm font-bold text-slate-700">Height</p>
                    <p className="text-2xl font-black tracking-tight text-purple-600">{formatHeight(athlete.height_inches)}</p>
                  </div>
                  <div className="min-w-0">
                    {editing ? (
                      <Input
                        id="profile-weight"
                        label="Weight (lbs)"
                        type="number"
                        value={editForm.weight_lbs}
                        onChange={e => setEditForm(prev => ({ ...prev, weight_lbs: e.target.value }))}
                      />
                    ) : (
                      <>
                        <p className="mb-1 text-sm font-bold text-slate-700">Weight</p>
                        <p className="text-2xl font-black tracking-tight text-purple-600">{athlete.weight_lbs ? `${athlete.weight_lbs} lbs` : '—'}</p>
                      </>
                    )}
                  </div>

                  {/* Athlete-only fields */}
                  {isAthlete && (
                    <>
                      <div className="min-w-0">
                        <p className="mb-1 text-sm font-bold text-slate-700">Sport</p>
                        <p className="break-words text-base font-semibold text-slate-950">{SPORT_LABELS[athlete.sport || ''] || athlete.sport || '—'}</p>
                      </div>
                      <div className="min-w-0">
                        <p className="mb-1 text-sm font-bold text-slate-700">Position</p>
                        <p className="break-words text-base font-semibold capitalize text-slate-950">{athlete.position || '—'}</p>
                      </div>
                      <div className="min-w-0">
                        <p className="mb-1 text-sm font-bold text-slate-700">School</p>
                        <p className="break-words text-base font-semibold text-slate-950">{athlete.school || '—'}</p>
                      </div>
                      <div className="min-w-0">
                        <p className="mb-1 text-sm font-bold text-slate-700">Team Level</p>
                        <p className="break-words text-base font-semibold capitalize text-slate-950">{athlete.team_level || '—'}</p>
                      </div>
                      <div className="min-w-0 min-[380px]:col-span-2">
                        {editing ? (
                          <>
                            <label htmlFor="profile-season" className="mb-2 block text-base font-bold text-slate-950">Season Phase</label>
                            <select
                              id="profile-season"
                              value={editForm.season_phase}
                              onChange={e => setEditForm(prev => ({ ...prev, season_phase: e.target.value }))}
                              className={`min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-950 ${athleteFocusStyle}`}
                            >
                              {Object.entries(SEASON_LABELS).map(([value, label]) => (
                                <option key={value} value={value}>{label}</option>
                              ))}
                            </select>
                          </>
                        ) : (
                          <>
                            <p className="mb-1 text-sm font-bold text-slate-700">Season Phase</p>
                            <p className="text-base font-semibold text-slate-950">{SEASON_LABELS[athlete.season_phase || ''] || athlete.season_phase || '—'}</p>
                          </>
                        )}
                      </div>
                    </>
                  )}
                </div>

                {/* Member-only fields */}
                {!isAthlete && athlete.training_style && (
                  <div>
                    <p className="mb-2 text-sm font-bold text-slate-700">Training Style</p>
                    <div className="flex flex-wrap gap-2">
                      {athlete.training_style.split(',').map((style, i) => (
                        <span key={i} className="break-words rounded-full border border-purple-600/20 bg-purple-600/10 px-3 py-1.5 text-sm font-semibold capitalize text-purple-600">
                          {style.trim()}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid min-w-0 gap-5 sm:grid-cols-2 sm:gap-6">
                  <div className="min-w-0">
                    {editing ? (
                      <Input
                        id="profile-training"
                        label="Training Schedule"
                        type="text"
                        value={editForm.training_schedule}
                        onChange={e => setEditForm(prev => ({ ...prev, training_schedule: e.target.value }))}
                        placeholder="e.g., 5 days/week"
                      />
                    ) : (
                      <>
                        <p className="mb-1 text-sm font-bold text-slate-700">Training Schedule</p>
                        <p className="break-words text-base font-semibold text-slate-950">{athlete.training_schedule || '—'}</p>
                      </>
                    )}
                  </div>
                  <div className="min-w-0">
                    {editing ? (
                      <>
                        <label htmlFor="profile-goal" className="mb-2 block text-base font-bold text-slate-950">Goal</label>
                        <select
                          id="profile-goal"
                          value={editForm.goal_phase}
                          onChange={e => setEditForm(prev => ({ ...prev, goal_phase: e.target.value }))}
                          className={`min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-950 ${athleteFocusStyle}`}
                        >
                          {Object.entries(GOAL_LABELS).map(([value, label]) => (
                            <option key={value} value={value}>{label}</option>
                          ))}
                        </select>
                      </>
                    ) : (
                      <>
                        <p className="mb-1 text-sm font-bold text-slate-700">Goal</p>
                        <p className="break-words text-base font-semibold text-slate-950">{GOAL_LABELS[athlete.goal_phase || ''] || athlete.goal_phase || '—'}</p>
                      </>
                    )}
                  </div>
                </div>

                {/* Nutrition Targets */}
                {recs && !editing && (
                  <section className="border-y border-slate-200 py-6" aria-labelledby="profile-targets-heading">
                    <h3 id="profile-targets-heading" className="mb-4 text-xl font-extrabold tracking-tight">Your Daily Targets</h3>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="min-w-0 rounded-2xl border border-purple-600/15 bg-purple-600/5 p-3 text-center">
                        <p className="break-words text-3xl font-black tracking-tight text-purple-600 sm:text-4xl">{recs.daily_calories}</p>
                        <p className="mt-2 text-sm font-bold text-slate-700">Calories</p>
                      </div>
                      <div className="min-w-0 rounded-2xl border border-blue-200 bg-blue-50 p-3 text-center">
                        <p className="break-words text-3xl font-black tracking-tight text-blue-800 sm:text-4xl">{recs.daily_protein_g}g</p>
                        <p className="mt-2 text-sm font-bold text-slate-700">Protein</p>
                      </div>
                      <div className="min-w-0 rounded-2xl border border-purple-600/15 bg-purple-600/5 p-3 text-center">
                        <p className="break-words text-3xl font-black tracking-tight text-purple-600 sm:text-4xl">{recs.daily_carbs_g}g</p>
                        <p className="mt-2 text-sm font-bold text-slate-700">Carbs</p>
                      </div>
                      <div className="min-w-0 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-center">
                        <p className="break-words text-3xl font-black tracking-tight text-amber-800 sm:text-4xl">{recs.daily_fat_g}g</p>
                        <p className="mt-2 text-sm font-bold text-slate-700">Fat</p>
                      </div>
                    </div>
                    <p className="mt-3 text-center text-sm leading-relaxed text-slate-600">Based on evidence-based ISSN/IOC formulas</p>
                  </section>
                )}

                <div className="grid min-w-0 gap-5 sm:grid-cols-2 sm:gap-6">
                  <div className="min-w-0">
                    {editing ? (
                      <Input
                        id="profile-allergies"
                        label="Allergies"
                        type="text"
                        value={editForm.allergies}
                        onChange={e => setEditForm(prev => ({ ...prev, allergies: e.target.value }))}
                        placeholder="e.g., peanuts, shellfish (comma separated)"
                      />
                    ) : (
                      <>
                        <p className="mb-1 text-sm font-bold text-slate-700">Allergies</p>
                        <p className="break-words text-base font-semibold text-slate-950">
                          {athlete.allergies && athlete.allergies.length > 0
                            ? athlete.allergies.join(', ')
                            : 'None'}
                        </p>
                      </>
                    )}
                  </div>
                  <div className="min-w-0">
                    {editing ? (
                      <Input
                        id="profile-dietary-restrictions"
                        label="Dietary Restrictions"
                        type="text"
                        value={editForm.dietary_restrictions}
                        onChange={e => setEditForm(prev => ({ ...prev, dietary_restrictions: e.target.value }))}
                        placeholder="e.g., vegetarian, gluten-free (comma separated)"
                      />
                    ) : (
                      <>
                        <p className="mb-1 text-sm font-bold text-slate-700">Dietary Restrictions</p>
                        <p className="break-words text-base font-semibold text-slate-950">
                          {athlete.dietary_restrictions && athlete.dietary_restrictions.length > 0
                            ? athlete.dietary_restrictions.join(', ')
                            : 'None'}
                        </p>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
          )
        })()}

        {/* Edit Action Buttons */}
        {editing && (
          <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="grid gap-3 sm:grid-cols-2">
              <Button onClick={handleSave} isLoading={saving} size="lg">
                {saving ? 'Saving...' : 'Save Changes'}
              </Button>
              <Button
                onClick={() => { setEditing(false); setError('') }}
                variant="secondary"
                size="lg"
              >
                Cancel
              </Button>
            </div>
            <p className="mt-4 text-center text-sm leading-relaxed text-slate-700">
              Saving will recalculate your personalized nutrition targets
            </p>
          </div>
        )}

        <div className="grid min-w-0 items-start gap-x-6 md:grid-cols-2">
          {/* Join a Team */}
          {!editing && (
            <Card className="mb-6">
              <CardHeader title="Team" subtitle="Join a team using an invite code from your coach" />
              <CardContent>
                <div className="space-y-4">
                  {/* Current teams */}
                  {currentTeams.length > 0 && (
                    <div className="space-y-2">
                      {currentTeams.map(team => (
                        <div key={team.id} className="flex min-w-0 items-start gap-3 rounded-xl border border-green-200 bg-green-50 px-3 py-3">
                          <span aria-hidden="true" className="text-base font-bold text-green-800">&#10003;</span>
                          <div className="min-w-0">
                            <p className="break-words text-base font-bold text-slate-950">{team.name}</p>
                            {team.sport && <p className="mt-1 break-words text-sm capitalize text-slate-700">{team.sport.replace(/_/g, ' ')}</p>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Join form */}
                  <div className="space-y-3">
                    <Input
                      id="profile-team-code"
                      label="Team invite code"
                      type="text"
                      value={teamCode}
                      onChange={e => { setTeamCode(e.target.value.toUpperCase()); setTeamError(''); setTeamSuccess(''); }}
                      placeholder="Enter invite code"
                      maxLength={10}
                      aria-invalid={teamError ? true : undefined}
                      aria-describedby={teamError ? 'profile-team-error' : undefined}
                      className="uppercase"
                    />
                    <Button
                      onClick={handleJoinTeam}
                      disabled={joiningTeam || !teamCode.trim()}
                      aria-busy={joiningTeam}
                      className="w-full"
                    >
                      {joiningTeam ? 'Joining...' : 'Join'}
                    </Button>
                  </div>

                  {teamError && (
                    <p id="profile-team-error" role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold leading-relaxed text-red-800">{teamError}</p>
                  )}
                  {teamSuccess && (
                    <p role="status" className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm font-semibold leading-relaxed text-green-800">{teamSuccess}</p>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Cycle Tracking Settings — Female users only */}
          {!editing && athlete && athlete.sex === 'female' && (
            <Card className="mb-6">
              <CardHeader title="Cycle Tracking" subtitle="Optimize your nutrition based on your menstrual cycle phase" />
              <CardContent>
                <div className="space-y-5">
                  {/* Enable/Disable toggle */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p id="profile-cycle-label" className="text-base font-bold text-slate-950">Enable cycle tracking</p>
                      <p id="profile-cycle-description" className="mt-1 text-sm leading-relaxed text-slate-700">Adjusts macros based on your cycle phase</p>
                    </div>
                    <button
                      onClick={() => setCycleEnabled(!cycleEnabled)}
                      role="switch"
                      aria-checked={cycleEnabled}
                      aria-labelledby="profile-cycle-label"
                      aria-describedby="profile-cycle-description"
                      className={`relative inline-flex h-11 w-14 shrink-0 items-center rounded-xl ${athleteFocusStyle}`}
                    >
                      <span aria-hidden="true" className={`relative h-7 w-14 rounded-full border transition-colors ${cycleEnabled ? 'border-purple-600 bg-purple-600' : 'border-slate-400 bg-slate-200'}`}>
                        <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${cycleEnabled ? 'translate-x-7' : 'translate-x-0'}`} />
                      </span>
                    </button>
                  </div>

                  {cycleEnabled && (
                    <>
                      {/* Last period start */}
                      <Input
                        id="profile-period-start"
                        label="Last period start date"
                        type="date"
                        value={lastPeriodStart}
                        onChange={e => setLastPeriodStart(e.target.value)}
                        max={new Date().toISOString().split('T')[0]}
                      />

                      {/* Average cycle length */}
                      <Input
                        id="profile-cycle-length"
                        label="Average cycle length (days)"
                        type="number"
                        value={avgCycleLength}
                        onChange={e => setAvgCycleLength(e.target.value)}
                        min="21"
                        max="40"
                        helperText="Typical range: 21–35 days"
                      />

                      {/* Share with coach toggle */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p id="profile-cycle-share-label" className="text-base font-bold text-slate-950">Share with coach</p>
                          <p id="profile-cycle-share-description" className="mt-1 text-sm leading-relaxed text-slate-700">Let your coach see your cycle phase</p>
                        </div>
                        <button
                          onClick={() => setShareWithCoach(!shareWithCoach)}
                          role="switch"
                          aria-checked={shareWithCoach}
                          aria-labelledby="profile-cycle-share-label"
                          aria-describedby="profile-cycle-share-description"
                          className={`relative inline-flex h-11 w-14 shrink-0 items-center rounded-xl ${athleteFocusStyle}`}
                        >
                          <span aria-hidden="true" className={`relative h-7 w-14 rounded-full border transition-colors ${shareWithCoach ? 'border-purple-600 bg-purple-600' : 'border-slate-400 bg-slate-200'}`}>
                            <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${shareWithCoach ? 'translate-x-7' : 'translate-x-0'}`} />
                          </span>
                        </button>
                      </div>

                      <p className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm leading-relaxed text-blue-800">
                        Your cycle data is private. Only the current phase is shared with your coach if you opt in.
                      </p>
                    </>
                  )}

                  {/* Save button */}
                  <Button
                    onClick={async () => {
                    if (!athlete) return
                    setCycleSaving(true)
                    setCycleSuccess('')
                    const { data: { user } } = await supabase.auth.getUser()
                    if (!user) return
                    const { error } = await supabase
                      .from('athletes')
                      .update({
                        cycle_tracking_enabled: cycleEnabled,
                        last_period_start: cycleEnabled && lastPeriodStart ? lastPeriodStart : null,
                        avg_cycle_length: cycleEnabled ? parseInt(avgCycleLength) || 28 : 28,
                        share_cycle_with_coach: cycleEnabled ? shareWithCoach : false,
                      })
                      .eq('profile_id', user.id)
                    setCycleSaving(false)
                    if (!error) {
                      setCycleSuccess('Cycle tracking settings saved!')
                      // Trigger macro recalculation
                      try {
                        await fetch('/api/recommendations/generate', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ athleteId: athlete.id }),
                        })
                        setCycleSuccess('Settings saved and macros recalculated!')
                      } catch (e) {
                        console.error('Error recalculating:', e)
                      }
                      setTimeout(() => setCycleSuccess(''), 4000)
                    }
                  }}
                    disabled={cycleSaving}
                    aria-busy={cycleSaving}
                    className="w-full"
                  >
                    {cycleSaving ? 'Saving...' : 'Save Cycle Settings'}
                  </Button>

                  {cycleSuccess && (
                    <p role="status" className="rounded-xl border border-green-200 bg-green-50 p-3 text-center text-sm font-semibold leading-relaxed text-green-800">{cycleSuccess}</p>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Re-run Onboarding */}
        {!editing && (
          <Card className="mb-6">
            <CardContent>
              <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <h2 className="text-xl font-extrabold tracking-tight">Update Full Profile</h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">Re-run the intake form to update all your info</p>
                </div>
                <Button
                  onClick={() => router.push('/athlete/onboarding')}
                  variant="secondary"
                  className="w-full shrink-0 sm:w-auto"
                >
                  Re-run Intake
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Notification Settings */}
        {!editing && (
          <Card className="mb-6">
            <CardHeader title="Notifications" />
            <CardContent>
              <PushNotificationToggle appearance="light" />
            </CardContent>
          </Card>
        )}

        {/* Sign Out */}
        {!editing && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Button
                onClick={handleSignOut}
                variant="secondary"
                className="w-full border-red-200 bg-red-50 text-red-800 hover:bg-red-100"
              >
                Sign Out
              </Button>
              <a
                href="mailto:kelly@crossfitironflag.com?subject=Fuel Different — Support Request"
                className={`inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-3 text-center text-base font-bold text-slate-800 transition-colors hover:bg-slate-100 ${athleteFocusStyle}`}
              >
                Contact Support
              </a>
            </div>
            <p className="text-center text-sm text-slate-600">Fuel Different v1.0</p>
          </div>
        )}
      </div>
    </main>
  )
}
