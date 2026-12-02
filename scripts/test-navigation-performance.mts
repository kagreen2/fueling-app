import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'

const source = fs.readFileSync(new URL('../app/athlete/layout.tsx', import.meta.url), 'utf8')
const ast = ts.createSourceFile('layout.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
let effectSource = ''
function visit(node: ts.Node) {
  if (ts.isCallExpression(node) && node.expression.getText(ast) === 'useEffect') effectSource = node.arguments[0].getText(ast)
  ts.forEachChild(node, visit)
}
visit(ast)
assert.ok(effectSource)
const compiled = ts.transpileModule(`exports.effect = ${effectSource}`, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve() }

function harness(profile: Record<string, any> | null, options: { payment?: boolean; returnedFromPayment?: boolean; noUser?: boolean; delayedUser?: boolean } = {}) {
  const state = { authorized: false, checking: true, restored: false }
  const routes: string[] = []
  const selects: string[] = []
  const intervals: Array<{ callback: () => Promise<void>; cleared: boolean }> = []
  let finishAuth!: (value: any) => void
  const delayed = new Promise(resolve => { finishAuth = resolve })
  const deps = {
    isPaymentPage: !!options.payment,
    isOnboardingWithPayment: !!options.returnedFromPayment,
    restorePwaSession: async () => { state.restored = true },
    supabase: {
      auth: { getUser: async () => options.delayedUser ? delayed : { data: { user: options.noUser ? null : { id: 'user-1' } } } },
      from: () => {
        const builder: any = {
          select: (columns: string) => { selects.push(columns); return builder },
          eq: () => builder,
          single: async () => ({ data: profile }),
        }
        return builder
      },
    },
    router: { push: (url: string) => routes.push(url) },
    setAuthorized: (value: boolean) => { state.authorized = value },
    setChecking: (value: boolean) => { state.checking = value },
    setInterval: (callback: () => Promise<void>) => { const interval = { callback, cleared: false }; intervals.push(interval); return interval },
    clearInterval: (interval: { cleared: boolean } | undefined) => { if (interval) interval.cleared = true },
    setTimeout: (callback: () => void) => { callback(); return 1 },
  }
  const exports: any = {}
  new Function('exports', ...Object.keys(deps), compiled)(exports, ...Object.values(deps))
  const cleanup = exports.effect() as () => void
  return { state, routes, selects, intervals, cleanup, finishAuth }
}

for (const [role, destination] of [['admin', '/admin'], ['super_admin', '/admin'], ['coach', '/coach/dashboard'], ['parent', '/login']]) {
  const h = harness({ role, subscription_status: 'active' })
  await flush()
  assert.deepEqual(h.routes, [destination])
  assert.equal(h.state.authorized, false)
  h.cleanup()
}
const active = harness({ role: 'athlete', subscription_status: 'active' })
await flush()
assert.equal(active.state.authorized, true)
assert.equal(active.state.checking, false)
assert.equal(active.state.restored, true, 'PWA restoration is retained before identity validation')
assert.deepEqual(active.selects, ['role, subscription_status, challenge_access_until'])
active.cleanup()
const unpaid = harness({ role: 'athlete', subscription_status: 'unpaid' })
await flush()
assert.deepEqual(unpaid.routes, ['/athlete/payment-required'])
assert.equal(unpaid.state.authorized, false)
unpaid.cleanup()
const challenge = harness({ role: 'athlete', subscription_status: 'unpaid', challenge_access_until: '2999-12-31T00:00:00Z' })
await flush()
assert.equal(challenge.state.authorized, true)
challenge.cleanup()
const expired = harness({ role: 'athlete', subscription_status: 'unpaid', challenge_access_until: '2000-01-01T00:00:00Z' })
await flush()
assert.deepEqual(expired.routes, ['/athlete/payment-required'])
expired.cleanup()
const payment = harness({ role: 'athlete', subscription_status: 'unpaid' }, { payment: true })
await flush()
assert.equal(payment.state.authorized, true)
payment.cleanup()
const callback = harness({ role: 'athlete', subscription_status: 'unpaid' }, { returnedFromPayment: true })
await flush()
assert.equal(callback.state.authorized, true, 'existing Stripe onboarding grace remains intact')
assert.equal(callback.intervals.length, 1)
callback.cleanup()
assert.equal(callback.intervals[0].cleared, true, 'payment polling stops on route change/unmount')
const abandoned = harness({ role: 'athlete', subscription_status: 'active' }, { delayedUser: true })
await flush()
abandoned.cleanup()
abandoned.finishAuth({ data: { user: { id: 'user-1' } } })
await flush()
assert.equal(abandoned.state.authorized, false, 'stale access response cannot authorize an unmounted route')
assert.equal(abandoned.selects.length, 0)
const signedOut = harness(null, { noUser: true })
await flush()
assert.deepEqual(signedOut.routes, ['/login'])
signedOut.cleanup()
for (const route of ['athlete', 'coach', 'admin']) {
  const loading = fs.readFileSync(new URL(`../app/${route}/loading.tsx`, import.meta.url), 'utf8')
  assert.ok(loading.includes('@/components/ui/RouteLoading'))
}
const loading = fs.readFileSync(new URL('../components/ui/RouteLoading.tsx', import.meta.url), 'utf8')
assert.ok(loading.includes('role="status"'))
assert.ok(loading.includes('aria-busy="true"'))
assert.ok(loading.includes('<span className="sr-only">Loading</span>'), 'loading status remains accessible without visible narration')
assert.ok(!loading.includes('Opening your next screen'), 'screen transitions do not narrate the navigation at the top')
assert.ok(loading.includes('motion-safe:animate-pulse'), 'subtle animation respects reduced-motion preferences')
assert.ok(!loading.includes('setTimeout'), 'loading feedback never adds an artificial wait')
assert.ok(!loading.includes('supabase') && !loading.includes('fetch('), 'loading shells never prefetch private athlete records')
console.log('Navigation guardrails passed: protected roles, subscriptions, challenge expiry, PWA restore, Stripe return, polling cleanup and immediate route-loading feedback.')

// Execute the actual page handlers with a delayed database response: returning
// early must never turn a failed/incomplete save into a successful dashboard visit.
function saveHarness(page: 'checkin' | 'hydration', options: { noUser?: boolean; noAthlete?: boolean } = {}) {
  const text = fs.readFileSync(new URL(`../app/athlete/${page}/page.tsx`, import.meta.url), 'utf8')
  const tree = ts.createSourceFile('page.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  let handler = ''
  function find(node: ts.Node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === 'handleSubmit') handler = node.getText(tree)
    ts.forEachChild(node, find)
  }
  find(tree)
  assert.ok(handler)
  const js = ts.transpileModule(`${handler}\nexports.submit = handleSubmit`, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText
  const state = { loading: false, saved: false, error: '' }
  const routes: string[] = []
  const filters: unknown[][] = []
  const writes: Array<{ table: string; payload: Record<string, unknown>; options: unknown }> = []
  let finishWrite!: (value: { error: null | { code: string; message: string } }) => void
  const response = new Promise(resolve => { finishWrite = resolve })
  const form = {
    bodyWeight: '155.5', sleep: 7, soreness: 3, energy: 8, hunger: 5,
    stress: 4, hydration: 8, trainingTypes: ['Strength', 'Cardio'], notes: 'Test notes',
    waterOz: 80, electrolyteOz: 20, urineColor: 2,
  }
  const deps = {
    supabase: {
      auth: { getUser: async () => ({ data: { user: options.noUser ? null : { id: 'user-1' } } }) },
      from: (table: string) => {
        const builder: any = {
          select: () => builder,
          eq: (...values: unknown[]) => { filters.push(values); return builder },
          single: async () => ({ data: options.noAthlete ? null : { id: 'athlete-1' } }),
          upsert: (payload: Record<string, unknown>, writeOptions: unknown) => { writes.push({ table, payload, options: writeOptions }); return response },
        }
        return builder
      },
    },
    router: { push: (url: string) => routes.push(url) },
    setLoading: (value: boolean) => { state.loading = value },
    setSaved: (value: boolean) => { state.saved = value },
    setError: (value: string) => { state.error = value },
    getLocalDateString: () => '2026-12-02',
    calculateCheckinScore: () => 73,
    form,
    setTimeout: () => { throw new Error('Post-save navigation must not wait on a timer') },
    window: { location: Object.freeze({ href: '' }) },
    fetch: async () => ({}),
    console: { error: () => {} },
  }
  const exports: any = {}
  new Function('exports', ...Object.keys(deps), js)(exports, ...Object.values(deps))
  return { submit: exports.submit as () => Promise<void>, state, routes, filters, writes, finishWrite }
}

for (const page of ['checkin', 'hydration'] as const) {
  const success = saveHarness(page)
  const saving = success.submit()
  await flush()
  assert.equal(success.state.loading, true)
  assert.equal(success.state.saved, false)
  assert.deepEqual(success.routes, [], `${page} stays put while the database write is pending`)
  assert.deepEqual(success.filters, [['profile_id', 'user-1']])
  assert.equal(success.writes.length, 1)
  assert.deepEqual(success.writes[0].options, { onConflict: 'athlete_id,date' })
  assert.equal(success.writes[0].payload.athlete_id, 'athlete-1')
  assert.equal(success.writes[0].payload.date, '2026-12-02')
  assert.equal(success.writes[0].table, page === 'checkin' ? 'daily_checkins' : 'hydration_logs')
  if (page === 'checkin') {
    assert.deepEqual(success.writes[0].payload, {
      athlete_id: 'athlete-1', date: '2026-12-02', body_weight_lbs: 155.5,
      sleep_hours: 7, sleep_quality: 7, soreness: 3, energy: 8, hunger: 5,
      stress: 4, hydration_status: 8, training_type: 'Strength, Cardio',
      notes: 'Test notes', wellness_score: 73,
    })
  } else {
    assert.deepEqual(success.writes[0].payload, {
      athlete_id: 'athlete-1', date: '2026-12-02', water_oz: 80,
      electrolyte_oz: 20, urine_color_self_check: 2, notes: 'Test notes',
    })
  }
  success.finishWrite({ error: null })
  await saving
  assert.equal(success.state.saved, true)
  assert.equal(success.state.loading, false)
  assert.deepEqual(success.routes, ['/athlete/dashboard'], `${page} returns immediately via the client router after success`)

  const failure = saveHarness(page)
  const failing = failure.submit()
  await flush()
  failure.finishWrite({ error: { code: '42501', message: 'policy test failure' } })
  await failing
  assert.equal(failure.state.saved, false)
  assert.equal(failure.state.loading, false)
  assert.ok(failure.state.error)
  assert.deepEqual(failure.routes, [], `${page} must never navigate away on a failed save`)

  const anonymous = saveHarness(page, { noUser: true })
  await anonymous.submit()
  assert.deepEqual(anonymous.routes, ['/login'])
  assert.equal(anonymous.writes.length, 0)
  const missingAthlete = saveHarness(page, { noAthlete: true })
  await missingAthlete.submit()
  assert.deepEqual(missingAthlete.routes, [])
  assert.equal(missingAthlete.writes.length, 0)
}
const meals = fs.readFileSync(new URL('../app/athlete/meals/page.tsx', import.meta.url), 'utf8')
assert.ok(!meals.includes("window.location.href = '/athlete/dashboard'"), 'meal completion returns to dashboard without a document reload')
const dashboard = fs.readFileSync(new URL('../app/athlete/dashboard/page.tsx', import.meta.url), 'utf8')
assert.match(dashboard, /useEffect\(\(\) => \{\s*loadData\(\)\s*\}, \[\]\)/, 'dashboard reads current data when the route mounts')
console.log('Save-to-dashboard lifecycle passed: pending writes stay put, failed writes stay visible, successful writes return without timers or hard reloads, payloads and identity checks preserved.')
