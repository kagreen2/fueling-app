/**
 * Offline redesign guardrails. Run from any directory:
 *   node --experimental-strip-types scripts/test-dashboard-redesign.mts
 * Add --require-ui to fail rather than report pending concurrent UI files.
 * No production client is imported: queries/writes below are in-memory fixtures.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
import ts from 'typescript'
import { getLocalDateString } from '../lib/utils/date.ts'
import { calculateFuelScore, calculateStreakBonus, getZoneInfo } from '../lib/fuel-score.ts'
import {
  countCheckinStreak, countProteinStreak, createCoalescedTask,
  offsetCalendarDate, sumMealMacros,
} from '../lib/performance/athlete-dashboard.ts'

const pageUrl = new URL('../app/athlete/dashboard/page.tsx', import.meta.url)
const source = fs.readFileSync(pageUrl, 'utf8')
const ast = ts.createSourceFile(pageUrl.pathname, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
let passed = 0
let failed = 0
const uiSnapshots: Array<Record<string, any>> = []
async function check(name: string, run: () => void | Promise<void>) {
  try { await run(); passed++; console.log(`PASS ${name}`) }
  catch (error) { failed++; console.error(`FAIL ${name}: ${error instanceof Error ? error.message : String(error)}`) }
}
function nodes(tree: ts.Node, predicate: (node: ts.Node) => boolean): ts.Node[] {
  const matches: ts.Node[] = []
  function visit(node: ts.Node) { if (predicate(node)) matches.push(node); ts.forEachChild(node, visit) }
  visit(tree)
  return matches
}
function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>(done => { resolve = done })
  return { promise, resolve }
}
async function flush() { for (let i = 0; i < 100; i++) await Promise.resolve() }
const loaderCandidates = nodes(ast, node => ts.isFunctionDeclaration(node) && !!node.body &&
  !!node.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.AsyncKeyword) &&
  node.body.getText(ast).includes('auth.getUser') && node.body.getText(ast).includes("'athletes'") &&
  node.body.getText(ast).includes('sumMealMacros')) as ts.FunctionDeclaration[]
const loader = loaderCandidates[0]
const loaderJs = loader ? ts.transpileModule(`${loader.getText(ast)}\nexports.run = ${loader.name?.text}`, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText : ''

// Synthetic, deliberately non-round inputs distinguish real totals/targets from
// static design examples. Other athlete/date rows catch accidental missing filters.
const today = '2026-12-02'
const yesterday = '2026-12-01'
const athleteId = 'offline-athlete'
const userId = 'offline-user'
const recommendations = { daily_calories: 2345, daily_protein_g: 167, daily_carbs_g: 289, daily_fat_g: 73 }
const inputs = { sleep: 8, stress: 3, energy: 7, soreness: 4, hydration: 9, hunger: 2 }
const currentCheckin = {
  athlete_id: athleteId, date: today, wellness_score: 13,
  sleep_quality: inputs.sleep, stress: inputs.stress, energy: inputs.energy,
  soreness: inputs.soreness, hydration_status: inputs.hydration, hunger: inputs.hunger,
}
const ownMeals = [
  { id: 'offline-meal-a', meal_title: 'Fixture A', calories: 411, protein: 31, carbs: 44, fat: 12 },
  { id: 'offline-meal-b', meal_title: 'Fixture B', calories: 279, protein: 23, carbs: 30, fat: 9 },
].map(meal => ({ ...meal, athlete_id: athleteId, date: today, created_at: `${today}T12:00:00Z` }))
type Query = { table: string; selected: string; filters: Record<string, any>; write: any }
type Options = { noUser?: boolean; noAthlete?: boolean; missingTargets?: boolean; noTodayCheckin?: boolean; summaryFailure?: boolean; criticalError?: boolean }
function harness(options: Options = {}) {
  const criticalGate = deferred()
  const secondaryGate = deferred()
  const queries: Query[] = []
  const writes: Query[] = []
  const state: Record<string, any> = {
    loading: true, summariesLoading: true,
    stats: { waterGoal: 100, calorieGoal: 9999, proteinGoal: 9999, carbsGoal: 9999, fatGoal: 9999, proteinStreak: 0 },
    todayCheckin: null, recentCheckins: [],
  }
  const routes: string[] = []
  const coach = { id: 'offline-coach', full_name: 'Test Coach', email: 'offline@example.invalid' }
  const fixture: Record<string, any[]> = {
    profiles: [{ id: userId, full_name: 'Test Athlete', role: 'athlete' }, coach],
    athletes: options.noAthlete ? [] : [{ id: athleteId, profile_id: userId, created_at: '2026-10-01T12:00:00Z' }],
    nutrition_recommendations: options.missingTargets ? [] : [{ ...recommendations, athlete_id: athleteId }],
    meal_logs: [...ownMeals,
      { id: 'other-athlete-meal', athlete_id: 'other-athlete', date: today, calories: 5000, protein: 500 },
      { id: 'yesterday-meal', athlete_id: athleteId, date: yesterday, calories: 999, protein: 167 },
    ],
    hydration_logs: [{ athlete_id: athleteId, date: today, water_oz: 47 }, { athlete_id: 'other-athlete', date: today, water_oz: 999 }],
    daily_checkins: [
      ...(options.noTodayCheckin ? [] : [currentCheckin]),
      { athlete_id: athleteId, date: yesterday, wellness_score: 99 },
      { athlete_id: 'other-athlete', date: today, wellness_score: 100 },
      { athlete_id: athleteId, date: '2026-12-03', wellness_score: 100 },
    ],
    athlete_coach_assignments: [{ athlete_id: athleteId, coach_id: coach.id }],
    chat_messages: [{ id: 'offline-message', receiver_id: userId, read: false }],
  }
  function from(table: string) {
    let selected = ''
    let single = false
    let write: any = null
    let request: Promise<any> | undefined
    const filters: Record<string, any> = {}
    const builder: any = {
      select(columns: string) { selected = columns; return builder },
      eq(key: string, value: any) { filters[key] = value; return builder },
      in(key: string, value: any) { filters[`in:${key}`] = value; return builder },
      gte(key: string, value: any) { filters[`gte:${key}`] = value; return builder },
      lte(key: string, value: any) { filters[`lte:${key}`] = value; return builder },
      order() { return builder }, limit() { return builder },
      single() { single = true; return builder }, maybeSingle() { single = true; return builder },
      update(payload: any) { write = payload; return builder },
      then(resolve: any, reject: any) {
        request ??= (async () => {
          const query = { table, selected, filters: { ...filters }, write }
          queries.push(query)
          assert.ok(table in fixture, `Unexpected offline table ${table}`)
          if (write) { writes.push(query); return { error: null } }
          const isCritical = table === 'nutrition_recommendations' || filters.date === today
          if (!['profiles', 'athletes'].includes(table)) await (isCritical ? criticalGate.promise : secondaryGate.promise)
          const error = options.criticalError && table === 'meal_logs' && filters.date === today
            ? { message: 'offline critical failure' }
            : options.summaryFailure && table === 'daily_checkins' && !filters.date ? { message: 'offline summary failure' } : null
          let rows = fixture[table].filter(row => Object.entries(filters).every(([key, value]) => {
            if (key.startsWith('gte:')) return row[key.slice(4)] >= value
            if (key.startsWith('lte:')) return row[key.slice(4)] <= value
            if (key.startsWith('in:')) return value.includes(row[key.slice(3)])
            return row[key] === value
          }))
          if (table === 'daily_checkins' || table === 'meal_logs') rows = [...rows].sort((a, b) => b.date.localeCompare(a.date))
          return { data: single ? rows[0] ?? null : rows, count: rows.length, error }
        })()
        return request.then(resolve, reject)
      },
    }
    return builder
  }
  const dependencies: Record<string, any> = {
    supabase: { from, auth: { getUser: async () => ({ data: { user: options.noUser ? null : { id: userId } } }) } },
    router: { push: (route: string) => routes.push(route) },
    getLocalDateString: () => today,
    offsetCalendarDate, sumMealMacros, countCheckinStreak, countProteinStreak, calculateFuelScore,
    sessionStorage: { getItem: () => null }, console: { error() {} },
  }
  // Discover state setters rather than imposing a component/view naming scheme.
  for (const node of nodes(ast, node => ts.isVariableDeclaration(node) && ts.isArrayBindingPattern(node.name))) {
    const declaration = node as ts.VariableDeclaration
    const elements = (declaration.name as ts.ArrayBindingPattern).elements
    if (elements.length !== 2 || !ts.isBindingElement(elements[0]) || !ts.isBindingElement(elements[1])) continue
    const key = elements[0].name.getText(ast)
    const setter = elements[1].name.getText(ast)
    dependencies[setter] = (value: any) => { state[key] = typeof value === 'function' ? value(state[key]) : value }
  }
  assert.ok(loaderJs, 'Could not locate the real authenticated dashboard loader; adapt the extraction if its architecture changes')
  const exports: any = {}
  new Function('exports', ...Object.keys(dependencies), loaderJs)(exports, ...Object.values(dependencies))
  return { run: exports.run as () => Promise<void>, state, queries, writes, routes, criticalGate, secondaryGate }
}
async function complete(options: Options = {}) {
  const h = harness(options)
  const task = h.run()
  h.criticalGate.resolve(); h.secondaryGate.resolve()
  await task
  return h
}

await check('local calendar date remains correct across UTC midnight and DST', () => {
  assert.equal(getLocalDateString(new Date(2026, 0, 2, 0, 5)), '2026-01-02')
  const dateModule = new URL('../lib/utils/date.ts', import.meta.url).href
  for (const [tz, instant, expected] of [
    ['America/Chicago', '2026-12-03T04:30:00Z', '2026-12-02'],
    ['Pacific/Auckland', '2026-12-02T11:30:00Z', '2026-12-03'],
    ['America/Chicago', '2026-03-08T07:30:00Z', '2026-03-08'],
  ]) {
    const result = spawnSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e',
      `import { getLocalDateString } from ${JSON.stringify(dateModule)}; console.log(getLocalDateString(new Date(${JSON.stringify(instant)})))`],
    { env: { ...process.env, TZ: tz }, encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr)
    assert.equal(result.stdout.trim(), expected, tz)
  }
  assert.ok(nodes(loader!, node => ts.isCallExpression(node) && node.expression.getText(ast) === 'getLocalDateString' && node.arguments.length === 0).length,
    'Loader must derive today at request time with the current local-date helper')
})
await check('authoritative Fuel Score and semantic zone thresholds are unchanged', () => {
  const score = calculateFuelScore(inputs, null, 0)
  assert.equal(score, calculateFuelScore(inputs, { mealsLogged: 20, todayCalories: 9999, todayProtein: 999, calorieGoal: 10, proteinGoal: 10 }, 0),
    'Nutrition tracking does not replace the check-in wellness score')
  assert.equal(calculateFuelScore({ sleep: 10, stress: 1, energy: 10, soreness: 1, hydration: 10, hunger: 1 }, null, 14), 100)
  assert.equal(calculateFuelScore({ sleep: 1, stress: 10, energy: 1, soreness: 10, hydration: 1, hunger: 10 }), 0)
  assert.deepEqual([4, 5, 6, 7, 14].map(calculateStreakBonus), [0, 2, 3, 4, 5])
  for (const [score, label, color] of [
    [0, 'Red Flag', 'red'], [49, 'Red Flag', 'red'], [50, 'Dial It In', 'amber'], [69, 'Dial It In', 'amber'],
    [70, 'On Track', 'blue'], [84, 'On Track', 'blue'], [85, 'Locked In', 'green'], [100, 'Locked In', 'green'],
  ] as const) {
    const zone = getZoneInfo(score)
    assert.equal(zone.label, label)
    assert.ok(zone.color.includes(color), `${label} retains its semantic zone color`)
  }
})
await check('performance helpers retain totals, streaks, and fresh coalesced refreshes', async () => {
  assert.deepEqual(sumMealMacros(ownMeals), { calories: 690, protein: 54, carbs: 74, fat: 21 })
  assert.deepEqual(sumMealMacros([{ calories: null, protein: null }]), { calories: 0, protein: 0, carbs: 0, fat: 0 })
  assert.equal(offsetCalendarDate('2026-03-09', -1), '2026-03-08')
  assert.equal(countCheckinStreak([today, today, yesterday], today), 2)
  assert.equal(countCheckinStreak([yesterday], today), 0)
  assert.equal(countProteinStreak([{ date: yesterday, protein: 80 }, { date: yesterday, protein: 87 }], 167, today), 1)
  assert.equal(countProteinStreak([{ date: yesterday, protein: 999 }], 0, today), 0)
  const gate = deferred()
  let runs = 0
  let active = 0
  let maximum = 0
  const refresh = createCoalescedTask(async () => { runs++; active++; maximum = Math.max(maximum, active); if (runs === 1) await gate.promise; active-- })
  const task = refresh(); await flush()
  assert.equal(refresh(), task); assert.equal(refresh(), task)
  gate.resolve(); await task
  assert.equal(runs, 2); assert.equal(maximum, 1)
  await refresh(); assert.equal(runs, 3)
  for (const helper of ['calculateFuelScore', 'sumMealMacros', 'countCheckinStreak', 'countProteinStreak', 'createCoalescedTask']) {
    assert.ok(nodes(ast, node => ts.isCallExpression(node) && node.expression.getText(ast) === helper).length, `${helper} remains wired to the real dashboard`)
  }
})
await check('real loader authenticates before reads and scopes every athlete query', async () => {
  const h = await complete()
  for (const query of h.queries.filter(query => ['nutrition_recommendations', 'meal_logs', 'hydration_logs', 'daily_checkins', 'athlete_coach_assignments'].includes(query.table))) {
    assert.equal(query.filters.athlete_id, athleteId, `${query.table} ${query.write ? 'write' : 'read'} is athlete-scoped`)
  }
  assert.equal(h.queries.find(query => query.table === 'athletes')?.filters.profile_id, userId)
  assert.equal(h.queries.find(query => query.table === 'chat_messages')?.filters.receiver_id, userId)
  for (const table of ['meal_logs', 'hydration_logs', 'daily_checkins']) {
    assert.ok(h.queries.some(query => query.table === table && !query.write && query.filters.date === today), `${table} has a today-scoped read`)
  }
  for (const query of h.queries.filter(query => query.filters['gte:date'])) assert.equal(query.filters['lte:date'], today, 'summaries cannot use future scores/meals')
  assert.deepEqual({ calories: h.state.stats.todayCalories, protein: h.state.stats.todayProtein, carbs: h.state.stats.todayCarbs, fat: h.state.stats.todayFat }, sumMealMacros(ownMeals))
  assert.equal(h.state.stats.todayWater, 47)
  for (const [key, value] of Object.entries({ calorieGoal: 2345, proteinGoal: 167, carbsGoal: 289, fatGoal: 73 })) assert.equal(h.state.stats[key], value, `${key} comes from recommendations`)
  assert.equal(h.state.todayCheckin.date, today)
  assert.equal(h.state.todayCheckin.wellness_score, calculateFuelScore(inputs, null, 2))
  assert.ok(h.writes.every(query => query.table === 'daily_checkins' && query.filters.date === today), 'only the athlete\'s current score is persisted in the offline harness')
  const anonymous = await complete({ noUser: true })
  assert.deepEqual(anonymous.routes, ['/login']); assert.equal(anonymous.queries.length, 0)
  const unconfigured = await complete({ noAthlete: true })
  assert.deepEqual(unconfigured.routes, ['/athlete/onboarding'])
  assert.ok(!unconfigured.queries.some(query => query.table === 'meal_logs'))
})
await check('today data renders before secondary summaries; failures do not invent targets', async () => {
  const h = harness()
  const task = h.run(); await flush()
  for (const table of ['nutrition_recommendations', 'meal_logs', 'hydration_logs', 'daily_checkins']) assert.ok(h.queries.some(query => query.table === table), `${table} starts eagerly`)
  h.criticalGate.resolve(); await flush()
  assert.equal(h.state.loading, false)
  assert.equal(h.state.stats.todayCalories, 690)
  assert.equal(h.state.stats.proteinGoal, 167)
  assert.equal(h.state.coachProfile, undefined, 'coach lookup is not a prerequisite for rendering totals')
  uiSnapshots.push({ name: 'progressive first render', stats: h.state.stats, todayCheckin: h.state.todayCheckin,
    summariesLoading: h.state.summariesLoading, checkinStreak: h.state.checkinStreak ?? 0,
    expectedScore: calculateFuelScore(inputs, null, h.state.checkinStreak ?? 0) })
  h.secondaryGate.resolve(); await task
  const missing = await complete({ missingTargets: true, noTodayCheckin: true })
  for (const goal of ['calorieGoal', 'proteinGoal', 'carbsGoal', 'fatGoal']) assert.equal(missing.state.stats[goal], 0, `${goal} has no fabricated fallback`)
  assert.equal(missing.state.todayCheckin, null, 'yesterday\'s 99 must not become today\'s score')
  assert.ok((missing.state.recentCheckins ?? []).every((row: any) => row.date !== today))
  assert.equal(missing.writes.length, 0)
  const secondary = await complete({ summaryFailure: true })
  assert.equal(secondary.state.loadError, false)
  assert.equal(secondary.state.loading, false)
  uiSnapshots.push({ name: 'failed secondary summary', stats: secondary.state.stats, todayCheckin: secondary.state.todayCheckin,
    summariesLoading: secondary.state.summariesLoading, checkinStreak: secondary.state.checkinStreak ?? 0,
    expectedScore: calculateFuelScore(inputs, null, secondary.state.checkinStreak ?? 0) })
  const critical = await complete({ criticalError: true })
  assert.equal(critical.state.loadError, true)
})
await check('realtime subscription stays athlete-filtered and cleans up', () => {
  const effect = nodes(ast, node => ts.isCallExpression(node) && node.expression.getText(ast) === 'useEffect' &&
    node.arguments[0]?.getText(ast).includes('postgres_changes'))[0] as ts.CallExpression | undefined
  assert.ok(effect, 'Athlete meal realtime effect remains present')
  const js = ts.transpileModule(`exports.effect = ${effect.arguments[0].getText(ast)}`, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText
  function run(id?: string) {
    const subscriptions: any[] = []
    const listeners: string[] = []
    let removed = 0
    let unsubscribed = 0
    let reloads = 0
    const channel: any = {
      on(event: string, filter: any, callback: () => void) { subscriptions.push({ event, filter, callback }); return channel },
      subscribe() { return channel }, unsubscribe() { unsubscribed++ },
    }
    const deps = {
      athlete: id ? { id } : null,
      supabase: { channel: () => channel }, debouncedReload: () => { reloads++ },
      document: { visibilityState: 'visible', addEventListener: (name: string) => listeners.push(name), removeEventListener: () => { removed++ } },
      window: { addEventListener: (name: string) => listeners.push(name), removeEventListener: () => { removed++ } },
      reloadTimeoutRef: { current: null }, clearTimeout() {},
    }
    const exports: any = {}
    new Function('exports', ...Object.keys(deps), js)(exports, ...Object.values(deps))
    const cleanup = exports.effect()
    if (id) {
      assert.equal(subscriptions.length, 1)
      assert.equal(subscriptions[0].event, 'postgres_changes')
      assert.equal(subscriptions[0].filter.table, 'meal_logs')
      assert.equal(subscriptions[0].filter.filter, `athlete_id=eq.${id}`)
      subscriptions[0].callback(); assert.equal(reloads, 1)
      assert.ok(listeners.includes('focus') && listeners.includes('visibilitychange'))
      cleanup(); assert.equal(unsubscribed, 1); assert.equal(removed, listeners.length)
    } else assert.equal(subscriptions.length, 0)
  }
  run(athleteId); run()
})

const viewUrl = new URL('../components/AthleteDashboardView.tsx', import.meta.url)
const renderScript = new URL('./test-dashboard-redesign-render.mts', import.meta.url)
if (!fs.existsSync(viewUrl)) {
  console.log('PENDING UI: components/AthleteDashboardView.tsx is not available yet; rerun after concurrent integration.')
  if (process.argv.includes('--require-ui')) failed++
} else if (!fs.existsSync(renderScript)) {
  console.log('PENDING UI: render checks have not been written yet.')
  if (process.argv.includes('--require-ui')) failed++
} else {
  const result = spawnSync(process.execPath, ['--experimental-strip-types', renderScript.pathname, ...process.argv.slice(2),
    `--loader-snapshots=${JSON.stringify(uiSnapshots)}`], { encoding: 'utf8' })
  process.stdout.write(result.stdout); process.stderr.write(result.stderr)
  if (result.status !== 0) failed++
}
console.log(`Dashboard redesign guardrails: ${passed} passed, ${failed} failed. All data and writes were offline fixtures.`)
if (failed) process.exitCode = 1
