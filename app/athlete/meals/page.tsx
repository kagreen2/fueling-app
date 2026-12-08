'use client'

import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button, Card, CardHeader, CardContent, Input, StatCard, athletePageStyle, athleteFocusStyle } from '@/components/athlete-ui'
import { validateMacroDraft } from '@/lib/meals/analysis.mjs'
import type { MacroDraft, MealAnalysisResult } from '@/lib/meals/analysis.mjs'

type MealAnalysis = MealAnalysisResult

interface PastMeal {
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
  count: number
  last_logged: string
}

interface SavedMeal {
  id: string
  title: string
  description: string | null
  calories: number
  protein: number
  carbs: number
  fat: number
  meal_type: 'breakfast' | 'lunch' | 'dinner' | 'snack' | null
}

export default function MealsPage() {
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [saved, setSaved] = useState(false)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [pastMeals, setPastMeals] = useState<PastMeal[]>([])
  const [savedMeals, setSavedMeals] = useState<SavedMeal[]>([])
  const [savedMealsAvailable, setSavedMealsAvailable] = useState(false)
  const [quickLogging, setQuickLogging] = useState<string | null>(null)
  const [quickLogSuccess, setQuickLogSuccess] = useState<string | null>(null)
  const [athleteId, setAthleteId] = useState<string | null>(null)
  const [showQuickAdd, setShowQuickAdd] = useState(false)
  const [clarificationAnswer, setClarificationAnswer] = useState('')
  const [clarificationContext, setClarificationContext] = useState('')
  const [macroSource, setMacroSource] = useState<'ai' | 'label'>('ai')
  const [macroDraft, setMacroDraft] = useState<MacroDraft>({
    calories: '',
    protein: '',
    carbs: '',
    fat: '',
  })
  const [macroDraftError, setMacroDraftError] = useState('')
  const [saveAsTemplate, setSaveAsTemplate] = useState(false)

  // Backdate support: allow logging meals for today, yesterday, or 2 days ago
  const [selectedDate, setSelectedDate] = useState<string>('')

  // Generate the date options (today, yesterday, 2 days ago)
  const dateOptions = useMemo(() => {
    const options: { label: string; value: string; dayLabel: string }[] = []
    for (let i = 0; i < 3; i++) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const dayLabel = i === 0 ? 'Today' : i === 1 ? 'Yesterday' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
      options.push({ label: dayLabel, value: dateStr, dayLabel })
    }
    return options
  }, [])

  // Initialize selectedDate to today on mount
  useEffect(() => {
    if (!selectedDate && dateOptions.length > 0) {
      setSelectedDate(dateOptions[0].value)
    }
  }, [dateOptions, selectedDate])

  const [form, setForm] = useState({
    mealTitle: '',
    description: '',
    photo: null as File | null,
    mealType: '' as '' | 'breakfast' | 'lunch' | 'dinner' | 'snack',
  })

  const [analysis, setAnalysis] = useState<MealAnalysis | null>(null)
  const [error, setError] = useState('')

  async function loadPastMeals() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data: athlete } = await supabase
      .from('athletes')
      .select('id')
      .eq('profile_id', user.id)
      .single()

    if (!athlete) return
    setAthleteId(athlete.id)

    const { data: templates, error: templatesError } = await supabase
      .from('meal_templates')
      .select('id, title, description, calories, protein, carbs, fat, meal_type')
      .eq('athlete_id', athlete.id)
      .order('updated_at', { ascending: false })
      .limit(6)
    setSavedMealsAvailable(!templatesError)
    setSavedMeals((templates || []) as SavedMeal[])

    // Get last 30 days of meals
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

    const { data: meals } = await supabase
      .from('meal_logs')
      .select('meal_title, description, photo_url, calories, protein, carbs, fat, confidence, ai_feedback, ai_next_step, meal_type, date, logged_at')
      .eq('athlete_id', athlete.id)
      .gte('date', thirtyDaysAgo.toISOString().split('T')[0])
      .order('logged_at', { ascending: false })

    if (meals) {
      // Deduplicate by meal_title and count frequency
      const mealMap = new Map<string, PastMeal>()
      for (const m of meals) {
        const key = m.meal_title.toLowerCase().trim()
        if (mealMap.has(key)) {
          const existing = mealMap.get(key)!
          existing.count++
        } else {
          mealMap.set(key, {
            meal_title: m.meal_title,
            description: m.description,
            photo_url: m.photo_url,
            calories: m.calories,
            protein: m.protein,
            carbs: m.carbs,
            fat: m.fat,
            confidence: m.confidence,
            ai_feedback: m.ai_feedback,
            ai_next_step: m.ai_next_step,
            meal_type: m.meal_type,
            count: 1,
            last_logged: m.logged_at || m.date,
          })
        }
      }
      setPastMeals(Array.from(mealMap.values()))
    }
  }

  // Load past meals for Recent & Frequent sections
  useEffect(() => {
    loadPastMeals()
    // Supabase's browser client is stable for the lifetime of this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Recent = last 5 unique meals by date
  const recentMeals = useMemo(() => pastMeals.slice(0, 5), [pastMeals])

  // Frequent = top 5 most logged meals (at least 2 times)
  const frequentMeals = useMemo(() =>
    [...pastMeals]
      .filter(m => m.count >= 2)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
    [pastMeals]
  )

  async function quickLog(meal: PastMeal) {
    if (!athleteId) return
    setQuickLogging(meal.meal_title)

    try {
      // Use selectedDate for backdating support
      const logDate = selectedDate || new Date().toISOString().split('T')[0]

      const { error } = await supabase.from('meal_logs').insert({
        athlete_id: athleteId,
        meal_title: meal.meal_title,
        description: meal.description,
        photo_url: meal.photo_url,
        calories: meal.calories,
        protein: meal.protein,
        carbs: meal.carbs,
        fat: meal.fat,
        confidence: meal.confidence,
        ai_feedback: meal.ai_feedback,
        ai_next_step: meal.ai_next_step,
        meal_type: meal.meal_type,
        date: logDate,
        logged_at: new Date().toISOString(),
      })

      if (!error) {
        setQuickLogSuccess(meal.meal_title)
        setTimeout(() => {
          setQuickLogSuccess(null)
          setSaved(true)
          setTimeout(() => router.push('/athlete/meals'), 1500)
        }, 1000)
      }
    } catch (err) {
      console.error('Quick log error:', err)
    }
    setQuickLogging(null)
  }

  async function quickLogSavedMeal(meal: SavedMeal) {
    if (!athleteId) return
    const loggingKey = `saved-${meal.id}`
    setQuickLogging(loggingKey)
    try {
      const logDate = selectedDate || new Date().toISOString().split('T')[0]
      const { error } = await supabase.from('meal_logs').insert({
        athlete_id: athleteId,
        meal_title: meal.title,
        description: meal.description,
        calories: meal.calories,
        protein: meal.protein,
        carbs: meal.carbs,
        fat: meal.fat,
        confidence: null,
        ai_feedback: null,
        ai_next_step: null,
        meal_type: meal.meal_type,
        date: logDate,
        logged_at: new Date().toISOString(),
      })
      if (!error) {
        setQuickLogSuccess(loggingKey)
        setTimeout(() => {
          setQuickLogSuccess(null)
          setSaved(true)
        }, 700)
      }
    } catch (err) {
      console.error('Saved meal logging error:', err)
    }
    setQuickLogging(null)
  }

  function update<K extends keyof typeof form>(field: K, value: (typeof form)[K]) {
    setForm(prev => ({ ...prev, [field]: value }))
    setAnalysis(null)
    setClarificationAnswer('')
    setClarificationContext('')
    setMacroSource('ai')
    setMacroDraft({ calories: '', protein: '', carbs: '', fat: '' })
    setMacroDraftError('')
    setSaveAsTemplate(false)
    setError('')
  }

  function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) {
      update('photo', file)
      const reader = new FileReader()
      reader.onload = e => setPhotoPreview(e.target?.result as string)
      reader.readAsDataURL(file)
    }
  }

  async function analyzeMeal(newClarification = '') {
    if (!form.mealTitle && !form.description && !form.photo) {
      setError('Please add a meal title, description, or photo')
      return
    }

    const clarification = [clarificationContext, newClarification.trim()]
      .filter(Boolean)
      .join('\n')

    setAnalyzing(true)
    setError('')
    setMacroDraftError('')

    try {
      const formData = new FormData()
      if (form.photo) formData.append('photo', form.photo)
      if (form.description) formData.append('description', form.description)
      if (form.mealTitle) formData.append('mealTitle', form.mealTitle)
      if (clarification) formData.append('clarification', clarification)

      const res = await fetch('/api/meals/analyze', {
        method: 'POST',
        body: formData,
      })

      const data = await res.json()
      if (data.error) {
        setError(data.error)
        setAnalyzing(false)
        return
      }

      const nextAnalysis = data as MealAnalysis
      setAnalysis(nextAnalysis)
      setMacroSource('ai')
      setMacroDraft({
        calories: String(nextAnalysis.calories),
        protein: String(nextAnalysis.protein),
        carbs: String(nextAnalysis.carbs),
        fat: String(nextAnalysis.fat),
      })
      if (!form.mealTitle.trim() && nextAnalysis.mealTitle) {
        setForm(prev => ({ ...prev, mealTitle: nextAnalysis.mealTitle }))
      }
      if (newClarification.trim()) {
        setClarificationContext(clarification)
        setClarificationAnswer('')
      }
    } catch {
      setError('Analysis failed. Please try again.')
    }

    setAnalyzing(false)
  }

  function startNutritionLabelEntry() {
    if (!form.mealTitle.trim()) {
      setError('Add a meal name before entering nutrition-label values.')
      return
    }
    setAnalysis({
      mealTitle: form.mealTitle.trim(),
      calories: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
      confidence: 'high',
      feedback: '',
      nextStep: '',
      needsClarification: false,
      clarifyingQuestion: null,
      missingDetails: [],
    })
    setMacroDraft({ calories: '', protein: '', carbs: '', fat: '' })
    setMacroSource('label')
    setClarificationAnswer('')
    setClarificationContext('')
    setMacroDraftError('')
    setError('')
  }

  async function handleSubmit() {
    if (!form.mealTitle || !analysis) {
      setError('Please analyze the meal first')
      return
    }
    if (analysis.needsClarification) {
      setError('Please answer the portion question before saving this meal.')
      return
    }

    const macroValidation = validateMacroDraft(macroDraft)
    if (!macroValidation.valid) {
      setMacroDraftError(macroValidation.error)
      return
    }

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

    let photoUrl = null
    if (form.photo) {
      const fileName = `${athlete.id}/${crypto.randomUUID()}-${form.photo.name}`
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('meal-photos')
        .upload(fileName, form.photo)

      if (!uploadError && uploadData) {
        const { data: urlData } = supabase.storage
          .from('meal-photos')
          .getPublicUrl(fileName)
        photoUrl = urlData.publicUrl
      }
    }

    // Use selectedDate for backdating support
    const logDate = selectedDate || new Date().toISOString().split('T')[0]
    
    const { error: insertError } = await supabase.from('meal_logs').insert({
      athlete_id: athlete.id,
      meal_title: form.mealTitle,
      description: [
        form.description.trim(),
        clarificationContext ? `Clarification: ${clarificationContext}` : '',
      ].filter(Boolean).join('\n') || null,
      photo_url: photoUrl,
      calories: macroValidation.values.calories,
      protein: macroValidation.values.protein,
      carbs: macroValidation.values.carbs,
      fat: macroValidation.values.fat,
      confidence: macroSource === 'label' ? null : analysis.confidence,
      ai_feedback: macroSource === 'label' ? null : analysis.feedback,
      ai_next_step: macroSource === 'label' ? null : analysis.nextStep,
      clarifying_question: analysis.clarifyingQuestion || null,
      meal_type: form.mealType || null,
      date: logDate,
      logged_at: new Date().toISOString(),
    })

    if (insertError) {
      console.error('Error saving meal:', insertError)
      setError('Failed to save meal. Please try again.')
      setLoading(false)
      return
    }

    if (saveAsTemplate && savedMealsAvailable) {
      const { error: templateError } = await supabase.from('meal_templates').insert({
        athlete_id: athlete.id,
        title: form.mealTitle.trim(),
        description: form.description.trim() || null,
        calories: macroValidation.values.calories,
        protein: macroValidation.values.protein,
        carbs: macroValidation.values.carbs,
        fat: macroValidation.values.fat,
        meal_type: form.mealType || null,
        source: macroSource === 'label' ? 'manual' : 'corrected_ai',
      })
      if (templateError) {
        console.error('Meal logged but saved meal creation failed:', templateError)
      }
    }

    setSaved(true)
    setLoading(false)
  }

  if (saved) {
    const isBackdated = selectedDate && dateOptions.length > 0 && selectedDate !== dateOptions[0].value
    const backdateLabel = dateOptions.find(d => d.value === selectedDate)?.label
    return (
      <main style={athletePageStyle} className="flex min-h-screen items-center justify-center bg-[#f6f7fa] px-4 py-10 text-slate-950">
        <Card className="w-full max-w-lg text-center shadow-sm">
          <div aria-hidden="true" className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-2xl bg-green-50 text-5xl">🍽️</div>
          <div role="status">
            <p className="mb-2 text-sm font-bold uppercase tracking-wider text-green-800">Saved successfully</p>
            <h1 className="text-[32px] font-black leading-tight tracking-tight sm:text-5xl">Meal logged!</h1>
            <p className="mt-3 text-base text-slate-700">
              {isBackdated ? `Logged for ${backdateLabel}` : 'Great nutrition choice!'}
            </p>
          </div>
          <button
            onClick={() => window.location.href = '/athlete/meals'}
            className={`mt-7 min-h-11 w-full rounded-xl bg-[#AAFF00] px-6 py-4 text-base font-bold text-slate-950 transition-colors hover:bg-[#9aeb00] ${athleteFocusStyle}`}
          >
            Log Another Meal
          </button>
          <button
            onClick={() => router.push('/athlete/dashboard')}
            className={`mt-3 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-6 py-3 text-base font-bold text-slate-900 transition-colors hover:bg-slate-100 ${athleteFocusStyle}`}
          >
            Back to Dashboard
          </button>
        </Card>
      </main>
    )
  }

  return (
    <main style={athletePageStyle} className="min-h-screen bg-[#f6f7fa] text-slate-950">
      <div className="mx-auto w-full max-w-5xl px-4 pb-12 pt-4 sm:px-6 sm:pt-6">
        {/* Compact task header: no additional navigation queries. */}
        <header className="mb-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <button
              onClick={() => router.push('/athlete/dashboard')}
              className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-bold text-purple-600 transition-colors hover:bg-purple-600/10 ${athleteFocusStyle}`}
            >
              <span aria-hidden="true">←</span> Dashboard
            </button>
            <div className="flex flex-wrap items-center gap-2">
              {savedMealsAvailable && <button
                onClick={() => router.push('/athlete/meals/saved')}
                className={`min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-purple-600 transition-colors hover:bg-slate-100 ${athleteFocusStyle}`}
              >
                Saved meals
              </button>}
              <button
                onClick={() => router.push('/athlete/meals/history')}
                className={`min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-900 transition-colors hover:bg-slate-100 ${athleteFocusStyle}`}
              >
                History
              </button>
            </div>
          </div>
          <p className="mb-2 text-sm font-extrabold uppercase tracking-wider text-purple-600">Fuel Different</p>
          <h1 className="text-[32px] font-black leading-[1.08] tracking-tight sm:text-5xl">Log a Meal</h1>
          <p className="mt-3 text-base leading-relaxed text-slate-700">AI-powered nutrition analysis</p>
        </header>

        {/* Date selection remains limited to the original three dates. */}
        <section aria-label="Meal logging date" className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm font-bold text-slate-900">Logging for:</span>
            {dateOptions.map((opt) => (
              <button
                key={opt.value}
                onClick={() => setSelectedDate(opt.value)}
                aria-pressed={selectedDate === opt.value}
                className={`min-h-11 rounded-xl border px-4 py-2 text-sm font-bold transition-colors ${athleteFocusStyle} ${
                  selectedDate === opt.value
                    ? 'border-purple-600 bg-purple-600/10 text-purple-600'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {selectedDate && dateOptions.length > 0 && selectedDate !== dateOptions[0].value && (
            <p role="status" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
              <span aria-hidden="true">⏪</span> Logging meals for a past day
            </p>
          )}
        </section>

        {/* Saved Meals — persistent favorites and recipes */}
        {savedMealsAvailable && <section aria-labelledby="saved-meals-heading" className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 basis-52">
              <h2 id="saved-meals-heading" className="text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl">⚡ Saved Meals &amp; Recipes</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">Log the meals you have already checked—without running a new AI estimate.</p>
            </div>
            <button
              onClick={() => router.push('/athlete/meals/saved')}
              className={`min-h-11 rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-purple-600 hover:bg-purple-600/10 ${athleteFocusStyle}`}
            >
              Manage
            </button>
          </div>
          {savedMeals.length > 0 ? (
            <div className="mt-4 space-y-3">
              {savedMeals.slice(0, 3).map(meal => {
                const loggingKey = `saved-${meal.id}`
                return (
                  <button
                    key={meal.id}
                    onClick={() => quickLogSavedMeal(meal)}
                    disabled={quickLogging === loggingKey || quickLogSuccess === loggingKey}
                    aria-busy={quickLogging === loggingKey}
                    className={`min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-left transition-colors hover:border-purple-600 hover:bg-purple-600/5 disabled:cursor-not-allowed disabled:opacity-60 ${athleteFocusStyle}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 basis-40">
                        <p className="break-words text-base font-bold text-slate-950">{quickLogSuccess === loggingKey ? '✓ ' : ''}{meal.title}</p>
                        <p className="mt-1 text-sm leading-relaxed text-slate-700">{meal.calories} kcal · {meal.protein}g P · {meal.carbs}g C · {meal.fat}g F</p>
                      </div>
                      <span role="status" className={`shrink-0 rounded-lg px-3 py-2 text-sm font-bold ${quickLogSuccess === loggingKey ? 'bg-green-50 text-green-800' : 'bg-white text-purple-600'}`}>
                        {quickLogging === loggingKey ? 'Adding...' : quickLogSuccess === loggingKey ? 'Added' : '+ Log'}
                      </span>
                    </div>
                  </button>
                )
              })}
              <button onClick={() => router.push('/athlete/meals/saved')} className={`min-h-11 w-full rounded-xl px-2 py-3 text-sm font-bold text-purple-600 hover:bg-purple-600/10 ${athleteFocusStyle}`}>View all saved meals →</button>
            </div>
          ) : (
            <button onClick={() => router.push('/athlete/meals/saved')} className={`mt-4 min-h-11 rounded-xl border border-slate-200 px-4 py-3 text-left text-sm font-bold text-purple-600 hover:bg-purple-600/10 ${athleteFocusStyle}`}>Create your first saved meal or recipe →</button>
          )}
        </section>}

        {/* Previously Logged Meals - Collapsible Dropdown */}
        {(recentMeals.length > 0 || frequentMeals.length > 0) && (
          <section className="mb-6">
            <button
              onClick={() => setShowQuickAdd(!showQuickAdd)}
              aria-expanded={showQuickAdd}
              aria-controls="previous-meals"
              className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-purple-600 hover:bg-purple-600/5 ${athleteFocusStyle}`}
            >
              <span className="text-base font-extrabold text-slate-950">📋 Previously Logged Meals</span>
              <span aria-hidden="true" className={`shrink-0 text-purple-600 transition-transform motion-reduce:transition-none ${showQuickAdd ? 'rotate-180' : ''}`}>
                ▼
              </span>
            </button>
            {showQuickAdd && (
              <div id="previous-meals" className="mt-3 space-y-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                {recentMeals.length > 0 && (
                  <div>
                    <h2 className="mb-3 text-sm font-extrabold uppercase tracking-wider text-slate-700">Recent</h2>
                    <div className="space-y-2">
                      {recentMeals.map((meal, i) => (
                        <button
                          key={`recent-${i}`}
                          onClick={() => quickLog(meal)}
                          disabled={quickLogging === meal.meal_title || quickLogSuccess === meal.meal_title}
                          aria-busy={quickLogging === meal.meal_title}
                          className={`flex min-h-11 w-full flex-wrap items-center justify-between gap-3 rounded-xl border p-4 transition-colors disabled:cursor-not-allowed ${athleteFocusStyle} ${
                            quickLogSuccess === meal.meal_title
                              ? 'border-green-200 bg-green-50'
                              : quickLogging === meal.meal_title
                              ? 'border-slate-200 bg-slate-100 opacity-60'
                              : 'border-slate-200 bg-slate-50 hover:border-purple-600 hover:bg-purple-600/5'
                          }`}
                        >
                          <div className="min-w-0 flex-1 basis-40 text-left">
                            <div className="flex items-start gap-2">
                              <span className="break-words text-base font-bold text-slate-950">
                                {quickLogSuccess === meal.meal_title ? '\u2705 ' : ''}{meal.meal_title}
                              </span>
                              {meal.meal_type && (
                                <span className="shrink-0 text-sm text-slate-700" aria-label={meal.meal_type}>
                                  {meal.meal_type === 'breakfast' ? '\ud83c\udf05' : meal.meal_type === 'lunch' ? '\u2600\ufe0f' : meal.meal_type === 'dinner' ? '\ud83c\udf19' : '\ud83c\udf4e'}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-sm leading-relaxed text-slate-700">
                              {meal.calories} kcal · {meal.protein}g P · {meal.carbs}g C · {meal.fat}g F
                            </p>
                          </div>
                          <div role="status" className="shrink-0">
                            {quickLogging === meal.meal_title ? (
                              <span className="text-sm font-semibold text-slate-700">Adding...</span>
                            ) : quickLogSuccess === meal.meal_title ? (
                              <span className="text-sm font-bold text-green-800">Logged!</span>
                            ) : (
                              <span className="rounded-lg bg-white px-3 py-2 text-sm font-bold text-purple-600">+ Log</span>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {frequentMeals.length > 0 && (
                  <div>
                    <h2 className="mb-3 text-sm font-extrabold uppercase tracking-wider text-slate-700">Frequently Logged</h2>
                    <div className="space-y-2">
                      {frequentMeals.map((meal, i) => (
                        <button
                          key={`freq-${i}`}
                          onClick={() => quickLog(meal)}
                          disabled={quickLogging === meal.meal_title || quickLogSuccess === meal.meal_title}
                          aria-busy={quickLogging === meal.meal_title}
                          className={`flex min-h-11 w-full flex-wrap items-center justify-between gap-3 rounded-xl border p-4 transition-colors disabled:cursor-not-allowed ${athleteFocusStyle} ${
                            quickLogSuccess === meal.meal_title
                              ? 'border-green-200 bg-green-50'
                              : quickLogging === meal.meal_title
                              ? 'border-slate-200 bg-slate-100 opacity-60'
                              : 'border-slate-200 bg-slate-50 hover:border-purple-600 hover:bg-purple-600/5'
                          }`}
                        >
                          <div className="min-w-0 flex-1 basis-40 text-left">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="break-words text-base font-bold text-slate-950">
                                {quickLogSuccess === meal.meal_title ? '\u2705 ' : ''}{meal.meal_title}
                              </span>
                              <span className="rounded-lg bg-slate-200 px-2 py-1 text-xs font-bold text-slate-800">
                                {meal.count}x
                              </span>
                            </div>
                            <p className="mt-1 text-sm leading-relaxed text-slate-700">
                              {meal.calories} kcal · {meal.protein}g P · {meal.carbs}g C · {meal.fat}g F
                            </p>
                          </div>
                          <div role="status" className="shrink-0">
                            {quickLogging === meal.meal_title ? (
                              <span className="text-sm font-semibold text-slate-700">Adding...</span>
                            ) : quickLogSuccess === meal.meal_title ? (
                              <span className="text-sm font-bold text-green-800">Logged!</span>
                            ) : (
                              <span className="rounded-lg bg-white px-3 py-2 text-sm font-bold text-purple-600">+ Log</span>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {(recentMeals.length > 0 || frequentMeals.length > 0) && (
          <div className="mb-6 flex items-center gap-3">
            <div className="flex-1 border-t border-slate-300" />
            <span className="text-sm font-bold text-slate-700">or log a new meal</span>
            <div className="flex-1 border-t border-slate-300" />
          </div>
        )}

        <div className="mb-6 grid min-w-0 gap-6 md:grid-cols-2">
          {/* Photo Upload */}
          <Card>
            <CardHeader title="Meal Photo" />
            <CardContent>
              <div className="relative">
                {photoPreview ? (
                  <div className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element -- local blob/data URL preview */}
                    <img
                      src={photoPreview}
                      alt="Meal preview"
                      className="h-64 w-full rounded-xl object-cover sm:h-80"
                    />
                    <button
                      onClick={() => {
                        setPhotoPreview(null)
                        update('photo', null)
                      }}
                      aria-label="Remove meal photo"
                      className={`absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full bg-red-700 text-white transition-colors hover:bg-red-800 ${athleteFocusStyle}`}
                    >
                      ✕
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* File inputs remain focusable; the full visible labels show keyboard focus. */}
                    <label htmlFor="meal-camera" className="relative flex min-h-44 w-full cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-purple-600/50 bg-purple-600/5 px-4 py-6 text-center transition-colors hover:border-purple-600 hover:bg-purple-600/10 focus-within:ring-2 focus-within:ring-purple-600 focus-within:ring-offset-2 focus-within:ring-offset-white">
                      <span className="flex flex-col items-center">
                        <span aria-hidden="true" className="mb-2 text-4xl">📷</span>
                        <span className="text-base font-extrabold text-purple-600">Take Photo</span>
                        <span className="mt-1 text-sm text-slate-700">Open camera to snap your plate</span>
                      </span>
                      <input
                        id="meal-camera"
                        aria-label="Take a meal photo with your camera"
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handlePhotoChange}
                        className="sr-only"
                      />
                    </label>
                    <label htmlFor="meal-gallery" className="relative flex min-h-28 w-full cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center transition-colors hover:border-slate-500 hover:bg-slate-100 focus-within:ring-2 focus-within:ring-purple-600 focus-within:ring-offset-2 focus-within:ring-offset-white">
                      <span className="flex flex-col items-center">
                        <span aria-hidden="true" className="mb-2 text-2xl">🖼️</span>
                        <span className="text-base font-bold text-slate-800">Upload from Gallery</span>
                      </span>
                      <input
                        id="meal-gallery"
                        aria-label="Upload a meal photo from your gallery"
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoChange}
                        className="sr-only"
                      />
                    </label>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="min-w-0 space-y-6">
            {/* Meal Type */}
            <Card>
              <CardHeader title="Meal Type" />
              <CardContent>
                <div role="group" aria-label="Meal type (optional)" className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4">
                  {([
                    { value: 'breakfast', label: 'Breakfast', icon: '🌅' },
                    { value: 'lunch', label: 'Lunch', icon: '☀️' },
                    { value: 'dinner', label: 'Dinner', icon: '🌙' },
                    { value: 'snack', label: 'Snack', icon: '🍎' },
                  ] as const).map(option => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => update('mealType', form.mealType === option.value ? '' : option.value)}
                      aria-pressed={form.mealType === option.value}
                      className={`flex min-h-11 min-w-0 flex-col items-center gap-1.5 rounded-xl border-2 px-2 py-3 transition-colors ${athleteFocusStyle} ${
                        form.mealType === option.value
                          ? 'border-purple-600 bg-purple-600/10 text-purple-600'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50'
                      }`}
                    >
                      <span aria-hidden="true" className="text-2xl">{option.icon}</span>
                      <span className="text-xs font-bold">{option.label}</span>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Meal Details */}
            <Card>
              <CardHeader title="Meal Details" />
              <CardContent>
                <div className="space-y-4">
                  <Input
                    id="meal-name"
                    label="Meal Name"
                    value={form.mealTitle}
                    onChange={e => update('mealTitle', e.target.value)}
                    placeholder="e.g., Grilled Chicken & Rice"
                  />
                  <div>
                    <label htmlFor="meal-description" className="mb-2 block text-base font-bold text-slate-950">
                      Description (optional)
                    </label>
                    <textarea
                      id="meal-description"
                      value={form.description}
                      onChange={e => update('description', e.target.value)}
                      placeholder="Describe what you ate..."
                      rows={3}
                      className={`min-h-28 w-full min-w-0 resize-y rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-950 placeholder:text-slate-500 ${athleteFocusStyle}`}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <Card className="mb-6 border-red-200 bg-red-50">
            <CardContent>
              <p role="alert" className="text-base font-semibold text-red-800">{error}</p>
            </CardContent>
          </Card>
        )}

        {/* Analysis Results */}
        {analysis && (
          <div className="mb-6 space-y-4">
            <div>
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 basis-52">
                  <h2 className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
                    {analysis.needsClarification ? 'Preliminary Estimate' : macroSource === 'label' ? 'Nutrition-label macros' : 'Review Your Macros'}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">
                    {analysis.needsClarification
                      ? 'Answer the portion question below to improve this estimate.'
                      : macroSource === 'label'
                        ? 'These are your values from the label or a verified source. Review the serving count before saving.'
                        : 'Use a package label or known serving values to make any corrections before saving.'}
                  </p>
                </div>
                {!analysis.needsClarification && (
                  <span className={`rounded-full border px-3 py-2 text-sm font-bold ${macroSource === 'label' ? 'border-blue-200 bg-blue-50 text-blue-800' : 'border-green-200 bg-green-50 text-green-800'}`}>
                    {macroSource === 'label' ? 'Verified entry' : 'Editable'}
                  </span>
                )}
              </div>

              {analysis.needsClarification ? (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <StatCard label="Calories" value={analysis.calories} unit="kcal" icon="🔥" color="red" size="sm" />
                  <StatCard label="Protein" value={analysis.protein} unit="g" icon="💪" color="green" size="sm" />
                  <StatCard label="Carbs" value={analysis.carbs} unit="g" icon="🌾" color="yellow" size="sm" />
                  <StatCard label="Fat" value={analysis.fat} unit="g" icon="🧈" color="yellow" size="sm" />
                </div>
              ) : (
                <Card>
                  <CardContent>
                    <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 lg:grid-cols-4">
                      {([
                        { key: 'calories', label: 'Calories', unit: 'kcal', step: '1' },
                        { key: 'protein', label: 'Protein', unit: 'g', step: '0.1' },
                        { key: 'carbs', label: 'Carbohydrates', unit: 'g', step: '0.1' },
                        { key: 'fat', label: 'Fat', unit: 'g', step: '0.1' },
                      ] as const).map(item => (
                        <label key={item.key} htmlFor={`meal-macro-${item.key}`} className="block min-w-0">
                          <span className="text-sm font-bold text-slate-800">{item.label}</span>
                          <div className="relative mt-2">
                            <input
                              id={`meal-macro-${item.key}`}
                              type="number"
                              inputMode="decimal"
                              min="0"
                              step={item.step}
                              value={macroDraft[item.key]}
                              onChange={event => {
                                setMacroDraft(prev => ({ ...prev, [item.key]: event.target.value }))
                                setMacroDraftError('')
                              }}
                              aria-label={`${item.label} estimate`}
                              aria-invalid={macroDraftError ? true : undefined}
                              aria-describedby={macroDraftError ? 'meal-macro-error' : 'meal-macro-help'}
                              className={`min-h-14 w-full min-w-0 rounded-xl border border-slate-300 bg-white py-3 pl-3 pr-14 text-2xl font-black tracking-tight text-purple-600 ${athleteFocusStyle}`}
                            />
                            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-700">
                              {item.unit}
                            </span>
                          </div>
                        </label>
                      ))}
                    </div>
                    <p id="meal-macro-help" className="mt-4 text-sm leading-relaxed text-slate-700">
                      {macroSource === 'label'
                        ? 'These are your verified values. Any changes you make here become the saved meal values.'
                        : 'The values shown are estimates. Any changes you make here become the saved meal values.'}
                    </p>
                    {macroDraftError && (
                      <p id="meal-macro-error" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-800" role="alert">{macroDraftError}</p>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Confidence Badge */}
            {macroSource === 'ai' && <Card>
              <CardContent>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-base font-bold text-slate-800">AI Confidence</span>
                  <span className={`rounded-full px-3 py-2 text-sm font-extrabold uppercase ${
                    analysis.confidence === 'high' ? 'bg-green-50 text-green-800' :
                    analysis.confidence === 'medium' ? 'bg-amber-50 text-amber-800' :
                    'bg-red-50 text-red-800'
                  }`}>
                    {analysis.confidence}
                  </span>
                </div>
              </CardContent>
            </Card>}

            {!analysis.needsClarification && savedMealsAvailable && (
              <label htmlFor="meal-save-template" className="flex min-h-11 cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-white p-5 focus-within:ring-2 focus-within:ring-purple-600 focus-within:ring-offset-2 focus-within:ring-offset-white">
                <input
                  id="meal-save-template"
                  type="checkbox"
                  checked={saveAsTemplate}
                  onChange={event => setSaveAsTemplate(event.target.checked)}
                  className={`mt-0.5 h-5 w-5 shrink-0 rounded border-slate-400 accent-purple-600 ${athleteFocusStyle}`}
                />
                <span className="min-w-0">
                  <span className="block text-base font-bold text-slate-950">Save this as a reusable meal</span>
                  <span className="mt-1 block text-sm leading-relaxed text-slate-700">After you review or correct the macros, keep this meal and its ingredient notes for one-tap logging later.</span>
                </span>
              </label>
            )}

            {/* Feedback */}
            {macroSource === 'ai' && <Card>
              <CardHeader title="Coach Feedback" />
              <CardContent>
                <p className="text-base leading-relaxed text-slate-700">
                  {analysis.feedback}
                </p>
              </CardContent>
            </Card>}

            {/* Next Step */}
            {macroSource === 'ai' && <Card className="border-green-200 bg-green-50">
              <CardHeader title="Next Step" />
              <CardContent>
                <p className="text-base leading-relaxed text-green-800">
                  💡 {analysis.nextStep}
                </p>
              </CardContent>
            </Card>}

            {/* Clarifying Question */}
            {analysis.needsClarification && analysis.clarifyingQuestion && (
              <Card className="border-blue-200 bg-blue-50">
                <CardHeader title="One detail will improve this estimate" />
                <CardContent>
                  <p id="meal-portion-question" className="text-base leading-relaxed text-blue-800">
                    {analysis.clarifyingQuestion}
                  </p>
                  <label htmlFor="meal-clarification" className="mb-2 mt-4 block text-base font-bold text-slate-950">Portion detail</label>
                  <textarea
                    id="meal-clarification"
                    aria-describedby="meal-portion-question meal-portion-help"
                    value={clarificationAnswer}
                    onChange={event => {
                      setClarificationAnswer(event.target.value)
                      setError('')
                    }}
                    placeholder="Add the missing portion detail..."
                    rows={2}
                    className={`min-h-28 w-full min-w-0 resize-y rounded-xl border border-blue-300 bg-white px-4 py-3 text-base text-slate-950 placeholder:text-slate-500 ${athleteFocusStyle}`}
                  />
                  <p id="meal-portion-help" className="mt-2 text-sm leading-relaxed text-slate-700">
                    Example: “The 14 oz was weighed cooked” or “I had half of one pancake.”
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {/* In-flow actions never cover meal fields or analysis. */}
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6" aria-busy={analyzing || loading}>
          {!analysis ? (
            <>
              <Button
                onClick={() => analyzeMeal()}
                isLoading={analyzing}
                size="lg"
              >
                {analyzing ? 'Analyzing...' : 'Analyze with AI'}
              </Button>
              <button
                type="button"
                onClick={startNutritionLabelEntry}
                className={`min-h-11 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900 transition-colors hover:border-blue-400 hover:bg-blue-50 ${athleteFocusStyle}`}
              >
                Enter macros from a nutrition label instead
              </button>
              <p className="px-1 text-center text-sm leading-relaxed text-slate-700">Best for packaged foods, restaurant nutrition listings, or a meal with macros you already know.</p>
            </>
          ) : analysis.needsClarification ? (
            <>
              <Button
                onClick={() => analyzeMeal(clarificationAnswer)}
                isLoading={analyzing}
                disabled={!clarificationAnswer.trim()}
                size="lg"
              >
                {analyzing ? 'Updating estimate...' : 'Update Estimate'}
              </Button>
              <Button
                onClick={() => {
                  setAnalysis(null)
                  setClarificationAnswer('')
                  setClarificationContext('')
                  setMacroDraft({ calories: '', protein: '', carbs: '', fat: '' })
                }}
                variant="secondary"
                size="lg"
              >
                Edit Meal Details
              </Button>
            </>
          ) : (
            <>
              <Button
                onClick={handleSubmit}
                isLoading={loading}
                size="lg"
              >
                {loading ? 'Saving...' : 'Save Meal'}
              </Button>
              <Button
                onClick={() => {
                  setForm({ mealTitle: '', description: '', photo: null, mealType: '' })
                  setPhotoPreview(null)
                  setAnalysis(null)
                  setClarificationAnswer('')
                  setClarificationContext('')
                  setMacroDraft({ calories: '', protein: '', carbs: '', fat: '' })
                  setMacroDraftError('')
                  setSaveAsTemplate(false)
                }}
                variant="secondary"
                size="lg"
              >
                Log Another Meal
              </Button>
            </>
          )}
          {(analyzing || loading) && <p role="status" className="text-center text-sm font-semibold text-slate-700">{analyzing ? 'Analyzing your meal. Please wait…' : 'Saving your meal. Please wait…'}</p>}
        </div>
      </div>
    </main>
  )
}
