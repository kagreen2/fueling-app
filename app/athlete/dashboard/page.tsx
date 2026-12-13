'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import dynamicImport from 'next/dynamic'
import { createClient } from '@/lib/supabase/client'
import AthleteDashboardView from '@/components/AthleteDashboardView'
import { DashboardDialog } from '@/components/AthleteDashboardNavigation'
import { X } from 'lucide-react'
const ChatPanel = dynamicImport(() => import('@/components/ChatPanel'), {
  loading: () => <p role="status" className="bg-white p-4 text-sm font-semibold text-slate-700">Opening messages...</p>,
})
import LightningBolt from '@/components/ui/LightningBolt'
import { calculateFuelScore } from '@/lib/fuel-score'
import { getLocalDateString } from '@/lib/utils/date'
import { countCheckinStreak, countProteinStreak, createCoalescedTask, offsetCalendarDate, sumMealMacros } from '@/lib/performance/athlete-dashboard'

interface AthleteStats {
  todayCalories: number
  todayProtein: number
  todayCarbs: number
  todayFat: number
  todayWater: number
  thisWeekCheckIns: number
  todayMealsCount: number
  proteinStreak: number
  calorieGoal: number
  proteinGoal: number
  carbsGoal: number
  fatGoal: number
  waterGoal: number
}

type DashboardProfile = { id: string; full_name: string | null; role: string }
type DashboardAthlete = { id: string; created_at: string | null }
type DashboardCheckin = { date: string; wellness_score: number | null }

export default function AthleteDashboard() {
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState<DashboardProfile | null>(null)
  const [stats, setStats] = useState<AthleteStats>({
    todayCalories: 0,
    todayProtein: 0,
    todayCarbs: 0,
    todayFat: 0,
    todayWater: 0,
    thisWeekCheckIns: 0,
    todayMealsCount: 0,
    proteinStreak: 0,
    calorieGoal: 0,
    proteinGoal: 0,
    carbsGoal: 0,
    fatGoal: 0,
    waterGoal: 100,
  })
  const [todayCheckin, setTodayCheckin] = useState<DashboardCheckin | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [athlete, setAthlete] = useState<DashboardAthlete | null>(null)
  const [showTutorial, setShowTutorial] = useState(false)
  const [tutorialStep, setTutorialStep] = useState(0)
  const [userId, setUserId] = useState<string>('')
  const [coachProfile, setCoachProfile] = useState<{ id: string; full_name: string; email: string } | null>(null)
  const [showChat, setShowChat] = useState(false)
  const [unreadMessageCount, setUnreadMessageCount] = useState(0)
  const [showCheckinReminder, setShowCheckinReminder] = useState(false)
  const [summariesLoading, setSummariesLoading] = useState(true)
  const [checkinStreak, setCheckinStreak] = useState(0)
  const [loadError, setLoadError] = useState(false)
  const [pullDistance, setPullDistance] = useState(0)
  const [isPulling, setIsPulling] = useState(false)
  const touchStartY = useRef(0)
  const mainRef = useRef<HTMLDivElement>(null)

  const PULL_THRESHOLD = 80

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (mainRef.current && mainRef.current.scrollTop <= 0) {
      touchStartY.current = e.touches[0].clientY
      setIsPulling(true)
    }
  }, [])

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (!isPulling) return
    const currentY = e.touches[0].clientY
    const diff = currentY - touchStartY.current
    if (diff > 0 && mainRef.current && mainRef.current.scrollTop <= 0) {
      setPullDistance(Math.min(diff * 0.5, 120))
    }
  }, [isPulling])

  const handleTouchEnd = useCallback(async () => {
    if (pullDistance >= PULL_THRESHOLD && !refreshing) {
      setPullDistance(PULL_THRESHOLD)
      await handleRefresh()
    }
    setPullDistance(0)
    setIsPulling(false)
  }, [pullDistance, refreshing])

  const TUTORIAL_SLIDES = [
    {
      title: 'Start with your check-in',
      description: 'Check in each day to see today’s Fuel Score and share how you’re feeling with your coach.',
    },
    {
      title: 'Fuel around your day',
      description: 'Log meals to track your nutrition. Plan my meals opens your AI meal assistant.',
    },
    {
      title: 'Everything else is in More',
      description: 'Find hydration, supplements, meal history, progress, coach messages and more in your navigation.',
    },
  ]

  useEffect(() => {
    // Check if this is the athlete's first time viewing the dashboard
    const tutorialSeen = localStorage.getItem('fuel_tutorial_seen')
    if (!tutorialSeen) {
      setShowTutorial(true)
    }
  }, [])

  function dismissTutorial() {
    localStorage.setItem('fuel_tutorial_seen', 'true')
    setShowTutorial(false)
    setTutorialStep(0)
  }

  const reloadTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  const debouncedReload = useCallback(() => {
    if (reloadTimeoutRef.current) clearTimeout(reloadTimeoutRef.current)
    reloadTimeoutRef.current = setTimeout(() => {
      loadData()
    }, 500)
  }, [])

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    if (!athlete?.id) return

    // Only react to this athlete's meals. Without this filter, every active
    // athlete dashboard reloads whenever anyone logs a meal.
    const subscription = supabase
      .channel(`meal-updates-${athlete.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'meal_logs',
          filter: `athlete_id=eq.${athlete.id}`,
        },
        () => {
          debouncedReload()
        }
      )
      .subscribe()

    // Reload data when tab becomes visible (debounced)
    function handleVisibility() {
      if (document.visibilityState === 'visible') {
        debouncedReload()
      }
    }
    document.addEventListener('visibilitychange', handleVisibility)

    // Reload data when window regains focus (debounced)
    function handleFocus() {
      debouncedReload()
    }
    window.addEventListener('focus', handleFocus)
    
    return () => {
      subscription.unsubscribe()
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('focus', handleFocus)
      if (reloadTimeoutRef.current) clearTimeout(reloadTimeoutRef.current)
    }
  }, [athlete?.id, debouncedReload])

  // The coordinator lives only in this mounted dashboard. It prevents focus,
  // realtime and refresh events from starting overlapping full-dashboard loads.
  const loadTaskRef = useRef<(() => Promise<void>) | null>(null)
  if (!loadTaskRef.current) loadTaskRef.current = createCoalescedTask(loadDashboard)

  function loadData() {
    return loadTaskRef.current!()
  }

  async function loadDashboard() {
    let criticalDataShown = false
    setSummariesLoading(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.push('/login')
        return
      }

      const today = getLocalDateString()
      const [profileResult, athleteResult] = await Promise.all([
        supabase.from('profiles').select('id, full_name, role').eq('id', user.id).single(),
        supabase.from('athletes').select('id, created_at').eq('profile_id', user.id).maybeSingle(),
      ])
      if (profileResult.error) throw profileResult.error
      if (athleteResult.error) throw athleteResult.error
      const athleteData = athleteResult.data
      if (!athleteData) {
        router.push('/athlete/onboarding')
        return
      }
      setProfile(profileResult.data)
      setAthlete(athleteData)
      setUserId(user.id)

      // Start independent requests eagerly. Secondary summaries and coach lookup
      // must not delay today's totals, targets or the quick-action buttons.
      const recommendationsRequest = Promise.resolve(supabase
        .from('nutrition_recommendations')
        .select('daily_calories, daily_protein_g, daily_carbs_g, daily_fat_g')
        .eq('athlete_id', athleteData.id).maybeSingle())
      const criticalRequest = Promise.all([
        recommendationsRequest,
        supabase.from('meal_logs')
          .select('id, meal_title, calories, protein, carbs, fat, confidence, ai_feedback, ai_next_step, created_at')
          .eq('athlete_id', athleteData.id).eq('date', today)
          .order('created_at', { ascending: false }),
        supabase.from('hydration_logs').select('water_oz')
          .eq('athlete_id', athleteData.id).eq('date', today).maybeSingle(),
        supabase.from('daily_checkins').select('*')
          .eq('athlete_id', athleteData.id).eq('date', today).maybeSingle(),
      ])

      async function findCoach() {
        const { data: assignment, error: assignmentError } = await supabase
          .from('athlete_coach_assignments').select('coach_id')
          .eq('athlete_id', athleteData!.id).limit(1).maybeSingle()
        if (assignmentError) console.error('Unable to load coach assignment:', assignmentError)
        if (assignment?.coach_id) {
          const { data: coach, error } = await supabase.from('profiles')
            .select('id, full_name, email').eq('id', assignment.coach_id).maybeSingle()
          if (error) console.error('Unable to load assigned coach:', error)
          if (coach) return coach
        }
        // Preserve the existing admin fallback if no assigned coach is visible.
        const { data: admin, error } = await supabase.from('profiles')
          .select('id, full_name, email').in('role', ['super_admin', 'admin'])
          .limit(1).maybeSingle()
        if (error) throw error
        return admin
      }

      const lookback = offsetCalendarDate(today, -60)
      const signupDate = athleteData.created_at
        ? getLocalDateString(new Date(athleteData.created_at)) : lookback
      const summaryStart = signupDate > lookback ? signupDate : lookback
      const secondaryRequest = Promise.allSettled([
        findCoach(),
        supabase.from('chat_messages').select('id', { count: 'exact', head: true })
          .eq('receiver_id', user.id).eq('read', false),
        supabase.from('daily_checkins').select('date, wellness_score')
          .eq('athlete_id', athleteData.id).gte('date', summaryStart).lte('date', today)
          .order('date', { ascending: false }),
        recommendationsRequest.then(async result => {
          if (!result.data?.daily_protein_g) return { data: [], error: null }
          // Only date/protein are needed for the streak; leave full meal records
          // to the history route rather than transferring them to this screen.
          return await supabase.from('meal_logs').select('date, protein')
            .eq('athlete_id', athleteData.id).gte('date', summaryStart).lte('date', today)
            .order('date', { ascending: false })
        }),
      ])

      const [recsResult, mealsResult, hydrationResult, checkinResult] = await criticalRequest
      for (const result of [recsResult, mealsResult, hydrationResult, checkinResult]) {
        if (result.error) throw result.error
      }
      const recsData = recsResult.data
      const mealsData = mealsResult.data || []
      const checkinData = checkinResult.data
      const totals = sumMealMacros(mealsData)
      // A stored score can lag behind today's inputs or streak. Show the
      // check-in status immediately, but withhold its number until reconciled.
      setTodayCheckin(checkinData ? { ...checkinData, wellness_score: null } : null)
      setStats(previous => ({
        ...previous,
        todayCalories: totals.calories,
        todayProtein: totals.protein,
        todayCarbs: totals.carbs,
        todayFat: totals.fat,
        todayWater: hydrationResult.data?.water_oz || 0,
        todayMealsCount: mealsData.length,
        calorieGoal: recsData?.daily_calories || 0,
        proteinGoal: recsData?.daily_protein_g || 0,
        carbsGoal: recsData?.daily_carbs_g || 0,
        fatGoal: recsData?.daily_fat_g || 0,
      }))
      setShowCheckinReminder(!checkinData && !sessionStorage.getItem('fuel_checkin_reminder_dismissed'))
      setLoadError(false)
      setLoading(false)
      criticalDataShown = true

      const [coachResult, unreadResult, checkinsResult, proteinResult] = await secondaryRequest
      if (coachResult.status === 'fulfilled') setCoachProfile(coachResult.value)
      else console.error('Unable to load coach contact:', coachResult.reason)
      if (unreadResult.status === 'fulfilled' && !unreadResult.value.error) {
        setUnreadMessageCount(unreadResult.value.count || 0)
      }
      if (checkinsResult.status !== 'fulfilled' || checkinsResult.value.error) {
        console.error('Unable to load dashboard summaries')
        return
      }
      const summaryCheckins = checkinsResult.value.data || []
      const checkinStreakCount = countCheckinStreak(summaryCheckins.map(row => row.date), today)
      setCheckinStreak(checkinStreakCount)
      const weekStart = offsetCalendarDate(today, -7)
      const proteinRows = proteinResult.status === 'fulfilled' && !proteinResult.value.error
        ? proteinResult.value.data || [] : null
      setStats(previous => ({
        ...previous,
        thisWeekCheckIns: summaryCheckins.filter(row => row.date >= weekStart).length,
        proteinStreak: proteinRows
          ? countProteinStreak(proteinRows, recsData?.daily_protein_g || 0, today)
          : previous.proteinStreak,
      }))

      if (checkinData) {
        const liveFuelScore = calculateFuelScore({
          sleep: checkinData.sleep_quality || 5,
          stress: checkinData.stress || 5,
          energy: checkinData.energy || 5,
          soreness: checkinData.soreness || 5,
          hydration: checkinData.hydration_status || 5,
          hunger: checkinData.hunger || 5,
        }, recsData ? {
          mealsLogged: mealsData.length,
          todayCalories: totals.calories,
          todayProtein: totals.protein,
          calorieGoal: recsData.daily_calories || 0,
          proteinGoal: recsData.daily_protein_g || 0,
        } : null, checkinStreakCount)
        setTodayCheckin({ ...checkinData, wellness_score: liveFuelScore })
        // Retain score persistence for coaches, but never hold the initial UI
        // behind this write. Scope the update to the athlete's own record.
        if (liveFuelScore !== checkinData.wellness_score) {
          const { error } = await supabase.from('daily_checkins')
            .update({ wellness_score: liveFuelScore })
            .eq('athlete_id', athleteData.id).eq('date', today)
          if (error) console.error('Unable to persist updated Fuel Score:', error)
        }
      }
    } catch (error) {
      console.error('Error loading dashboard:', error)
      // Keep an already-usable dashboard visible if a secondary request fails.
      if (!criticalDataShown) setLoadError(true)
      setLoading(false)
    } finally {
      setSummariesLoading(false)
    }
  }

  async function handleRefresh() {
    setRefreshing(true)
    await loadData()
    setRefreshing(false)
  }

  function dismissCheckinReminder() {
    setShowCheckinReminder(false)
    sessionStorage.setItem('fuel_checkin_reminder_dismissed', 'true')
  }

  async function handleSignOut() {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
    router.push('/login')
  }

  if (loadError) {
    return (
      <main style={{ fontFamily: 'var(--font-geist-sans), sans-serif' }} className="flex min-h-screen items-center justify-center bg-[#f6f7fa] px-4 text-slate-950">
        <div className="text-center" role="alert">
          <h1 className="mb-2 text-xl font-bold">Unable to load your dashboard</h1>
          <p className="mb-6 text-sm text-slate-600">Check your connection and try again.</p>
          <button type="button" onClick={() => { setLoadError(false); setLoading(true); loadData() }} className="min-h-12 rounded-xl bg-purple-600 px-6 py-3 font-semibold text-white hover:bg-purple-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2">Retry</button>
        </div>
      </main>
    )
  }

  if (loading) {
    return (
      <main style={{ fontFamily: 'var(--font-geist-sans), sans-serif' }} className="flex min-h-screen items-center justify-center bg-[#f6f7fa] text-slate-950">
        <div className="text-center" role="status">
          <span aria-hidden="true"><LightningBolt className="mx-auto mb-4 h-10 w-10 animate-pulse" /></span>
          <p className="text-slate-600">Loading your dashboard…</p>
        </div>
      </main>
    )
  }

  return (
    <main
      ref={mainRef}
      style={{ fontFamily: 'var(--font-geist-sans), sans-serif' }}
      className="h-[100dvh] min-w-0 overflow-x-hidden overflow-y-auto bg-[#f6f7fa] text-slate-950"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {pullDistance > 0 && (
        <div className="flex items-center justify-center overflow-hidden transition-all lg:ml-60 xl:ml-64" style={{ height: `${pullDistance}px` }}>
          <span role="status" className="text-xs text-slate-600">{pullDistance >= PULL_THRESHOLD ? (refreshing ? 'Refreshing…' : 'Release to refresh') : 'Pull to refresh'}</span>
        </div>
      )}
      <AthleteDashboardView
        fullName={profile?.full_name || null}
        stats={stats}
        todayCheckin={todayCheckin}
        checkinStreak={checkinStreak}
        summariesLoading={summariesLoading}
        refreshing={refreshing}
        unreadMessageCount={unreadMessageCount}
        coachAvailable={!!coachProfile}
        showCheckinReminder={showCheckinReminder && !showTutorial}
        onDismissCheckinReminder={dismissCheckinReminder}
        onRefresh={handleRefresh}
        onOpenChat={() => setShowChat(true)}
        onSignOut={handleSignOut}
      />

      {showChat && (
        <DashboardDialog titleId="dashboard-chat-title" onClose={() => setShowChat(false)} className="h-[min(48rem,calc(100dvh_-_2rem))] max-w-3xl">
          <div className="flex h-full flex-col bg-white text-slate-950">
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <h2 id="dashboard-chat-title" className="text-lg font-extrabold">{coachProfile ? `Chat with ${coachProfile.full_name?.split(' ')[0] || 'Coach'}` : 'Coach messages'}</h2>
              <button type="button" onClick={() => setShowChat(false)} aria-label="Close coach messages" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600"><X aria-hidden="true" className="h-5 w-5" /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              {athlete && userId && coachProfile ? (
                <ChatPanel
                  appearance="light"
                  athleteId={athlete.id}
                  currentUserId={userId}
                  otherUserId={coachProfile.id}
                  otherUserName={coachProfile.full_name || 'Your Coach'}
                  otherUserRole="Coach"
                  senderName={profile?.full_name || 'Athlete'}
                  senderRole={profile?.role || 'athlete'}
                  otherUserEmail={coachProfile.email}
                  onMessagesRead={() => setUnreadMessageCount(0)}
                />
              ) : (
                <p role="status" className="p-6 text-sm leading-relaxed text-slate-700">{summariesLoading ? 'Finding your coach contact…' : 'Your coach contact isn’t available yet. Please check back soon.'}</p>
              )}
            </div>
          </div>
        </DashboardDialog>
      )}

      {showTutorial && !showChat && (
        <DashboardDialog titleId="dashboard-intro-title" onClose={dismissTutorial}>
          <div className="p-6 sm:p-8">
            <div className="mb-5 flex items-center justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">Quick tour · {tutorialStep + 1} of {TUTORIAL_SLIDES.length}</span>
              <button type="button" onClick={dismissTutorial} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-slate-600 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600">Skip intro</button>
            </div>
            <h2 id="dashboard-intro-title" className="text-2xl font-bold tracking-tight">{TUTORIAL_SLIDES[tutorialStep].title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">{TUTORIAL_SLIDES[tutorialStep].description}</p>
            <div className="mt-6 flex items-center justify-between gap-3">
              {tutorialStep > 0 ? <button type="button" onClick={() => setTutorialStep(step => step - 1)} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600">Back</button> : <span />}
              <button type="button" onClick={() => tutorialStep < TUTORIAL_SLIDES.length - 1 ? setTutorialStep(step => step + 1) : dismissTutorial()} className="min-h-12 rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white hover:bg-purple-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2">{tutorialStep < TUTORIAL_SLIDES.length - 1 ? 'Next' : 'Get started'}</button>
            </div>
          </div>
        </DashboardDialog>
      )}
    </main>
  )
}
