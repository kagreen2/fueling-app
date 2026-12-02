'use client'

import { useCallback, useDeferredValue, useEffect, useState, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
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
    <main className="min-h-screen bg-slate-900 text-white pb-20">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-slate-900/95 backdrop-blur border-b border-slate-800">
        <div className="max-w-lg mx-auto px-4 py-4 flex items-center gap-4">
          <button
            onClick={() => router.push('/athlete/dashboard')}
            className="text-slate-400 hover:text-white transition-colors text-xl"
          >
            ←
          </button>
          <div className="flex-1">
            <h1 className="text-2xl font-bold">Meal History</h1>
            <p className="text-xs text-slate-400">
              {totalMealsCount} meal{totalMealsCount !== 1 ? 's' : ''} across {totalDays} day{totalDays !== 1 ? 's' : ''}
              {hasMore ? ' loaded' : ''}
            </p>
          </div>
          <button
            onClick={() => router.push('/athlete/meals')}
            className="bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            + Log Meal
          </button>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-6">
        {/* Search */}
        <div className="mb-6">
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">🔍</span>
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label="Search all meal history"
              placeholder="Search meals..."
              className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl pl-10 pr-4 py-3 placeholder-slate-500 focus:outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-600/20 transition-all"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                ✕
              </button>
            )}
          </div>
          {searchPending && <p role="status" className="text-xs text-slate-400 mt-2">Searching all history...</p>}
          {hasMore && !searchPending && <p className="text-xs text-slate-500 mt-2">Showing recent results. Load older meals below to see more.</p>}
        </div>

        {loadError && (
          <div role="alert" className="mb-4 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-200">
            <p>{loadError}</p>
            <button onClick={() => setReloadKey(value => value + 1)} className="mt-2 underline">Retry history</button>
          </div>
        )}

        {loading && (
          <div role="status" className="text-center py-12 text-slate-400">Loading meal history...</div>
        )}

        {/* Empty State */}
        {dayGroups.length === 0 && !loading && !searchPending && !loadError && (
          <div className="text-center py-16">
            <div className="text-6xl mb-4">🍽️</div>
            {search ? (
              <>
                <h3 className="text-xl font-bold text-white mb-2">No meals found</h3>
                <p className="text-slate-400 mb-6">Try a different search term</p>
                <Button onClick={() => setSearch('')} variant="secondary">
                  Clear Search
                </Button>
              </>
            ) : (
              <>
                <h3 className="text-xl font-bold text-white mb-2">No meals logged yet</h3>
                <p className="text-slate-400 mb-6">Start tracking your nutrition to see your history here</p>
                <Button
                  onClick={() => router.push('/athlete/meals')}
                  className="bg-purple-600 hover:bg-purple-700"
                >
                  Log Your First Meal
                </Button>
              </>
            )}
          </div>
        )}

        {/* Day Groups */}
        <div className="space-y-4">
          {dayGroups.map(group => {
            const isExpanded = expandedDays.has(group.date)

            return (
              <div key={group.date}>
                {/* Day Header */}
                <button
                  onClick={() => toggleDay(group.date)}
                  className="w-full bg-slate-800/80 border border-slate-700 rounded-xl p-4 flex items-center justify-between hover:border-purple-600/40 transition-all"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-lg">{isExpanded ? '▾' : '▸'}</span>
                    <div className="text-left">
                      <h3 className="font-bold text-white">{formatHistoryDate(group.date, today)}</h3>
                      <p className="text-xs text-slate-400">
                        {group.meals.length} meal{group.meals.length !== 1 ? 's' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold text-purple-400">
                      {Math.round(group.totals.calories)} kcal
                    </p>
                    <div className="flex gap-3 text-xs text-slate-400">
                      <span>{Math.round(group.totals.protein)}g P</span>
                      <span>{Math.round(group.totals.carbs)}g C</span>
                      <span>{Math.round(group.totals.fat)}g F</span>
                    </div>
                  </div>
                </button>

                {/* Meals for this day */}
                {isExpanded && (
                  <div className="mt-2 space-y-3 pl-2">
                    {group.meals.map(meal => {
                      const isMealExpanded = expandedMeals.has(meal.id)
                      const totalMacros = (meal.protein || 0) + (meal.carbs || 0) + (meal.fat || 0)
                      const proteinPct = totalMacros > 0 ? ((meal.protein || 0) / totalMacros) * 100 : 0
                      const carbsPct = totalMacros > 0 ? ((meal.carbs || 0) / totalMacros) * 100 : 0
                      const fatPct = totalMacros > 0 ? ((meal.fat || 0) / totalMacros) * 100 : 0

                      return (
                        <Card key={meal.id} className="border-slate-700/50">
                          <CardContent>
                            {/* Meal Summary Row */}
                            <button
                              onClick={() => toggleMeal(meal.id)}
                              className="w-full text-left"
                            >
                              <div className="flex items-center justify-between">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <h4 className="font-semibold text-white truncate">
                                      {meal.meal_title}
                                    </h4>
                                    {meal.meal_type && (
                                      <span className="text-xs px-1.5 py-0.5 rounded flex-shrink-0 bg-slate-700 text-slate-300 capitalize">
                                        {meal.meal_type === 'breakfast' ? '🌅' : meal.meal_type === 'lunch' ? '☀️' : meal.meal_type === 'dinner' ? '🌙' : '🍎'} {meal.meal_type}
                                      </span>
                                    )}
                                    {meal.confidence && (
                                      <span className={`text-xs px-1.5 py-0.5 rounded flex-shrink-0 ${
                                        meal.confidence === 'high' ? 'bg-green-500/20 text-green-400' :
                                        meal.confidence === 'medium' ? 'bg-yellow-500/20 text-yellow-400' :
                                        'bg-purple-500/20 text-purple-400'
                                      }`}>
                                        {meal.confidence === 'high' ? '✓' : meal.confidence === 'medium' ? '~' : '?'}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-slate-500 mt-0.5">
                                    {formatTime(meal.logged_at || meal.created_at)}
                                  </p>
                                </div>
                                <div className="text-right flex-shrink-0 ml-3">
                                  <p className="text-lg font-bold text-purple-400">{meal.calories || 0}</p>
                                  <p className="text-xs text-slate-500">kcal</p>
                                </div>
                              </div>

                              {/* Quick Macro Bar */}
                              <div className="flex h-1.5 rounded-full overflow-hidden bg-slate-700 mt-3">
                                <div className="bg-blue-500" style={{ width: `${proteinPct}%` }} />
                                <div className="bg-purple-500" style={{ width: `${carbsPct}%` }} />
                                <div className="bg-yellow-500" style={{ width: `${fatPct}%` }} />
                              </div>
                              <div className="flex justify-between text-xs text-slate-500 mt-1">
                                <span>P: {meal.protein || 0}g</span>
                                <span>C: {meal.carbs || 0}g</span>
                                <span>F: {meal.fat || 0}g</span>
                              </div>
                            </button>

                            {/* Expanded Details */}
                            {isMealExpanded && (
                              <div className="mt-4 pt-4 border-t border-slate-700/50 space-y-3">

                                {/* Edit Mode */}
                                {editingMeal === meal.id ? (
                                  <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
                                    {/* Meal Title */}
                                    <div>
                                      <label className="text-xs text-slate-400 font-medium mb-1 block">Meal Name</label>
                                      <input
                                        type="text"
                                        value={editForm.meal_title}
                                        onChange={(e) => setEditForm(prev => ({ ...prev, meal_title: e.target.value }))}
                                        className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                                      />
                                    </div>

                                    {/* Meal Type */}
                                    <div>
                                      <label className="text-xs text-slate-400 font-medium mb-1 block">Category</label>
                                      <div className="grid grid-cols-4 gap-1.5">
                                        {(['breakfast', 'lunch', 'dinner', 'snack'] as const).map(type => (
                                          <button
                                            key={type}
                                            type="button"
                                            onClick={() => setEditForm(prev => ({ ...prev, meal_type: type }))}
                                            className={`py-2 px-1 rounded-md text-xs font-medium capitalize transition-all ${
                                              editForm.meal_type === type
                                                ? 'bg-purple-600 text-white'
                                                : 'bg-slate-700 text-slate-400 hover:bg-slate-600'
                                            }`}
                                          >
                                            {type}
                                          </button>
                                        ))}
                                      </div>
                                    </div>

                                    {/* Macros */}
                                    <div>
                                      <label className="text-xs text-slate-400 font-medium mb-1 block">Macros</label>
                                      <div className="grid grid-cols-2 gap-2">
                                        <div>
                                          <label className="text-[10px] text-slate-500 uppercase">Calories</label>
                                          <input
                                            type="number"
                                            value={editForm.calories}
                                            onChange={(e) => setEditForm(prev => ({ ...prev, calories: e.target.value }))}
                                            className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                                          />
                                        </div>
                                        <div>
                                          <label className="text-[10px] text-slate-500 uppercase">Protein (g)</label>
                                          <input
                                            type="number"
                                            value={editForm.protein}
                                            onChange={(e) => setEditForm(prev => ({ ...prev, protein: e.target.value }))}
                                            className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                                          />
                                        </div>
                                        <div>
                                          <label className="text-[10px] text-slate-500 uppercase">Carbs (g)</label>
                                          <input
                                            type="number"
                                            value={editForm.carbs}
                                            onChange={(e) => setEditForm(prev => ({ ...prev, carbs: e.target.value }))}
                                            className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                                          />
                                        </div>
                                        <div>
                                          <label className="text-[10px] text-slate-500 uppercase">Fat (g)</label>
                                          <input
                                            type="number"
                                            value={editForm.fat}
                                            onChange={(e) => setEditForm(prev => ({ ...prev, fat: e.target.value }))}
                                            className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                                          />
                                        </div>
                                      </div>
                                    </div>

                                    {/* Description */}
                                    <div>
                                      <label className="text-xs text-slate-400 font-medium mb-1 block">Description</label>
                                      <textarea
                                        value={editForm.description}
                                        onChange={(e) => setEditForm(prev => ({ ...prev, description: e.target.value }))}
                                        rows={2}
                                        className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500 resize-none"
                                        placeholder="What did you eat?"
                                      />
                                    </div>

                                    {/* Save / Cancel */}
                                    <div className="flex gap-2">
                                      <button
                                        onClick={() => saveEdit(meal.id)}
                                        disabled={saving || !editForm.meal_title.trim()}
                                        className="flex-1 py-2.5 rounded-lg font-semibold text-sm bg-purple-600 hover:bg-purple-700 text-white transition-colors disabled:opacity-50"
                                      >
                                        {saving ? '⏳ Saving...' : '✓ Save Changes'}
                                      </button>
                                      <button
                                        onClick={() => setEditingMeal(null)}
                                        className="px-4 py-2.5 rounded-lg text-sm bg-slate-700 hover:bg-slate-600 text-slate-300 transition-colors"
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
                                    className="w-full h-48 object-cover rounded-lg"
                                  />
                                )}

                                {/* Description */}
                                {meal.description && (
                                  <div>
                                    <p className="text-xs text-slate-400 font-medium mb-1">Description</p>
                                    <p className="text-sm text-slate-300">{meal.description}</p>
                                  </div>
                                )}

                                {/* Detailed Macros */}
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                  <div className="bg-slate-700/50 rounded-lg p-2 text-center">
                                    <p className="text-xs text-slate-400">Calories</p>
                                    <p className="font-bold text-white">{meal.calories || 0}</p>
                                    <p className="text-xs text-slate-500">kcal</p>
                                  </div>
                                  <div className="bg-slate-700/50 rounded-lg p-2 text-center">
                                    <p className="text-xs text-blue-400">Protein</p>
                                    <p className="font-bold text-white">{meal.protein || 0}g</p>
                                    <p className="text-xs text-slate-500">{Math.round(proteinPct)}%</p>
                                  </div>
                                  <div className="bg-slate-700/50 rounded-lg p-2 text-center">
                                    <p className="text-xs text-purple-400">Carbs</p>
                                    <p className="font-bold text-white">{meal.carbs || 0}g</p>
                                    <p className="text-xs text-slate-500">{Math.round(carbsPct)}%</p>
                                  </div>
                                  <div className="bg-slate-700/50 rounded-lg p-2 text-center">
                                    <p className="text-xs text-yellow-400">Fat</p>
                                    <p className="font-bold text-white">{meal.fat || 0}g</p>
                                    <p className="text-xs text-slate-500">{Math.round(fatPct)}%</p>
                                  </div>
                                </div>

                                {/* AI Feedback */}
                                {meal.ai_feedback && (
                                  <div className="bg-purple-500/10 border border-purple-500/20 rounded-lg p-3">
                                    <p className="text-xs text-purple-300 font-medium mb-1">💡 Coach&apos;s Feedback</p>
                                    <p className="text-sm text-slate-300">{meal.ai_feedback}</p>
                                  </div>
                                )}

                                {/* Next Step */}
                                {meal.ai_next_step && (
                                  <div className="bg-slate-700/50 rounded-lg p-3">
                                    <p className="text-xs text-slate-400 font-medium mb-1">Next Step</p>
                                    <p className="text-sm text-slate-200">{meal.ai_next_step}</p>
                                  </div>
                                )}

                                {/* Confidence */}
                                {meal.confidence && (
                                  <div className="flex items-center justify-between text-sm">
                                    <span className="text-slate-400">AI Confidence</span>
                                    <span className={`text-xs font-bold uppercase px-3 py-1 rounded-full ${
                                      meal.confidence === 'high' ? 'bg-green-500/20 text-green-400' :
                                      meal.confidence === 'medium' ? 'bg-yellow-500/20 text-yellow-400' :
                                      'bg-red-500/20 text-red-400'
                                    }`}>
                                      {meal.confidence}
                                    </span>
                                  </div>
                                )}

                                {/* Action Buttons */}
                                <div className="flex flex-col gap-2 mt-2">
                                  {/* Meal type picker (shown when re-logging) */}
                                  {relogPicker === meal.id && (
                                    <div className="bg-slate-800 border border-slate-600 rounded-lg p-3 space-y-3" onClick={(e) => e.stopPropagation()}>
                                      <div>
                                        <p className="text-slate-200 text-sm font-semibold">Customize before logging</p>
                                        <p className="text-slate-500 text-xs mt-1">Change the portion details and macro totals for this copy. The original history entry will stay unchanged.</p>
                                      </div>
                                      <div>
                                        <label className="text-[10px] text-slate-500 uppercase">Meal name</label>
                                        <input
                                          type="text"
                                          value={relogForm.meal_title}
                                          onChange={(e) => setRelogForm(prev => ({ ...prev, meal_title: e.target.value }))}
                                          className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                                        />
                                      </div>
                                      <div className="grid grid-cols-2 gap-2">
                                        <div>
                                          <label className="text-[10px] text-slate-500 uppercase">Log date</label>
                                          <input
                                            type="date"
                                            value={relogForm.date}
                                            onChange={(e) => setRelogForm(prev => ({ ...prev, date: e.target.value }))}
                                            className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                                          />
                                        </div>
                                        <div>
                                          <label className="text-[10px] text-slate-500 uppercase">Meal type</label>
                                          <select
                                            value={relogForm.meal_type}
                                            onChange={(e) => setRelogForm(prev => ({ ...prev, meal_type: e.target.value as typeof prev.meal_type }))}
                                            className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                                          >
                                            {(['breakfast', 'lunch', 'dinner', 'snack'] as const).map(type => <option key={type} value={type}>{type}</option>)}
                                          </select>
                                        </div>
                                      </div>
                                      <div>
                                        <label className="text-[10px] text-slate-500 uppercase">What changed?</label>
                                        <textarea
                                          value={relogForm.description}
                                          onChange={(e) => setRelogForm(prev => ({ ...prev, description: e.target.value }))}
                                          rows={2}
                                          placeholder="Example: 2 cups rice instead of 1 cup; added avocado"
                                          className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 resize-none"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-[10px] text-slate-500 uppercase">Updated totals</label>
                                        <div className="grid grid-cols-2 gap-2 mt-1">
                                          {([['calories', 'Calories'], ['protein', 'Protein (g)'], ['carbs', 'Carbs (g)'], ['fat', 'Fat (g)']] as const).map(([field, label]) => (
                                            <div key={field}>
                                              <label className="text-[10px] text-slate-500">{label}</label>
                                              <input
                                                type="number"
                                                min="0"
                                                step="any"
                                                value={relogForm[field]}
                                                onChange={(e) => setRelogForm(prev => ({ ...prev, [field]: e.target.value }))}
                                                className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                                              />
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                      <div className="flex gap-2">
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            saveRelog(meal)
                                          }}
                                          disabled={loggingAgain === meal.id || !relogForm.meal_title.trim() || !relogForm.date}
                                          className="flex-1 py-2 rounded-lg font-semibold text-sm bg-purple-600 hover:bg-purple-700 text-white transition-colors disabled:opacity-50"
                                        >
                                          {loggingAgain === meal.id ? '⏳ Saving...' : '✓ Save Copy'}
                                        </button>
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            setRelogPicker(null)
                                          }}
                                          className="px-4 py-2 rounded-lg text-sm bg-slate-700 hover:bg-slate-600 text-slate-300 transition-colors"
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
                                    className="py-2.5 px-4 rounded-lg font-semibold text-sm bg-slate-600/50 text-slate-200 border border-slate-500/30 hover:bg-slate-600 hover:border-slate-500/50 transition-all active:scale-[0.97]"
                                  >
                                    ✏️ Edit Original
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      saveMealAsTemplate(meal)
                                    }}
                                    disabled={savingTemplate === meal.id || savedTemplate === meal.id}
                                    className={`py-2.5 px-3 rounded-lg font-semibold text-sm border transition-all active:scale-[0.97] ${
                                      savedTemplate === meal.id
                                        ? 'bg-green-500/15 border-green-500/30 text-green-300'
                                        : 'bg-slate-700/60 border-slate-600 text-slate-200 hover:border-purple-500/45 hover:text-white'
                                    }`}
                                  >
                                    {savedTemplate === meal.id ? '✓ Saved' : savingTemplate === meal.id ? 'Saving...' : '⚡ Save'}
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      startRelogEdit(meal)
                                    }}
                                    disabled={loggingAgain === meal.id || loggedSuccess === meal.id}
                                    className={`flex-1 py-2.5 rounded-lg font-semibold text-sm transition-all active:scale-[0.97] ${
                                      loggedSuccess === meal.id
                                        ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                                        : loggingAgain === meal.id
                                        ? 'bg-slate-700 text-slate-400 cursor-wait'
                                        : 'bg-purple-600/20 text-purple-300 border border-purple-500/30 hover:bg-purple-600/30 hover:border-purple-500/50'
                                    }`}
                                  >
                                    {loggedSuccess === meal.id
                                      ? '✅ Logged!'
                                      : loggingAgain === meal.id
                                      ? '⏳ Logging...'
                                      : '🔄 Customize & Log'}
                                  </button>
                                  {confirmDelete === meal.id ? (
                                    <div className="flex gap-1.5">
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          deleteMeal(meal.id)
                                        }}
                                        disabled={deleting === meal.id}
                                        className="px-4 py-2.5 rounded-lg font-semibold text-sm bg-red-600 hover:bg-red-700 text-white transition-colors"
                                      >
                                        {deleting === meal.id ? '...' : 'Yes, Delete'}
                                      </button>
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          setConfirmDelete(null)
                                        }}
                                        className="px-4 py-2.5 rounded-lg font-semibold text-sm bg-slate-700 hover:bg-slate-600 text-slate-300 transition-colors"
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
                                      className="px-4 py-2.5 rounded-lg text-sm text-red-400 bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 hover:border-red-500/30 transition-all"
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
