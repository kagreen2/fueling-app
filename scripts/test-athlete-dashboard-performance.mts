import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
import {
  countCheckinStreak, countProteinStreak, createCoalescedTask,
  offsetCalendarDate, sumMealMacros,
} from '../lib/performance/athlete-dashboard.ts'
import { calculateFuelScore } from '../lib/fuel-score.ts'

assert.deepEqual(sumMealMacros([{ calories: 100, protein: 20 }, { calories: 250, protein: 30, carbs: 5, fat: 7 }, {}]), {
  calories: 350, protein: 50, carbs: 5, fat: 7,
})
assert.deepEqual(sumMealMacros([]), { calories: 0, protein: 0, carbs: 0, fat: 0 })
assert.equal(offsetCalendarDate('2026-03-09', -1), '2026-03-08')
assert.equal(offsetCalendarDate('2026-11-02', -1), '2026-11-01')
assert.equal(offsetCalendarDate('2026-01-01', -1), '2025-12-31')
assert.equal(countCheckinStreak(['2026-12-02', '2026-12-01', '2026-11-30'], '2026-12-02'), 3)
assert.equal(countCheckinStreak(['2026-12-01'], '2026-12-02'), 0)
assert.equal(countCheckinStreak(['2026-12-02', '2026-12-02', '2026-12-01'], '2026-12-02'), 2)
assert.equal(countProteinStreak([
  { date: '2026-12-01', protein: 80 }, { date: '2026-12-01', protein: 70 },
  { date: '2026-11-30', protein: 150 }, { date: '2026-12-02', protein: 0 },
], 150, '2026-12-02'), 2)
assert.equal(countProteinStreak([], 0, '2026-12-02'), 0)

function deferred<T = void>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}
const flush = async () => { for (let i = 0; i < 40; i++) await Promise.resolve() }
const firstGate = deferred()
let runs = 0
let running = 0
let maxRunning = 0
const load = createCoalescedTask(async () => {
  runs++; running++; maxRunning = Math.max(maxRunning, running)
  if (runs === 1) await firstGate.promise
  running--
})
const first = load()
await flush()
assert.equal(load(), first)
assert.equal(load(), first)
firstGate.resolve()
await first
assert.equal(runs, 2, 'a burst queues only one fresh pass after current work')
assert.equal(maxRunning, 1, 'dashboard loads never overlap')
await load()
assert.equal(runs, 3, 'later refreshes never reuse stale cached data')
let shouldFail = true
const retryable = createCoalescedTask(async () => { if (shouldFail) throw new Error('offline') })
await assert.rejects(retryable(), /offline/)
shouldFail = false
await retryable()

// Evaluate the real loader function from the component, not a duplicated model.
const source = fs.readFileSync(new URL('../app/athlete/dashboard/page.tsx', import.meta.url), 'utf8')
const ast = ts.createSourceFile('dashboard.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
let loaderSource = ''
function visit(node: ts.Node) {
  if (ts.isFunctionDeclaration(node) && node.name?.text === 'loadDashboard') loaderSource = node.getText(ast)
  ts.forEachChild(node, visit)
}
visit(ast)
assert.ok(loaderSource)
const compiled = ts.transpileModule(`export ${loaderSource}`, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText

function harness(options: { noUser?: boolean; noAthlete?: boolean; empty?: boolean; criticalError?: boolean; summaryFailure?: boolean } = {}) {
  const criticalGate = deferred()
  const secondaryGate = deferred()
  const started: string[] = []
  const state: Record<string, any> = { loading: true, stats: { waterGoal: 100, proteinStreak: 8 } }
  const redirects: string[] = []
  const writes: any[] = []
  const today = '2026-12-02'
  const coach = { id: 'coach-1', full_name: 'Coach', email: 'coach@example.invalid' }
  function from(table: string) {
    let selected = ''
    const filters: Record<string, any> = {}
    let update: any = null
    let request: Promise<any> | null = null
    const builder: any = {
      select(value: string) { selected = value; return builder },
      eq(key: string, value: any) { filters[key] = value; return builder },
      in(key: string, value: any) { filters[key] = value; return builder },
      gte(key: string, value: any) { filters[`gte:${key}`] = value; return builder },
      lte(key: string, value: any) { filters[`lte:${key}`] = value; return builder },
      order() { return builder }, limit() { return builder },
      single() { return builder }, maybeSingle() { return builder },
      update(value: any) { update = value; return builder },
      then(resolve: any, reject: any) {
        if (!request) request = (async () => {
          const id = `${table}:${selected}`
          started.push(id)
          if (table === 'profiles') return { data: filters.id === 'user-1' ? { id: 'user-1', full_name: 'Athlete', role: 'athlete' } : coach, error: null }
          if (table === 'athletes') return { data: options.noAthlete ? null : { id: 'athlete-1', created_at: '2026-09-01T12:00:00Z' }, error: null }
          const isCritical = table === 'nutrition_recommendations' || table === 'hydration_logs' ||
            table === 'meal_logs' && selected.startsWith('id,') || table === 'daily_checkins' && selected === '*'
          if (update) { writes.push({ table, filters, update }); return { error: null } }
          if (isCritical) await criticalGate.promise
          else await secondaryGate.promise
          if (table === 'nutrition_recommendations') return { data: options.empty ? null : { daily_calories: 2000, daily_protein_g: 150, daily_carbs_g: 200, daily_fat_g: 60 }, error: null }
          if (table === 'meal_logs' && selected.startsWith('id,')) return { data: options.empty ? [] : [
            { id: 'meal-1', calories: 500, protein: 40, carbs: 50, fat: 15, meal_title: 'Lunch' },
          ], error: options.criticalError ? { message: 'meal read failed' } : null }
          if (table === 'meal_logs') return { data: options.empty ? [] : [{ date: '2026-12-01', protein: 150 }], error: null }
          if (table === 'hydration_logs') return { data: options.empty ? null : { water_oz: 35 }, error: null }
          if (table === 'daily_checkins' && selected === '*') return { data: options.empty ? null : {
            date: today, wellness_score: 0, sleep_quality: 8, stress: 3, energy: 8, soreness: 3, hydration_status: 8, hunger: 3,
          }, error: null }
          if (table === 'daily_checkins') return { data: options.empty ? [] : [
            { date: today, wellness_score: 0 }, { date: '2026-12-01', wellness_score: 70 }, { date: '2026-11-30', wellness_score: 75 },
          ], error: options.summaryFailure ? { message: 'summary offline' } : null }
          if (table === 'chat_messages') return { data: null, count: 2, error: null }
          if (table === 'athlete_coach_assignments') return { data: { coach_id: coach.id }, error: null }
          throw new Error(`Unexpected query ${id}`)
        })()
        return request.then(resolve, reject)
      },
    }
    return builder
  }
  const dependencies: Record<string, any> = {
    supabase: { from, auth: { getUser: async () => ({ data: { user: options.noUser ? null : { id: 'user-1' } } }) } },
    router: { push: (url: string) => redirects.push(url) }, getLocalDateString: () => today,
    offsetCalendarDate, sumMealMacros, countCheckinStreak, countProteinStreak, calculateFuelScore,
    sessionStorage: { getItem: () => null }, console: { error() {} },
  }
  for (const name of ['Profile','Athlete','UserId','CoachProfile','Recommendations','RecentMeals','TodayCheckin','Stats','ShowCheckinReminder','LoadError','Loading','SummariesLoading','UnreadMessageCount','CheckinStreak','RecentCheckins']) {
    const key = name.charAt(0).toLowerCase() + name.slice(1)
    dependencies[`set${name}`] = (value: any) => { state[key] = typeof value === 'function' ? value(state[key]) : value }
  }
  const exports: any = {}
  new Function('exports', ...Object.keys(dependencies), compiled)(exports, ...Object.values(dependencies))
  return { run: exports.loadDashboard as () => Promise<void>, criticalGate, secondaryGate, started, state, redirects, writes }
}

const h = harness()
const task = h.run()
await flush()
for (const table of ['nutrition_recommendations:', 'meal_logs:id,', 'hydration_logs:', 'daily_checkins:*']) {
  assert.ok(h.started.some(query => query.startsWith(table)), `critical request starts before other reads finish: ${table}`)
}
assert.equal(h.state.loading, true)
h.criticalGate.resolve()
await flush()
assert.equal(h.state.loading, false, 'today totals render while secondary requests remain blocked')
assert.equal(h.state.stats.todayCalories, 500)
assert.equal(h.state.stats.proteinGoal, 150)
assert.equal(h.state.stats.todayWater, 35)
assert.equal(h.state.coachProfile, undefined, 'coach lookup is not on the initial display critical path')
h.secondaryGate.resolve()
await task
assert.equal(h.state.coachProfile.id, 'coach-1')
assert.equal(h.state.unreadMessageCount, 2)
assert.equal(h.state.checkinStreak, 3)
assert.equal(h.state.stats.proteinStreak, 1)
assert.equal(h.state.stats.thisWeekCheckIns, 3)
assert.equal(h.writes.length, 1)
assert.deepEqual(h.writes[0].filters, { athlete_id: 'athlete-1', date: '2026-12-02' })
assert.equal(h.writes[0].update.wellness_score, h.state.todayCheckin.wellness_score, 'the displayed same-day score matches the value persisted for coaches')
assert.equal(h.state.todayCheckin.wellness_score, calculateFuelScore({ sleep: 8, stress: 3, energy: 8, soreness: 3, hydration: 8, hunger: 3 }, null, 3), 'the view receives the unchanged wellness/streak calculation')

for (const options of [{ empty: true }, { summaryFailure: true }, { criticalError: true }]) {
  const check = harness(options)
  const result = check.run()
  check.criticalGate.resolve(); check.secondaryGate.resolve()
  await result
  if (options.criticalError) assert.equal(check.state.loadError, true)
  else assert.equal(check.state.loadError, false, 'secondary failures never replace usable dashboard with full error screen')
  if (options.empty) {
    assert.equal(check.state.stats.todayCalories, 0)
    assert.equal(check.state.stats.calorieGoal, 0)
    assert.equal(check.state.stats.todayWater, 0)
    assert.equal(check.state.stats.proteinStreak, 0)
    assert.equal(check.state.showCheckinReminder, true)
  }
}
const signedOut = harness({ noUser: true })
await signedOut.run()
assert.deepEqual(signedOut.redirects, ['/login'])
assert.equal(signedOut.started.length, 0, 'no athlete reads before validated identity')
const needsOnboarding = harness({ noAthlete: true })
await needsOnboarding.run()
assert.deepEqual(needsOnboarding.redirects, ['/athlete/onboarding'])
assert.ok(!needsOnboarding.started.some(query => query.startsWith('meal_logs:')))
const navigationSource = fs.readFileSync(new URL('../components/AthleteDashboardNavigation.tsx', import.meta.url), 'utf8')
const viewSource = fs.readFileSync(new URL('../components/AthleteDashboardView.tsx', import.meta.url), 'utf8')
assert.ok(navigationSource.includes('href={href}') && navigationSource.includes("import Link from 'next/link'"), 'responsive navigation uses prefetch-capable Next links')
assert.ok(viewSource.includes('href="/athlete/meals"') && viewSource.includes('href="/athlete/meal-assistant"'), 'primary home actions retain their existing destinations')
assert.ok(source.includes("dynamicImport(() => import('@/components/ChatPanel')"), 'chat loads on demand')
console.log('Athlete dashboard performance guardrails passed: parallel requests, progressive first render, totals, local dates, streaks, scoped writes, errors, redirects, coalesced refreshes.')
