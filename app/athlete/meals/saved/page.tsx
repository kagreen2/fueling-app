'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { validateMacroDraft } from '@/lib/meals/analysis.mjs'
import { Button, Card, Input, TextArea, athletePageStyle, athleteFocusStyle } from '@/components/athlete-ui'

type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack'

type SavedMeal = {
  id: string
  title: string
  description: string | null
  calories: number
  protein: number
  carbs: number
  fat: number
  meal_type: MealType | null
  source: 'manual' | 'corrected_ai'
  updated_at: string
}

type Draft = {
  title: string
  description: string
  calories: string
  protein: string
  carbs: string
  fat: string
  meal_type: MealType
}

const EMPTY_DRAFT: Draft = {
  title: '', description: '', calories: '', protein: '', carbs: '', fat: '', meal_type: 'breakfast',
}

export default function SavedMealsPage() {
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loggingId, setLoggingId] = useState<string | null>(null)
  const [savedMeals, setSavedMeals] = useState<SavedMeal[]>([])
  const [athleteId, setAthleteId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [showEditor, setShowEditor] = useState(false)
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  async function loadSavedMeals() {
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
      router.push('/athlete/onboarding')
      return
    }
    setAthleteId(athlete.id)
    const { data, error } = await supabase
      .from('meal_templates')
      .select('id, title, description, calories, protein, carbs, fat, meal_type, source, updated_at')
      .eq('athlete_id', athlete.id)
      .order('updated_at', { ascending: false })
    if (error) setNotice({ type: 'error', text: 'Unable to load saved meals yet. Please try again.' })
    else setSavedMeals((data || []) as SavedMeal[])
    setLoading(false)
  }

  useEffect(() => {
    loadSavedMeals()
    // Supabase client is stable for the lifetime of this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const filteredMeals = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return savedMeals
    return savedMeals.filter(meal =>
      meal.title.toLowerCase().includes(normalized) || (meal.description || '').toLowerCase().includes(normalized)
    )
  }, [query, savedMeals])

  function startNew() {
    setEditingId(null)
    setDraft(EMPTY_DRAFT)
    setNotice(null)
    setShowEditor(true)
  }

  function startEdit(meal: SavedMeal) {
    setEditingId(meal.id)
    setDraft({
      title: meal.title,
      description: meal.description || '',
      calories: String(meal.calories),
      protein: String(meal.protein),
      carbs: String(meal.carbs),
      fat: String(meal.fat),
      meal_type: meal.meal_type || 'breakfast',
    })
    setNotice(null)
    setShowEditor(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function saveTemplate() {
    if (!athleteId || !draft.title.trim()) {
      setNotice({ type: 'error', text: 'Give this saved meal a name.' })
      return
    }
    const macroValidation = validateMacroDraft(draft)
    if (!macroValidation.valid) {
      setNotice({ type: 'error', text: macroValidation.error || 'Enter valid macros.' })
      return
    }
    setSaving(true)
    setNotice(null)
    const payload = {
      athlete_id: athleteId,
      title: draft.title.trim(),
      description: draft.description.trim() || null,
      calories: macroValidation.values.calories,
      protein: macroValidation.values.protein,
      carbs: macroValidation.values.carbs,
      fat: macroValidation.values.fat,
      meal_type: draft.meal_type,
      source: 'manual' as const,
    }
    const response = editingId
      ? await supabase.from('meal_templates').update(payload).eq('id', editingId)
      : await supabase.from('meal_templates').insert(payload)
    if (response.error) {
      setNotice({ type: 'error', text: 'Unable to save this meal. Please try again.' })
    } else {
      setNotice({ type: 'success', text: editingId ? 'Saved meal updated.' : 'Saved meal created.' })
      setShowEditor(false)
      setEditingId(null)
      setDraft(EMPTY_DRAFT)
      await loadSavedMeals()
    }
    setSaving(false)
  }

  async function deleteTemplate(id: string) {
    if (!window.confirm('Remove this saved meal? Your past meal history will stay unchanged.')) return
    const { error } = await supabase.from('meal_templates').delete().eq('id', id)
    if (error) setNotice({ type: 'error', text: 'Unable to remove this saved meal.' })
    else {
      setSavedMeals(current => current.filter(meal => meal.id !== id))
      setNotice({ type: 'success', text: 'Saved meal removed.' })
    }
  }

  async function logSavedMeal(meal: SavedMeal) {
    if (!athleteId) return
    setLoggingId(meal.id)
    const date = new Date()
    const localDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    const { error } = await supabase.from('meal_logs').insert({
      athlete_id: athleteId,
      meal_title: meal.title,
      description: meal.description,
      calories: meal.calories,
      protein: meal.protein,
      carbs: meal.carbs,
      fat: meal.fat,
      confidence: 'high',
      ai_feedback: null,
      ai_next_step: null,
      meal_type: meal.meal_type,
      date: localDate,
      logged_at: new Date().toISOString(),
    })
    if (error) setNotice({ type: 'error', text: 'Unable to log this saved meal.' })
    else setNotice({ type: 'success', text: `${meal.title} added to today.` })
    setLoggingId(null)
  }

  return (
    <main style={athletePageStyle} className="min-h-screen bg-[#f6f7fa] pb-16 text-slate-950">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-7">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
            <a href="/athlete/dashboard" className={`inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-bold text-purple-600 hover:underline ${athleteFocusStyle}`}>
              <span aria-hidden="true">←</span> Dashboard
            </a>
            <span className="text-sm font-black tracking-tight text-purple-600">FUEL DIFFERENT</span>
          </div>
          <div className="flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <h1 className="break-words text-[32px] font-black leading-[1.05] tracking-tight sm:text-5xl">Saved Meals <span className="text-purple-600">&amp; Recipes</span></h1>
              <p className="mt-3 max-w-xl text-base leading-relaxed text-slate-700">Your personal, reusable macros and ingredient notes.</p>
            </div>
            <Button onClick={startNew} className="w-full shrink-0 sm:w-auto">+ New saved meal</Button>
          </div>
          <button onClick={() => router.push('/athlete/meals')} className={`mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-bold text-purple-600 hover:underline ${athleteFocusStyle}`}>
            <span aria-hidden="true">←</span> Back to meal logging
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {notice && (
          <div role={notice.type === 'error' ? 'alert' : 'status'} className={`break-words rounded-2xl border px-5 py-4 text-base font-medium leading-relaxed ${notice.type === 'success' ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-800'}`}>
            {notice.text}
          </div>
        )}

        <section aria-labelledby="saved-meals-guidance">
          <Card>
            <h2 id="saved-meals-guidance" className="text-xl font-extrabold leading-tight tracking-tight text-slate-950">Use a saved meal when the food is the same.</h2>
            <p className="mt-2 max-w-3xl text-base leading-relaxed text-slate-700">Enter the ingredients and verified totals once. Then add it in one tap—no AI estimate needed for each repeat meal.</p>
          </Card>
        </section>

        {showEditor && (
          <section aria-labelledby="saved-meal-editor-title" className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-6 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id="saved-meal-editor-title" className="text-2xl font-extrabold leading-tight tracking-tight">{editingId ? 'Edit saved meal' : 'Create a saved meal'}</h2>
                <p className="mt-2 text-base leading-relaxed text-slate-700">Use the ingredient notes so you remember exactly what this entry includes.</p>
              </div>
              <Button variant="secondary" onClick={() => { setShowEditor(false); setEditingId(null); setDraft(EMPTY_DRAFT) }} className="h-11 w-11 shrink-0 p-0 text-2xl" aria-label="Close editor">×</Button>
            </div>
            <div className="space-y-5">
              <Input
                id="saved-meal-title"
                label="Meal or recipe name"
                value={draft.title}
                onChange={event => setDraft(current => ({ ...current, title: event.target.value }))}
                placeholder="e.g., Turkey chili — 1 bowl"
              />
              <TextArea
                id="saved-meal-description"
                label="Ingredients or notes"
                value={draft.description}
                onChange={event => setDraft(current => ({ ...current, description: event.target.value }))}
                placeholder="Include brands, amounts, recipe yield, or what one serving means."
                rows={3}
              />
              <div className="min-w-0">
                <label htmlFor="saved-meal-category" className="mb-2 block text-base font-bold text-slate-950">Category</label>
                <select
                  id="saved-meal-category"
                  value={draft.meal_type}
                  onChange={event => setDraft(current => ({ ...current, meal_type: event.target.value as MealType }))}
                  className={`min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-950 ${athleteFocusStyle}`}
                >
                  {(['breakfast', 'lunch', 'dinner', 'snack'] as MealType[]).map(type => <option key={type} value={type}>{type[0].toUpperCase() + type.slice(1)}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 lg:grid-cols-4">
                {([{ key: 'calories', label: 'Calories', unit: 'kcal' }, { key: 'protein', label: 'Protein', unit: 'g' }, { key: 'carbs', label: 'Carbs', unit: 'g' }, { key: 'fat', label: 'Fat', unit: 'g' }] as const).map(field => (
                  <Input
                    key={field.key}
                    id={`saved-meal-${field.key}`}
                    label={`${field.label} (${field.unit})`}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step={field.key === 'calories' ? '1' : '0.1'}
                    value={draft[field.key]}
                    onChange={event => setDraft(current => ({ ...current, [field.key]: event.target.value }))}
                  />
                ))}
              </div>
              <Button onClick={saveTemplate} disabled={saving} aria-busy={saving || undefined} className="w-full sm:w-auto sm:min-w-48">{saving ? 'Saving...' : editingId ? 'Save changes' : 'Save meal'}</Button>
            </div>
          </section>
        )}

        <section aria-labelledby="saved-meal-library-title" className="min-w-0 space-y-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <h2 id="saved-meal-library-title" className="text-2xl font-extrabold tracking-tight">Your saved meals</h2>
            <div className="w-full min-w-0 sm:max-w-md">
              <Input
                id="saved-meal-search"
                label="Search saved meals and ingredients"
                value={query}
                onChange={event => setQuery(event.target.value)}
                placeholder="Search saved meals and ingredients..."
              />
            </div>
          </div>

          {loading ? (
            <div role="status" className="rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center">
              <span aria-hidden="true" className="mx-auto mb-4 block h-8 w-8 animate-spin rounded-full border-[3px] border-slate-200 border-t-purple-600 motion-reduce:animate-none" />
              <p className="text-base font-semibold text-slate-700">Loading saved meals...</p>
            </div>
          ) : filteredMeals.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center sm:px-8 sm:py-12">
              <p className="text-2xl font-extrabold tracking-tight text-slate-950">{query ? 'No saved meals found' : 'No saved meals yet'}</p>
              <p className="mx-auto mt-3 max-w-lg text-base leading-relaxed text-slate-700">{query ? 'Try a different search term.' : 'Create a recipe manually, or save a corrected AI meal after you review its macros.'}</p>
              {!query && <Button onClick={startNew} className="mt-6 w-full sm:w-auto">Create your first saved meal</Button>}
            </div>
          ) : (
            <div className="grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2">
              {filteredMeals.map(meal => (
                <article key={meal.id} className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                  <div className="min-w-0">
                    <span className="inline-flex max-w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold capitalize text-slate-700">{meal.meal_type || 'meal'}</span>
                    <h3 className="mt-3 text-xl font-extrabold leading-tight tracking-tight text-slate-950 [overflow-wrap:anywhere] sm:text-2xl">{meal.title}</h3>
                    {meal.description && <p className="mt-3 text-base leading-relaxed text-slate-700 [overflow-wrap:anywhere]">{meal.description}</p>}
                  </div>
                  <div className="mt-5 flex flex-wrap items-baseline gap-2">
                    <p className="text-4xl font-black tracking-tight text-purple-600">{Math.round(meal.calories)}</p>
                    <span className="text-sm font-semibold text-slate-700">kcal</span>
                  </div>
                  <dl className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                    <div className="min-w-0"><dt className="text-xs font-semibold text-slate-700">Protein</dt><dd className="mt-1 break-words text-lg font-extrabold text-slate-950">{meal.protein}<span className="ml-0.5 text-sm font-medium">g</span></dd></div>
                    <div className="min-w-0"><dt className="text-xs font-semibold text-slate-700">Carbs</dt><dd className="mt-1 break-words text-lg font-extrabold text-slate-950">{meal.carbs}<span className="ml-0.5 text-sm font-medium">g</span></dd></div>
                    <div className="min-w-0"><dt className="text-xs font-semibold text-slate-700">Fat</dt><dd className="mt-1 break-words text-lg font-extrabold text-slate-950">{meal.fat}<span className="ml-0.5 text-sm font-medium">g</span></dd></div>
                  </dl>
                  <div className="flex-1" />
                  <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-200 pt-4">
                    <Button onClick={() => logSavedMeal(meal)} disabled={loggingId === meal.id} aria-busy={loggingId === meal.id || undefined} aria-label={`${loggingId === meal.id ? 'Adding' : 'Log'} ${meal.title} today`} className="grow sm:grow-0">{loggingId === meal.id ? 'Adding...' : '+ Log today'}</Button>
                    <Button variant="secondary" onClick={() => startEdit(meal)} aria-label={`Edit ${meal.title}`}>Edit</Button>
                    <Button variant="ghost" onClick={() => deleteTemplate(meal.id)} aria-label={`Remove ${meal.title}`} className="text-red-700 hover:bg-red-50 hover:text-red-800">Remove</Button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
