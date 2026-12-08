'use client'

import { useCallback, useDeferredValue, useEffect, useState, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button, Card, CardContent, athletePageStyle, athleteFocusStyle } from '@/components/athlete-ui'
import { getLocalDateString } from '@/lib/utils/date'
import {
  HISTORY_COLUMNS,
  createHistoryRequestPool,
  formatHistoryDate,
  formatHistoryTime,
  groupHistoryMeals,
  historyPageFilter,
  isWithinLoadedHistory,
  loadCompleteHistoryPage,
  matchesHistorySearch,
  mergeHistoryRows,
  type HistoryCursor,
} from '@/lib/performance/history-performance'

interface MealLog {
  id: string
  athlete_id: string
  meal_title: string
  description: string | null
  photo_url: string | null
  calories: number
  protein: number
  carbs: number
  fat: number
  confidence: 'high' | 'medium' | 'low' | null
  ai_feedback: string | null
  ai_next_step: string | null
  meal_type: 'breakfast' | 'lunch' | 'dinner' | 'snack' | null
  date: string | null
  logged_at: string
  created_at: string
}

export default function MealHistoryPage() {
  const router = useRouter()
  const [supabase] = useState(createClient)
  const [requests] = useState(createHistoryRequestPool)
  const [loading, setLoading] = useState(true)
  const [meals, setMeals] = useState<MealLog[]>([])
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const deferredSearch = useDeferredValue(search)
  const [searching, setSearching] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const identity = useRef<{ userId: string; athleteId: string } | null>(null)
  const identityEpoch = useRef(0)
  const pendingWrites = useRef(new Set<string>())
  const loadGeneration = useRef(0)
  const morePending = useRef<number | null>(null)
  const mutationVersion = useRef(0)
  const history = useRef<{ initialized: boolean; query: string; cursor?: HistoryCursor; hasMore: boolean }>({
    initialized: false, query: '', hasMore: false,
  })
  // Overlay only this mount's successful writes if an older in-flight read arrives later.
  const changedRows = useRef(new Map<string, MealLog>())
  const deletedRows = useRef(new Set<string>())
  const [expandedDays, setExpandedDays] = useState<Set<string>>(new Set())
  const [expandedMeals, setExpandedMeals] = useState<Set<string>>(new Set())
  const [loggingAgain, setLoggingAgain] = useState<string | null>(null)
  const [loggedSuccess, setLoggedSuccess] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [savingTemplate, setSavingTemplate] = useState<string | null>(null)
  const [savedTemplate, setSavedTemplate] = useState<string | null>(null)
  const [relogPicker, setRelogPicker] = useState<string | null>(null) // meal.id when picker is open
  const [editingMeal, setEditingMeal] = useState<string | null>(null) // meal.id being edited
  const [relogForm, setRelogForm] = useState<{
    meal_title: string
    description: string
    calories: string
    protein: string
    carbs: string
    fat: string
    meal_type: 'breakfast' | 'lunch' | 'dinner' | 'snack'
    date: string
  }>({ meal_title: '', description: '', calories: '', protein: '', carbs: '', fat: '', meal_type: 'breakfast', date: '' })
  const [editForm, setEditForm] = useState<{
    meal_title: string
    description: string
    calories: string
    protein: string
    carbs: string
    fat: string
    meal_type: 'breakfast' | 'lunch' | 'dinner' | 'snack'
  }>({ meal_title: '', description: '', calories: '', protein: '', carbs: '', fat: '', meal_type: 'breakfast' })
  const [saving, setSaving] = useState(false)

  // One identity lookup per mounted account, with pending work shared during Strict Mode replay.
  const resolveAthlete = useCallback(async () => {
    if (identity.current) return identity.current
    const epoch = identityEpoch.current
    return requests.run(`identity:${epoch}`, async () => {
      const { data: { user }, error: authError } = await supabase.auth.getUser()
      if (epoch !== identityEpoch.current) return null
      if (authError) throw authError
      if (!user) {
        router.push('/login')
        return null
      }
      const { data: athlete, error } = await supabase
        .from('athletes').select('id').eq('profile_id', user.id).single()
      if (epoch !== identityEpoch.current) return null
      if (error && error.code !== 'PGRST116') throw error
      if (!athlete) {
        router.push('/athlete/onboarding')
        return null
      }
      identity.current = { userId: user.id, athleteId: athlete.id }
      return identity.current
    })
  }, [requests, router, supabase])

  const fetchPage = useCallback((athleteId: string, term: string, cursor?: HistoryCursor) => {
    const key = JSON.stringify(['history', identityEpoch.current, athleteId, term, cursor, mutationVersion.current])
    return requests.run(key, () => loadCompleteHistoryPage<MealLog>(async request => {
      let rows = supabase.from('meal_logs').select(HISTORY_COLUMNS).eq('athlete_id', athleteId)
      if (request.boundary) {
        rows = request.boundary.date === null
          ? rows.is('date', null)
          : rows.eq('date', request.boundary.date)
      }
      const filter = historyPageFilter(term, request.boundary ? undefined : request.cursor)
      if (filter) rows = rows.or(filter)
      const { data, error } = await rows
        .order('date', { ascending: false, nullsFirst: false })
        .order('logged_at', { ascending: false, nullsFirst: false })
        .order('id', { ascending: false })
        .range(request.offset, request.offset + request.limit - 1)
      if (error) throw error
      return (data || []) as MealLog[]
    }, cursor))
  }, [requests, supabase])

  const reconcileRows = useCallback((rows: MealLog[], term: string, cursor: HistoryCursor | undefined, more: boolean) => {
    const current = rows
      .filter(row => !deletedRows.current.has(row.id))
      .map(row => changedRows.current.get(row.id) || row)
      .filter(row => matchesHistorySearch(row, term))
    const changed = Array.from(changedRows.current.values()).filter(row =>
      !deletedRows.current.has(row.id) && matchesHistorySearch(row, term) && isWithinLoadedHistory(row.date, cursor, more)
    )
    return mergeHistoryRows(current, changed)
  }, [])

  useEffect(() => {
    // Typing remains immediate; only the server query is debounced.
    const timer = setTimeout(() => setQuery(search.toLowerCase()), 250)
    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== 'SIGNED_OUT' && (!identity.current || session?.user.id === identity.current.userId)) return
      identityEpoch.current += 1
      loadGeneration.current += 1
      identity.current = null
      morePending.current = null
      history.current = { initialized: false, query: '', hasMore: false }
      changedRows.current.clear()
      deletedRows.current.clear()
      setMeals([])
      setHasMore(false)
      setLoading(true)
      setLoadError(null)
      setExpandedDays(new Set())
      setExpandedMeals(new Set())
      setRelogPicker(null)
      setEditingMeal(null)
      setLoggingAgain(null)
      setLoggedSuccess(null)
      setSavingTemplate(null)
      setSavedTemplate(null)
      setConfirmDelete(null)
      setDeleting(null)
      setSaving(false)
      if (event === 'SIGNED_OUT') router.push('/login')
      else setReloadKey(value => value + 1)
    })
    return () => subscription.unsubscribe()
  }, [supabase, router])

  useEffect(() => {
    let active = true
    const generation = ++loadGeneration.current
    async function loadMeals() {
      setLoadError(null)
      setSearching(history.current.initialized)
      morePending.current = null
      setLoadingMore(false)
      try {
        const athlete = await resolveAthlete()
        if (!athlete || !active || generation !== loadGeneration.current) return
        const page = await fetchPage(athlete.athleteId, query)
        if (!active || generation !== loadGeneration.current) return
        const firstLoad = !history.current.initialized
        history.current = { initialized: true, query, cursor: page.cursor, hasMore: page.hasMore }
        setMeals(reconcileRows(page.rows, query, page.cursor, page.hasMore))
        setHasMore(page.hasMore)
        if (firstLoad) setExpandedDays(new Set([getLocalDateString()]))
      } catch (error) {
        if (active && generation === loadGeneration.current) {
          console.error('Error loading meal history:', error)
          setLoadError('Could not load meal history. Please try again.')
        }
      } finally {
        if (active && generation === loadGeneration.current) {
          setLoading(false)
          setSearching(false)
        }
      }
    }
    void loadMeals()
    return () => { active = false }
  }, [query, reloadKey, resolveAthlete, fetchPage, reconcileRows])

  // Invalidate late responses on real unmount; Strict Mode replay shares pending requests.
  useEffect(() => () => { loadGeneration.current += 1 }, [])

  async function loadMore() {
    const snapshot = history.current
    if (morePending.current !== null || searching || !snapshot.hasMore || snapshot.query !== query || query !== search.toLowerCase()) return
    const generation = loadGeneration.current
    morePending.current = generation
    setLoadingMore(true)
    setLoadError(null)
    try {
      const athlete = await resolveAthlete()
      if (!athlete) return
      const page = await fetchPage(athlete.athleteId, snapshot.query, snapshot.cursor)
      if (generation !== loadGeneration.current) return
      history.current = { ...snapshot, cursor: page.cursor, hasMore: page.hasMore }
      setMeals(previous => reconcileRows(mergeHistoryRows(page.rows, previous), snapshot.query, page.cursor, page.hasMore))
      setHasMore(page.hasMore)
    } catch (error) {
      if (generation === loadGeneration.current) {
        console.error('Error loading older meals:', error)
        setLoadError('Could not load older meals. Please try again.')
      }
    } finally {
      if (morePending.current === generation) morePending.current = null
      if (generation === loadGeneration.current) setLoadingMore(false)
    }
  }

  function rememberMeal(row: MealLog) {
    mutationVersion.current += 1
    changedRows.current.set(row.id, row)
    const snapshot = history.current
    if (matchesHistorySearch(row, snapshot.query) && isWithinLoadedHistory(row.date, snapshot.cursor, snapshot.hasMore)) {
      setMeals(previous => mergeHistoryRows(previous, [row]))
    } else {
      setMeals(previous => previous.filter(meal => meal.id !== row.id))
    }
  }

  const dayGroups = useMemo(() => groupHistoryMeals(meals, deferredSearch), [meals, deferredSearch])
  const today = getLocalDateString()
  const searchPending = searching || query !== search.toLowerCase()

  function toggleDay(date: string) {
    setExpandedDays(prev => {
      const next = new Set(prev)
      if (next.has(date)) next.delete(date)
      else next.add(date)
      return next
    })
  }

  function toggleMeal(id: string) {
    setExpandedMeals(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function formatTime(isoStr: string): string {
    return formatHistoryTime(isoStr)
  }

  function startRelogEdit(meal: MealLog) {
    setRelogForm({
      meal_title: meal.meal_title || '',
      description: meal.description || '',
      calories: String(meal.calories || 0),
      protein: String(meal.protein || 0),
      carbs: String(meal.carbs || 0),
      fat: String(meal.fat || 0),
      meal_type: meal.meal_type || 'breakfast',
      date: getLocalDateString(),
    })
    setRelogPicker(meal.id)
  }

  async function saveRelog(meal: MealLog) {
    const key = `relog:${meal.id}`
    if (pendingWrites.current.has(key) || !relogForm.meal_title.trim() || !relogForm.date) return
    pendingWrites.current.add(key)
    const epoch = identityEpoch.current
    setLoggingAgain(meal.id)
    try {
      const athlete = await resolveAthlete()
      if (!athlete || epoch !== identityEpoch.current) return

      const { data, error } = await supabase.from('meal_logs').insert({
        athlete_id: athlete.athleteId,
        meal_title: relogForm.meal_title.trim(),
        description: relogForm.description.trim() || null,
        photo_url: meal.photo_url,
        calories: parseFloat(relogForm.calories) || 0,
        protein: parseFloat(relogForm.protein) || 0,
        carbs: parseFloat(relogForm.carbs) || 0,
        fat: parseFloat(relogForm.fat) || 0,
        confidence: meal.confidence,
        ai_feedback: meal.ai_feedback,
        ai_next_step: meal.ai_next_step,
        meal_type: relogForm.meal_type,
        date: relogForm.date,
        logged_at: new Date().toISOString(),
      }).select(HISTORY_COLUMNS).single()

      if (epoch !== identityEpoch.current) return
      if (error) throw error
      if (data) {
        // The returned row has a new id; never change the source meal when logging a copy.
        rememberMeal(data as MealLog)
        setLoggedSuccess(meal.id)
        setRelogPicker(null)
        setTimeout(() => setLoggedSuccess(null), 2000)
      }
    } catch (err) {
      console.error('Error saving relogged meal:', err)
    } finally {
      pendingWrites.current.delete(key)
      if (epoch === identityEpoch.current) setLoggingAgain(null)
    }
  }

  async function deleteMeal(mealId: string) {
    const key = `delete:${mealId}`
    if (pendingWrites.current.has(key)) return
    pendingWrites.current.add(key)
    const epoch = identityEpoch.current
    setDeleting(mealId)
    try {
      const athlete = await resolveAthlete()
      if (!athlete || epoch !== identityEpoch.current) return
      const { error } = await supabase
        .from('meal_logs')
        .delete()
        .eq('id', mealId)
        .eq('athlete_id', athlete.athleteId)

      if (epoch !== identityEpoch.current) return
      if (!error) {
        mutationVersion.current += 1
        deletedRows.current.add(mealId)
        changedRows.current.delete(mealId)
        setMeals(prev => prev.filter(m => m.id !== mealId))
        setConfirmDelete(null)
      }
    } catch (err) {
      console.error('Error deleting meal:', err)
    } finally {
      pendingWrites.current.delete(key)
      if (epoch === identityEpoch.current) setDeleting(null)
    }
  }

  async function saveMealAsTemplate(meal: MealLog) {
    const key = `template:${meal.id}`
    if (pendingWrites.current.has(key)) return
    pendingWrites.current.add(key)
    const epoch = identityEpoch.current
    setSavingTemplate(meal.id)
    try {
      const athlete = await resolveAthlete()
      if (!athlete || epoch !== identityEpoch.current) return

      const { error } = await supabase.from('meal_templates').insert({
        athlete_id: athlete.athleteId,
        title: meal.meal_title,
        description: meal.description,
        calories: meal.calories,
        protein: meal.protein,
        carbs: meal.carbs,
        fat: meal.fat,
        meal_type: meal.meal_type,
        source: meal.confidence ? 'corrected_ai' : 'manual',
      })
      if (epoch !== identityEpoch.current) return
      if (!error) {
        setSavedTemplate(meal.id)
        setTimeout(() => setSavedTemplate(null), 2200)
      } else {
        console.error('Error saving meal template:', error)
      }
    } catch (err) {
      console.error('Error saving meal template:', err)
    } finally {
      pendingWrites.current.delete(key)
      if (epoch === identityEpoch.current) setSavingTemplate(null)
    }
  }

  function startEdit(meal: MealLog) {
    setEditForm({
      meal_title: meal.meal_title || '',
      description: meal.description || '',
      calories: String(meal.calories || 0),
      protein: String(meal.protein || 0),
      carbs: String(meal.carbs || 0),
      fat: String(meal.fat || 0),
      meal_type: meal.meal_type || 'breakfast',
    })
    setEditingMeal(meal.id)
  }

  async function saveEdit(mealId: string) {
    const key = `edit:${mealId}`
    if (pendingWrites.current.has(key)) return
    pendingWrites.current.add(key)
    const epoch = identityEpoch.current
    setSaving(true)
    try {
      const athlete = await resolveAthlete()
      if (!athlete || epoch !== identityEpoch.current) return
      const { error } = await supabase
        .from('meal_logs')
        .update({
          meal_title: editForm.meal_title,
          description: editForm.description || null,
          calories: parseFloat(editForm.calories) || 0,
          protein: parseFloat(editForm.protein) || 0,
          carbs: parseFloat(editForm.carbs) || 0,
          fat: parseFloat(editForm.fat) || 0,
          meal_type: editForm.meal_type,
        })
        .eq('id', mealId)
        .eq('athlete_id', athlete.athleteId)

      if (epoch !== identityEpoch.current) return
      if (!error) {
        const original = meals.find(meal => meal.id === mealId)
        if (original) rememberMeal({
          ...original,
          meal_title: editForm.meal_title,
          description: editForm.description || null,
          calories: parseFloat(editForm.calories) || 0,
          protein: parseFloat(editForm.protein) || 0,
          carbs: parseFloat(editForm.carbs) || 0,
          fat: parseFloat(editForm.fat) || 0,
          meal_type: editForm.meal_type,
        })
        setEditingMeal(null)
      }
    } catch (err) {
      console.error('Error saving meal edit:', err)
    } finally {
      pendingWrites.current.delete(key)
      if (epoch === identityEpoch.current) setSaving(false)
    }
  }

  const totalMealsCount = dayGroups.reduce((count, group) => count + group.meals.length, 0)
  const totalDays = dayGroups.length

  return (
    <main style={athletePageStyle} className="min-h-screen min-w-0 bg-[#f6f7fa] pb-20 text-slate-950">
      {/* Compact task header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-4xl px-4 py-5 sm:px-6 sm:py-6">
          <button
            onClick={() => router.push('/athlete/dashboard')}
            className={`mb-5 inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-bold text-purple-600 hover:bg-purple-600/10 ${athleteFocusStyle}`}
          >
            <span aria-hidden="true">←</span> Dashboard
          </button>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="mb-2 text-xs font-extrabold uppercase tracking-widest text-purple-600">Your nutrition journal</p>
              <h1 className="text-[32px] font-black leading-tight tracking-tight text-slate-950 sm:text-5xl">Meal History</h1>
              <p className="mt-3 text-sm leading-relaxed text-slate-700 sm:text-base">
                <span className="font-extrabold text-purple-600">{totalMealsCount}</span> meal{totalMealsCount !== 1 ? 's' : ''} across <span className="font-extrabold text-purple-600">{totalDays}</span> day{totalDays !== 1 ? 's' : ''}
                {hasMore ? ' loaded' : ''}
              </p>
            </div>
            <Button onClick={() => router.push('/athlete/meals')}>+ Log Meal</Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
        {/* Search */}
        <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <label htmlFor="meal-history-search" className="mb-2 block text-sm font-bold text-slate-950">Search all meal history</label>
          <div className="relative">
            <span aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-600">🔍</span>
            <input
              id="meal-history-search"
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label="Search all meal history"
              placeholder="Search meals..."
              className="min-h-12 w-full min-w-0 rounded-xl border border-slate-300 bg-white py-3 pl-11 pr-14 text-base text-slate-950 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                aria-label="Clear meal search"
                className={`absolute right-1 top-1/2 flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 ${athleteFocusStyle}`}
              >
                ✕
              </button>
            )}
          </div>
          {searchPending && <p role="status" className="mt-2 text-sm font-medium text-slate-700">Searching all history...</p>}
          {hasMore && !searchPending && <p className="mt-2 text-sm text-slate-700">Showing recent results. Load older meals below to see more.</p>}
        </div>

        {loadError && (
          <div role="alert" className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm font-medium text-red-800">
            <p>{loadError}</p>
            <button onClick={() => setReloadKey(value => value + 1)} className={`mt-2 inline-flex min-h-11 items-center rounded-lg px-2 font-bold underline underline-offset-4 hover:bg-red-100 ${athleteFocusStyle}`}>Retry history</button>
          </div>
        )}

        {loading && (
          <div role="status" className="rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center font-semibold text-slate-700">Loading meal history...</div>
        )}

        {/* Empty State */}
        {dayGroups.length === 0 && !loading && !searchPending && !loadError && (
          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center sm:py-16">
            <div className="mb-4 text-5xl">🍽️</div>
            {search ? (
              <>
                <h3 className="mb-2 text-2xl font-extrabold tracking-tight text-slate-950">No meals found</h3>
                <p className="mx-auto mb-6 max-w-sm text-base leading-relaxed text-slate-700">Try a different search term</p>
                <Button onClick={() => setSearch('')} variant="secondary">
                  Clear Search
                </Button>
              </>
            ) : (
              <>
                <h3 className="mb-2 text-2xl font-extrabold tracking-tight text-slate-950">No meals logged yet</h3>
                <p className="mx-auto mb-6 max-w-sm text-base leading-relaxed text-slate-700">Start tracking your nutrition to see your history here</p>
                <Button
                  onClick={() => router.push('/athlete/meals')}
                  className="bg-[#AAFF00] text-slate-950 hover:bg-[#9aeb00]"
                >
                  Log Your First Meal
                </Button>
              </>
            )}
          </div>
        )}

        {/* Day Groups */}
        <div className="space-y-6">
          {dayGroups.map(group => {
            const isExpanded = expandedDays.has(group.date)

            return (
              <div key={group.date}>
                {/* Day Header */}
                <button
                  onClick={() => toggleDay(group.date)}
                  aria-expanded={isExpanded}
                  aria-controls={`history-day-${group.date}`}
                  className={`flex min-h-11 w-full min-w-0 flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-purple-600 sm:flex-row sm:items-center sm:justify-between sm:p-5 ${athleteFocusStyle}`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="text-lg">{isExpanded ? '▾' : '▸'}</span>
                    <div className="text-left">
                      <h3 className="text-2xl font-black tracking-tight text-slate-950">{formatHistoryDate(group.date, today)}</h3>
                      <p className="text-sm text-slate-700">
                        {group.meals.length} meal{group.meals.length !== 1 ? 's' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="min-w-0 text-left sm:text-right">
                    <p className="text-3xl font-black tracking-tight text-purple-600">
                      {Math.round(group.totals.calories)} kcal
                    </p>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium text-slate-700">
                      <span>{Math.round(group.totals.protein)}g P</span>
                      <span>{Math.round(group.totals.carbs)}g C</span>
                      <span>{Math.round(group.totals.fat)}g F</span>
                    </div>
                  </div>
                </button>

                {/* Meals for this day */}
                {isExpanded && (
                  <div id={`history-day-${group.date}`} className="mt-3 space-y-3 sm:pl-4">
                    {group.meals.map(meal => {
                      const isMealExpanded = expandedMeals.has(meal.id)
                      const totalMacros = (meal.protein || 0) + (meal.carbs || 0) + (meal.fat || 0)
                      const proteinPct = totalMacros > 0 ? ((meal.protein || 0) / totalMacros) * 100 : 0
                      const carbsPct = totalMacros > 0 ? ((meal.carbs || 0) / totalMacros) * 100 : 0
                      const fatPct = totalMacros > 0 ? ((meal.fat || 0) / totalMacros) * 100 : 0

                      return (
                        <Card key={meal.id} className="border-slate-200 p-4 sm:p-5">
                          <CardContent>
                            {/* Meal Summary Row */}
                            <button
                              onClick={() => toggleMeal(meal.id)}
                              aria-expanded={isMealExpanded}
                              aria-controls={`history-meal-${meal.id}`}
                              className={`block min-h-11 w-full min-w-0 rounded-lg text-left ${athleteFocusStyle}`}
                            >
                              <div className="flex min-w-0 items-start justify-between gap-3">
                                <div className="flex-1 min-w-0">
                                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                                    <h4 className="w-full break-words text-lg font-extrabold leading-tight tracking-tight text-slate-950 sm:text-xl">
                                      {meal.meal_title}
                                    </h4>
                                    {meal.meal_type && (
                                      <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold capitalize text-slate-800">
                                        {meal.meal_type === 'breakfast' ? '🌅' : meal.meal_type === 'lunch' ? '☀️' : meal.meal_type === 'dinner' ? '🌙' : '🍎'} {meal.meal_type}
                                      </span>
                                    )}
                                    {meal.confidence && (
                                      <span aria-label={`AI confidence: ${meal.confidence}`} className={`text-xs px-1.5 py-0.5 rounded flex-shrink-0 ${
                                        meal.confidence === 'high' ? 'bg-green-50 text-green-800' :
                                        meal.confidence === 'medium' ? 'bg-amber-50 text-amber-800' :
                                        'bg-purple-600/10 text-purple-600'
                                      }`}>
                                        {meal.confidence === 'high' ? '✓' : meal.confidence === 'medium' ? '~' : '?'}
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-2 text-sm text-slate-700">
                                    {formatTime(meal.logged_at || meal.created_at)}
                                  </p>
                                </div>
                                <div className="max-w-[45%] shrink-0 text-right">
                                  <p className="break-words text-3xl font-black tracking-tight text-purple-600">{meal.calories || 0}</p>
                                  <p className="text-sm text-slate-700">kcal</p>
                                </div>
                              </div>

                              {/* Quick Macro Bar */}
                              <div aria-hidden="true" className="mt-4 flex h-2 overflow-hidden rounded-full bg-slate-100">
                                <div className="bg-blue-500" style={{ width: `${proteinPct}%` }} />
                                <div className="bg-purple-500" style={{ width: `${carbsPct}%` }} />
                                <div className="bg-yellow-500" style={{ width: `${fatPct}%` }} />
                              </div>
                              <div className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-sm font-medium text-slate-700">
                                <span>P: {meal.protein || 0}g</span>
                                <span>C: {meal.carbs || 0}g</span>
                                <span>F: {meal.fat || 0}g</span>
                              </div>
                            </button>

                            {/* Expanded Details */}
                            {isMealExpanded && (
                              <div id={`history-meal-${meal.id}`} className="mt-4 space-y-4 border-t border-slate-200 pt-5">

                                {/* Edit Mode */}
                                {editingMeal === meal.id ? (
                                  <div className="space-y-4" onClick={(e) => e.stopPropagation()}>
                                    {/* Meal Title */}
                                    <div>
                                      <label htmlFor={`history-editForm-meal_title-${meal.id}`} className="mb-2 block text-sm font-bold text-slate-950">Meal Name</label>
                                      <input
                                        id={`history-editForm-meal_title-${meal.id}`}
                                        type="text"
                                        value={editForm.meal_title}
                                        onChange={(e) => setEditForm(prev => ({ ...prev, meal_title: e.target.value }))}
                                        className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-950 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2"
                                      />
                                    </div>

                                    {/* Meal Type */}
                                    <div>
                                      <p id={`history-category-${meal.id}`} className="mb-2 block text-sm font-bold text-slate-950">Category</p>
                                      <div role="group" aria-labelledby={`history-category-${meal.id}`} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                        {(['breakfast', 'lunch', 'dinner', 'snack'] as const).map(type => (
                                          <button
                                            key={type}
                                            type="button"
                                            aria-pressed={editForm.meal_type === type}
                                            onClick={() => setEditForm(prev => ({ ...prev, meal_type: type }))}
                                            className={`min-h-11 rounded-xl border px-2 py-3 text-sm font-bold capitalize transition-colors ${
                                              editForm.meal_type === type
                                                ? 'border-purple-600 bg-purple-600/10 text-purple-600'
                                                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                                            } ${athleteFocusStyle}`}
                                          >
                                            {type}
                                          </button>
                                        ))}
                                      </div>
                                    </div>

                                    {/* Macros */}
                                    <div>
                                      <p className="mb-2 block text-sm font-bold text-slate-950">Macros</p>
                                      <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
                                        <div>
                                          <label htmlFor={`history-editForm-calories-${meal.id}`} className="mb-2 block text-sm font-bold text-slate-950">Calories</label>
                                          <input
                                            id={`history-editForm-calories-${meal.id}`}
                                            type="number"
                                            value={editForm.calories}
                                            onChange={(e) => setEditForm(prev => ({ ...prev, calories: e.target.value }))}
                                            className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-950 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2"
                                          />
                                        </div>
                                        <div>
                                          <label htmlFor={`history-editForm-protein-${meal.id}`} className="mb-2 block text-sm font-bold text-slate-950">Protein (g)</label>
                                          <input
                                            id={`history-editForm-protein-${meal.id}`}
                                            type="number"
                                            value={editForm.protein}
                                            onChange={(e) => setEditForm(prev => ({ ...prev, protein: e.target.value }))}
                                            className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-950 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2"
                                          />
                                        </div>
                                        <div>
                                          <label htmlFor={`history-editForm-carbs-${meal.id}`} className="mb-2 block text-sm font-bold text-slate-950">Carbs (g)</label>
                                          <input
                                            id={`history-editForm-carbs-${meal.id}`}
                                            type="number"
                                            value={editForm.carbs}
                                            onChange={(e) => setEditForm(prev => ({ ...prev, carbs: e.target.value }))}
                                            className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-950 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2"
                                          />
                                        </div>
                                        <div>
                                          <label htmlFor={`history-editForm-fat-${meal.id}`} className="mb-2 block text-sm font-bold text-slate-950">Fat (g)</label>
                                          <input
                                            id={`history-editForm-fat-${meal.id}`}
                                            type="number"
                                            value={editForm.fat}
                                            onChange={(e) => setEditForm(prev => ({ ...prev, fat: e.target.value }))}
                                            className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-950 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2"
                                          />
                                        </div>
                                      </div>
                                    </div>

                                    {/* Description */}
                                    <div>
                                      <label htmlFor={`history-editForm-description-${meal.id}`} className="mb-2 block text-sm font-bold text-slate-950">Description</label>
                                      <textarea
                                        id={`history-editForm-description-${meal.id}`}
                                        value={editForm.description}
                                        onChange={(e) => setEditForm(prev => ({ ...prev, description: e.target.value }))}
                                        rows={2}
                                        className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-950 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2 resize-y"
                                        placeholder="What did you eat?"
                                      />
                                    </div>

                                    {/* Save / Cancel */}
                                    <div className="flex flex-wrap gap-2">
                                      <button
                                        onClick={() => saveEdit(meal.id)}
                                        disabled={saving || !editForm.meal_title.trim()}
                                        className={`min-h-11 flex-1 rounded-xl bg-[#AAFF00] px-4 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-[#9aeb00] disabled:opacity-50 ${athleteFocusStyle}`}
                                      >
                                        {saving ? '⏳ Saving...' : '✓ Save Changes'}
                                      </button>
                                      <button
                                        onClick={() => setEditingMeal(null)}
                                        className={`min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-100 ${athleteFocusStyle}`}
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                <>
                                {/* Photo */}
                                {meal.photo_url && (
                                  <img
                                    src={meal.photo_url}
                                    alt={meal.meal_title}
                                    loading="lazy"
                                    decoding="async"
                                    className="h-48 w-full rounded-xl object-cover sm:h-64"
                                  />
                                )}

                                {/* Description */}
                                {meal.description && (
                                  <div>
                                    <p className="mb-2 text-sm font-bold text-slate-950">Description</p>
                                    <p className="break-words text-sm leading-relaxed text-slate-800">{meal.description}</p>
                                  </div>
                                )}

                                {/* Detailed Macros */}
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                                    <p className="text-sm text-slate-700">Calories</p>
                                    <p className="text-2xl font-black tracking-tight text-slate-950">{meal.calories || 0}</p>
                                    <p className="text-sm text-slate-700">kcal</p>
                                  </div>
                                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                                    <p className="text-sm font-semibold text-blue-800">Protein</p>
                                    <p className="text-2xl font-black tracking-tight text-slate-950">{meal.protein || 0}g</p>
                                    <p className="text-sm text-slate-700">{Math.round(proteinPct)}%</p>
                                  </div>
                                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                                    <p className="text-sm font-semibold text-purple-600">Carbs</p>
                                    <p className="text-2xl font-black tracking-tight text-slate-950">{meal.carbs || 0}g</p>
                                    <p className="text-sm text-slate-700">{Math.round(carbsPct)}%</p>
                                  </div>
                                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                                    <p className="text-sm font-semibold text-amber-800">Fat</p>
                                    <p className="text-2xl font-black tracking-tight text-slate-950">{meal.fat || 0}g</p>
                                    <p className="text-sm text-slate-700">{Math.round(fatPct)}%</p>
                                  </div>
                                </div>

                                {/* AI Feedback */}
                                {meal.ai_feedback && (
                                  <div className="rounded-xl border border-purple-600/20 bg-purple-600/5 p-4">
                                    <p className="mb-2 text-sm font-bold text-purple-600">💡 Coach&apos;s Feedback</p>
                                    <p className="break-words text-sm leading-relaxed text-slate-800">{meal.ai_feedback}</p>
                                  </div>
                                )}

                                {/* Next Step */}
                                {meal.ai_next_step && (
                                  <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
                                    <p className="mb-2 text-sm font-bold text-slate-950">Next Step</p>
                                    <p className="break-words text-sm leading-relaxed text-blue-800">{meal.ai_next_step}</p>
                                  </div>
                                )}

                                {/* Confidence */}
                                {meal.confidence && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                                    <span className="text-slate-700">AI Confidence</span>
                                    <span className={`text-xs font-bold uppercase px-3 py-1 rounded-full ${
                                      meal.confidence === 'high' ? 'bg-green-50 text-green-800' :
                                      meal.confidence === 'medium' ? 'bg-amber-50 text-amber-800' :
                                      'bg-red-50 text-red-800'
                                    }`}>
                                      {meal.confidence}
                                    </span>
                                  </div>
                                )}

                                {/* Action Buttons */}
                                <div className="flex flex-col gap-2 mt-2">
                                  {/* Meal type picker (shown when re-logging) */}
                                  {relogPicker === meal.id && (
                                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-4" onClick={(e) => e.stopPropagation()}>
                                      <div>
                                        <p className="text-base font-extrabold text-slate-950">Customize before logging</p>
                                        <p className="mt-2 text-sm leading-relaxed text-slate-700">Change the portion details and macro totals for this copy. The original history entry will stay unchanged.</p>
                                      </div>
                                      <div>
                                        <label htmlFor={`history-relogForm-meal_title-${meal.id}`} className="mb-2 block text-sm font-bold text-slate-950">Meal name</label>
                                        <input
                                          id={`history-relogForm-meal_title-${meal.id}`}
                                          type="text"
                                          value={relogForm.meal_title}
                                          onChange={(e) => setRelogForm(prev => ({ ...prev, meal_title: e.target.value }))}
                                          className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-950 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2"
                                        />
                                      </div>
                                      <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
                                        <div>
                                          <label htmlFor={`history-relogForm-date-${meal.id}`} className="mb-2 block text-sm font-bold text-slate-950">Log date</label>
                                          <input
                                            id={`history-relogForm-date-${meal.id}`}
                                            type="date"
                                            value={relogForm.date}
                                            onChange={(e) => setRelogForm(prev => ({ ...prev, date: e.target.value }))}
                                            className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-950 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2"
                                          />
                                        </div>
                                        <div>
                                          <label htmlFor={`history-relogForm-meal_type-${meal.id}`} className="mb-2 block text-sm font-bold text-slate-950">Meal type</label>
                                          <select
                                            id={`history-relogForm-meal_type-${meal.id}`}
                                            value={relogForm.meal_type}
                                            onChange={(e) => setRelogForm(prev => ({ ...prev, meal_type: e.target.value as typeof prev.meal_type }))}
                                            className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-950 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2"
                                          >
                                            {(['breakfast', 'lunch', 'dinner', 'snack'] as const).map(type => <option key={type} value={type}>{type}</option>)}
                                          </select>
                                        </div>
                                      </div>
                                      <div>
                                        <label htmlFor={`history-relogForm-description-${meal.id}`} className="mb-2 block text-sm font-bold text-slate-950">What changed?</label>
                                        <textarea
                                          id={`history-relogForm-description-${meal.id}`}
                                          value={relogForm.description}
                                          onChange={(e) => setRelogForm(prev => ({ ...prev, description: e.target.value }))}
                                          rows={2}
                                          placeholder="Example: 2 cups rice instead of 1 cup; added avocado"
                                          className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-950 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2 resize-y"
                                        />
                                      </div>
                                      <div>
                                        <p className="mb-2 block text-sm font-bold text-slate-950">Updated totals</p>
                                        <div className="mt-2 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
                                          {([['calories', 'Calories'], ['protein', 'Protein (g)'], ['carbs', 'Carbs (g)'], ['fat', 'Fat (g)']] as const).map(([field, label]) => (
                                            <div key={field}>
                                              <label htmlFor={`history-relogForm-${field}-${meal.id}`} className="mb-2 block text-sm font-bold text-slate-950">{label}</label>
                                              <input
                                                id={`history-relogForm-${field}-${meal.id}`}
                                                type="number"
                                                min="0"
                                                step="any"
                                                value={relogForm[field]}
                                                onChange={(e) => setRelogForm(prev => ({ ...prev, [field]: e.target.value }))}
                                                className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-950 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2"
                                              />
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                      <div className="flex flex-wrap gap-2">
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            saveRelog(meal)
                                          }}
                                          disabled={loggingAgain === meal.id || !relogForm.meal_title.trim() || !relogForm.date}
                                          className={`min-h-11 flex-1 rounded-xl bg-[#AAFF00] px-4 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-[#9aeb00] disabled:opacity-50 ${athleteFocusStyle}`}
                                        >
                                          {loggingAgain === meal.id ? '⏳ Saving...' : '✓ Save Copy'}
                                        </button>
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            setRelogPicker(null)
                                          }}
                                          className={`min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-100 ${athleteFocusStyle}`}
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    </div>
                                  )}

                                  <div className="flex flex-wrap gap-2">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      startEdit(meal)
                                    }}
                                    className={`min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-100 ${athleteFocusStyle}`}
                                  >
                                    ✏️ Edit Original
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      saveMealAsTemplate(meal)
                                    }}
                                    disabled={savingTemplate === meal.id || savedTemplate === meal.id}
                                    aria-label={savedTemplate === meal.id ? 'Meal template saved' : 'Save meal as template'}
                                    aria-live="polite"
                                    className={`min-h-11 rounded-xl border px-4 py-3 text-sm font-bold transition-colors disabled:opacity-60 ${
                                      savedTemplate === meal.id
                                        ? 'border-green-200 bg-green-50 text-green-800'
                                        : 'border-slate-300 bg-white text-slate-800 hover:border-purple-600 hover:text-purple-600'
                                    } ${athleteFocusStyle}`}
                                  >
                                    {savedTemplate === meal.id ? '✓ Saved' : savingTemplate === meal.id ? 'Saving...' : '⚡ Save Template'}
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      startRelogEdit(meal)
                                    }}
                                    disabled={loggingAgain === meal.id || loggedSuccess === meal.id}
                                    aria-live="polite"
                                    className={`min-h-11 flex-1 basis-44 rounded-xl px-4 py-3 text-sm font-bold transition-colors disabled:opacity-60 ${
                                      loggedSuccess === meal.id
                                        ? 'border border-green-200 bg-green-50 text-green-800'
                                        : loggingAgain === meal.id
                                        ? 'border border-slate-200 bg-slate-100 text-slate-700 cursor-wait'
                                        : 'border border-[#AAFF00] bg-[#AAFF00] text-slate-950 hover:bg-[#9aeb00]'
                                    } ${athleteFocusStyle}`}
                                  >
                                    {loggedSuccess === meal.id
                                      ? '✅ Logged!'
                                      : loggingAgain === meal.id
                                      ? '⏳ Logging...'
                                      : '🔄 Customize & Log'}
                                  </button>
                                  {confirmDelete === meal.id ? (
                                    <div className="flex flex-wrap gap-2">
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          deleteMeal(meal.id)
                                        }}
                                        disabled={deleting === meal.id}
                                        className={`min-h-11 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-800 transition-colors hover:bg-red-100 ${athleteFocusStyle}`}
                                      >
                                        {deleting === meal.id ? '...' : 'Yes, Delete'}
                                      </button>
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          setConfirmDelete(null)
                                        }}
                                        className={`min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-100 ${athleteFocusStyle}`}
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        setConfirmDelete(meal.id)
                                      }}
                                      aria-label={`Delete ${meal.meal_title}`}
                                      className={`min-h-11 min-w-11 rounded-xl border border-red-200 bg-red-50 px-3 py-3 text-sm font-bold text-red-800 transition-colors hover:bg-red-100 ${athleteFocusStyle}`}
                                    >
                                      🗑️
                                    </button>
                                  )}
                                  </div>
                                </div>
                                </>
                                )}
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
        {hasMore && (
          <div className="mt-6 text-center">
            <Button onClick={loadMore} disabled={loadingMore || searchPending} variant="secondary">
              {loadingMore ? 'Loading older meals...' : 'Load older meals'}
            </Button>
          </div>
        )}
      </div>
    </main>
  )
}
