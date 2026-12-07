'use client'

// Design: A bright, private coaching intake that leads with verified body-composition context and avoids forcing participants to guess at goals.
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button, Card, Input, TextArea, athletePageStyle, athleteFocusStyle } from '@/components/athlete-ui'

const todayFallback = '2026-10-25'

export default function Fuel42IntakePage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [bodyFatGoalPending, setBodyFatGoalPending] = useState(false)
  const [noScaleWeightGoal, setNoScaleWeightGoal] = useState(false)
  const [form, setForm] = useState({
    primaryGoal: '', goalWeightLbs: '', goalBodyFatPercentage: '', targetDate: todayFallback,
    baselineHabit: '', nutritionChallenge: '', lifestyleSchedule: '', diningOutFrequency: '', mealPrepPreference: '', successStatement: '', coachContext: '',
    weightManagementSupport: 'prefer_not_to_say', weightManagementContext: '', leaderboardOptIn: true, leaderboardDisplayName: '', bodyCompConsent: false,
  })
  const [scanSummary, setScanSummary] = useState<{ weight_lbs?: number; percent_body_fat?: number; skeletal_muscle_mass_lbs?: number; scan_date?: string } | null>(null)

  useEffect(() => {
    fetch('/api/challenges/fuel42/intake')
      .then(async response => { if (!response.ok) throw new Error((await response.json()).error || 'Unable to load challenge intake.'); return response.json() })
      .then(result => {
        const c = result.challenge || {}
        setScanSummary(result.latestScan)
        setForm(prev => ({ ...prev,
          primaryGoal: c.primary_goal || '', goalWeightLbs: c.goal_weight_lbs ?? '', goalBodyFatPercentage: c.goal_body_fat_percentage ?? '', targetDate: c.target_date || todayFallback,
          baselineHabit: c.baseline_habit || '', nutritionChallenge: c.nutrition_challenge || '', lifestyleSchedule: c.lifestyle_schedule || '', diningOutFrequency: c.dining_out_frequency || '', mealPrepPreference: c.meal_prep_preference || '', successStatement: c.challenge_success_statement || '', coachContext: c.coach_context || '',
          weightManagementSupport: c.weight_management_support || 'prefer_not_to_say', weightManagementContext: c.weight_management_context || '', leaderboardOptIn: c.leaderboard_opt_in !== false, leaderboardDisplayName: c.leaderboard_display_name || '', bodyCompConsent: c.body_comp_consent === true,
        }))
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  function update(key: keyof typeof form, value: string | boolean) { setForm(previous => ({ ...previous, [key]: value })) }
  async function save() {
    setSaving(true); setError('')
    try {
      const response = await fetch('/api/challenges/fuel42/intake', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      if (!response.ok) throw new Error((await response.json()).error || 'Unable to save challenge intake.')
      router.push('/athlete/challenge')
    } catch (err: unknown) { setError(err instanceof Error ? err.message : 'Unable to save challenge intake.') } finally { setSaving(false) }
  }
  if (loading) return (
    <main style={athletePageStyle} className="min-h-screen bg-[#f6f7fa] px-4 py-8 text-slate-950 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <p className="mb-3 text-sm font-extrabold tracking-[0.14em] text-purple-600">FUEL 42 · YOUR 42-DAY PLAN</p>
        <h1 className="mb-6 text-[32px] font-black leading-tight tracking-tight sm:text-5xl">Challenge Intake</h1>
        <Card><p role="status" className="text-base font-semibold text-slate-700">Loading your FUEL 42 intake…</p></Card>
      </div>
    </main>
  )
  if (error && !saving) return (
    <main style={athletePageStyle} className="min-h-screen bg-[#f6f7fa] px-4 py-6 text-slate-950 sm:py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <Button variant="ghost" onClick={() => router.push('/athlete/dashboard')} className="px-2">← Dashboard</Button>
        <h1 className="text-[32px] font-black leading-tight tracking-tight sm:text-5xl">Challenge Intake</h1>
        <Card>
          <h2 className="text-xl font-extrabold tracking-tight">Your intake needs attention</h2>
          <p role="alert" className="mt-4 break-words rounded-xl border border-red-200 bg-red-50 p-4 text-base leading-relaxed text-red-800">{error}</p>
        </Card>
      </div>
    </main>
  )
  const inputClass = `mt-2 min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-950 ${athleteFocusStyle}`
  const labelClass = 'block min-w-0 text-base font-bold text-slate-950'
  const checkboxClass = `mt-0.5 h-5 w-5 shrink-0 accent-purple-600 ${athleteFocusStyle}`
  return (
    <main style={athletePageStyle} className="min-h-screen bg-[#f6f7fa] pb-12 text-slate-950">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-3xl px-4 pb-6 pt-3 sm:pb-8 sm:pt-4">
          <Button variant="ghost" onClick={() => router.push('/athlete/dashboard')} className="-ml-2 mb-4 px-2">← Dashboard</Button>
          <p className="text-xs font-extrabold tracking-[0.14em] text-purple-600 sm:text-sm">FUEL 42 · YOUR 42-DAY PLAN</p>
          <h1 className="mt-2 text-[32px] font-black leading-tight tracking-tight sm:text-5xl">Challenge Intake</h1>
        </div>
      </header>
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:py-8">
        {scanSummary ? (
          <section aria-labelledby="starting-point-heading">
            <Card>
              <h2 id="starting-point-heading" className="text-xl font-extrabold leading-tight tracking-tight text-purple-600 sm:text-2xl">Your private InBody starting point</h2>
              <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <dt className="text-sm font-bold text-slate-700">Weight</dt>
                  <dd className="mt-2 break-words text-3xl font-black tracking-tight text-purple-600">{scanSummary.weight_lbs ? `${scanSummary.weight_lbs} lb` : '—'}</dd>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <dt className="text-sm font-bold text-slate-700">Body fat</dt>
                  <dd className="mt-2 break-words text-3xl font-black tracking-tight text-purple-600">{scanSummary.percent_body_fat != null ? `${scanSummary.percent_body_fat}%` : '—'}</dd>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <dt className="text-sm font-bold text-slate-700">Skeletal muscle</dt>
                  <dd className="mt-2 break-words text-3xl font-black tracking-tight text-purple-600">{scanSummary.skeletal_muscle_mass_lbs != null ? `${scanSummary.skeletal_muscle_mass_lbs} lb` : '—'}</dd>
                </div>
              </dl>
              <p className="mt-4 text-sm leading-relaxed text-slate-700">These verified values stay private. They help personalize your starting targets and will not appear on the leaderboard.</p>
            </Card>
          </section>
        ) : (
          <section aria-labelledby="starting-point-pending-heading" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
            <h2 id="starting-point-pending-heading" className="text-lg font-extrabold text-amber-800">Your InBody starting point is still being added.</h2>
            <p className="mt-2 text-sm leading-relaxed text-amber-800">You may continue now. Your coach can refresh your targets after the scan is on file.</p>
          </section>
        )}

        <section aria-labelledby="goal-heading">
          <Card className="space-y-6">
            <div>
              <h2 id="goal-heading" className="text-xl font-extrabold tracking-tight sm:text-2xl">Your FUEL 42 goal</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">Set these with your coach after reviewing your InBody results. Goals guide your private nutrition targets but do not determine leaderboard points.</p>
            </div>
            <div>
              <label htmlFor="primary-goal" className={labelClass}>Primary focus</label>
              <select id="primary-goal" value={form.primaryGoal} onChange={e => update('primaryGoal', e.target.value)} className={inputClass}>
                <option value="">Choose your focus</option>
                <option value="body_recomposition">Body recomposition: reduce fat and build or preserve muscle</option>
                <option value="fat_loss">Focused fat loss</option>
                <option value="build_muscle">Build or preserve muscle</option>
                <option value="energy_habits">Improve energy and habits</option>
                <option value="performance">Improve training performance</option>
              </select>
            </div>
            <div className="grid min-w-0 grid-cols-1 gap-6 sm:grid-cols-2">
              <div className="min-w-0">
                <Input id="goal-body-fat" label="Goal body-fat percentage (optional)" type="number" min="2" max="75" step="0.1" value={form.goalBodyFatPercentage} disabled={bodyFatGoalPending} onChange={e => update('goalBodyFatPercentage', e.target.value)} placeholder="%" />
                <label htmlFor="body-fat-goal-pending" className="mt-2 flex min-h-11 cursor-pointer items-start gap-3 py-3 text-sm leading-relaxed text-slate-700">
                  <input id="body-fat-goal-pending" type="checkbox" checked={bodyFatGoalPending} onChange={e => { setBodyFatGoalPending(e.target.checked); if (e.target.checked) update('goalBodyFatPercentage', '') }} className={checkboxClass} />
                  <span>I’ll set this with my coach.</span>
                </label>
              </div>
              <div className="min-w-0">
                <Input id="goal-weight" label="Goal body weight (optional)" type="number" min="60" max="800" value={form.goalWeightLbs} disabled={noScaleWeightGoal} onChange={e => update('goalWeightLbs', e.target.value)} placeholder="lb" />
                <label htmlFor="no-scale-weight-goal" className="mt-2 flex min-h-11 cursor-pointer items-start gap-3 py-3 text-sm leading-relaxed text-slate-700">
                  <input id="no-scale-weight-goal" type="checkbox" checked={noScaleWeightGoal} onChange={e => { setNoScaleWeightGoal(e.target.checked); if (e.target.checked) update('goalWeightLbs', '') }} className={checkboxClass} />
                  <span>I do not have a specific scale-weight goal.</span>
                </label>
              </div>
            </div>
            <Input id="target-date" label="Target date" type="date" min="2026-09-14" max="2026-10-25" value={form.targetDate} onChange={e => update('targetDate', e.target.value)} helperText="FUEL 42 ends October 25, 2026." />
            <TextArea id="success-statement" label="At the end of FUEL 42, success would feel like…" value={form.successStatement} onChange={e => update('successStatement', e.target.value)} rows={3} placeholder="A short statement in your own words" />
          </Card>
        </section>

        <section aria-labelledby="real-life-heading">
          <Card className="space-y-6">
            <h2 id="real-life-heading" className="text-xl font-extrabold tracking-tight sm:text-2xl">Make the plan fit real life</h2>
            <TextArea id="nutrition-challenge" label="Your biggest nutrition challenge" value={form.nutritionChallenge} onChange={e => update('nutritionChallenge', e.target.value)} rows={2} placeholder="For example: afternoon snacking, meal planning, eating on the go" />
            <TextArea id="lifestyle-schedule" label="Typical schedule or routine" value={form.lifestyleSchedule} onChange={e => update('lifestyleSchedule', e.target.value)} rows={2} placeholder="Work, family, travel, shift schedule, etc." />
            <div className="grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="dining-out-frequency" className={labelClass}>Meals away from home</label>
                <select id="dining-out-frequency" value={form.diningOutFrequency} onChange={e => update('diningOutFrequency', e.target.value)} className={inputClass}>
                  <option value="">Select</option>
                  <option value="rarely">Rarely</option>
                  <option value="1_2_weekly">1–2 times/week</option>
                  <option value="3_5_weekly">3–5 times/week</option>
                  <option value="most_days">Most days</option>
                </select>
              </div>
              <div className="min-w-0">
                <label htmlFor="meal-prep-preference" className={labelClass}>Meal-prep preference</label>
                <select id="meal-prep-preference" value={form.mealPrepPreference} onChange={e => update('mealPrepPreference', e.target.value)} className={inputClass}>
                  <option value="">Select</option>
                  <option value="minimal">Minimal / quick options</option>
                  <option value="some">A few prepared meals</option>
                  <option value="full">I enjoy meal prep</option>
                </select>
              </div>
            </div>
          </Card>
        </section>

        <section aria-labelledby="coaching-heading">
          <Card className="space-y-6">
            <h2 id="coaching-heading" className="text-xl font-extrabold tracking-tight sm:text-2xl">Private coaching context</h2>
            <div>
              <label htmlFor="weight-management-support" className={labelClass}>Are you currently using a GLP-1, another weight-management medication, peptide, or related treatment?</label>
              <select id="weight-management-support" aria-describedby="coaching-privacy-note" value={form.weightManagementSupport} onChange={e => update('weightManagementSupport', e.target.value)} className={inputClass}>
                <option value="prefer_not_to_say">Prefer not to say</option>
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            </div>
            {form.weightManagementSupport === 'yes' && <TextArea id="weight-management-context" label="Anything you want your coach to know? (optional)" value={form.weightManagementContext} onChange={e => update('weightManagementContext', e.target.value)} rows={3} placeholder="For example: appetite, energy, or training context" />}
            <p id="coaching-privacy-note" className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm leading-relaxed text-blue-800">Optional and private. This is coaching context only, visible only to you and your assigned coach. It is not medical advice or a request to change prescribed treatment.</p>
            <TextArea id="coach-context" label="Anything else you want your coach to know?" value={form.coachContext} onChange={e => update('coachContext', e.target.value)} rows={3} />
          </Card>
        </section>

        <section aria-labelledby="leaderboard-heading">
          <Card className="space-y-5">
            <h2 id="leaderboard-heading" className="text-xl font-extrabold tracking-tight sm:text-2xl">Leaderboard privacy</h2>
            <label htmlFor="leaderboard-opt-in" className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-base leading-relaxed text-slate-800">
              <input id="leaderboard-opt-in" type="checkbox" checked={form.leaderboardOptIn} onChange={e => update('leaderboardOptIn', e.target.checked)} className={checkboxClass} />
              <span className="min-w-0"><strong className="font-bold text-slate-950">Show me on the FUEL 42 leaderboard.</strong><br /><span className="text-sm text-slate-700">Others see only your display name, rank, and points—never your weight, body-fat percentage, scan values, or personal goals.</span></span>
            </label>
            <Input id="leaderboard-display-name" label="Leaderboard display name" value={form.leaderboardDisplayName} maxLength={40} onChange={e => update('leaderboardDisplayName', e.target.value)} />
            <label htmlFor="body-comp-consent" className="flex min-h-11 cursor-pointer items-start gap-3 py-3 text-sm leading-relaxed text-slate-800">
              <input id="body-comp-consent" type="checkbox" checked={form.bodyCompConsent} onChange={e => update('bodyCompConsent', e.target.checked)} className={checkboxClass} />
              <span className="min-w-0">I understand that my private beginning and final scans may be used to calculate my own final body-composition points. My scan values will not be shown to other participants.</span>
            </label>
          </Card>
        </section>

        {error && <p role="alert" className="break-words rounded-xl border border-red-200 bg-red-50 p-4 text-base leading-relaxed text-red-800">{error}</p>}
        <Button onClick={save} disabled={saving} aria-busy={saving || undefined} size="lg" className="whitespace-normal">{saving ? 'Saving your challenge plan…' : 'Save FUEL 42 Plan'}</Button>
      </div>
    </main>
  )
}
