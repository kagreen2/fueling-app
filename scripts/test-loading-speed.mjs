import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'

// No browser, credentials, network, timers or extra test dependencies are needed.
// Execute the current source, not copied/proposed implementations. Gates prove
// scheduling, not production latency; resolving fixtures performs no real writes.
const require = createRequire(import.meta.url)
const ts = require('typescript')
const pages = {
  profile: ['app/athlete/profile/page.tsx', 'loadProfile'],
  progress: ['app/athlete/progress/page.tsx', 'load'],
  reset: ['app/reset-password/page.tsx', 'handleSubmit'],
}
function controller(page) {
  const [file, name] = pages[page]
  const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const matches = []
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) matches.push(node.getText(tree))
    ts.forEachChild(node, visit)
  }
  visit(tree)
  assert.equal(matches.length, 1, `Exactly one current ${file}:${name}`)
  return matches[0]
}
function compile(page, dependencies) {
  const result = ts.transpileModule(`${controller(page)}\nexports.run = ${pages[page][1]}`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
    reportDiagnostics: true,
  })
  assert.deepEqual(result.diagnostics.filter(item => item.category === ts.DiagnosticCategory.Error), [])
  const exports = {}
  new Function('exports', ...Object.keys(dependencies), result.outputText)(exports, ...Object.values(dependencies))
  return exports.run
}
function deferred() {
  let resolve
  const promise = new Promise(done => { resolve = done })
  return { promise, resolve }
}
const flush = async () => { for (let i = 0; i < 90; i++) await Promise.resolve() }
const profile = { id: 'user-1', first_name: 'Alex', full_name: 'Alex Athlete' }
const athlete = {
  id: 'athlete-1', sex: 'female', cycle_tracking_enabled: true,
  last_period_start: '2026-12-01', avg_cycle_length: 28, share_cycle_with_coach: true,
}
const recs = { daily_calories: 2200, daily_protein_g: 150 }
const teams = [{ id: 'team-1', name: 'Team', sport: 'Soccer' }]
const scan = {
  id: 'scan-1', scan_date: '2026-12-01', percent_body_fat: 20,
  body_fat_mass_lbs: 30, visceral_fat_area_cm2: 10,
}
const mappedScan = { ...scan, body_fat_percent: 20, body_fat_lbs: 30, visceral_fat_level: 10 }
const initial = {
  profile: {
    setLoading: true, setProfile: null, setAthlete: null, setRecs: null,
    setCurrentTeams: [], setCycleEnabled: false, setLastPeriodStart: '',
    setAvgCycleLength: '28', setShareWithCoach: false,
  },
  progress: { setLoading: true, setScans: [], setError: null, setAthleteName: '' },
}
function loader(page, options = {}) {
  const state = structuredClone(initial[page])
  const queries = [], routes = []
  const gates = new Map((options.block || []).map(table => [table, deferred()]))
  const authGate = deferred()
  let authCalls = 0
  const data = {
    profiles: profile,
    athletes: options.noAthlete ? null : athlete,
    nutrition_recommendations: recs,
    team_members: options.emptyMemberships ? [] : [{ team_id: 'team-1' }],
    teams,
    biometric_scans: [scan],
    ...options.data,
  }
  const dependencies = {
    supabase: {
      auth: { async getUser() {
        authCalls++
        if (options.blockAuth) await authGate.promise
        return { data: { user: options.noUser ? null : { id: 'user-1' } }, error: null }
      } },
      from(table) {
        assert.ok(Object.hasOwn(data, table), `Unexpected table: ${table}`)
        const filters = []
        let request
        const builder = {}
        for (const method of ['select', 'eq', 'in', 'order', 'single']) {
          builder[method] = (...args) => { filters.push([method, ...args]); return builder }
        }
        builder.then = (resolve, reject) => {
          request ??= (async () => {
            queries.push({ table, filters })
            if (gates.has(table)) await gates.get(table).promise
            if (options.throwTable === table) throw new Error(`${table} rejected`)
            return options.errorTable === table
              ? { data: null, error: { message: `${table} denied` } }
              : { data: data[table], error: null }
          })()
          return request.then(resolve, reject)
        }
        return builder
      },
    },
    router: { push: route => routes.push(route) },
  }
  for (const setter of Object.keys(state)) dependencies[setter] = value => { state[setter] = value }
  return {
    run: compile(page, dependencies), state, queries, routes,
    authCalls: () => authCalls, releaseAuth: authGate.resolve,
    release: table => gates.get(table).resolve(),
  }
}
const query = (table, ...filters) => ({ table, filters })
const identityQueries = page => page === 'profile' ? [
  query('profiles', ['select', '*'], ['eq', 'id', 'user-1'], ['single']),
  query('athletes', ['select', '*'], ['eq', 'profile_id', 'user-1'], ['single']),
] : [
  query('profiles', ['select', 'full_name, first_name'], ['eq', 'id', 'user-1'], ['single']),
  query('athletes', ['select', 'id'], ['eq', 'profile_id', 'user-1'], ['single']),
]
const athleteQueries = [
  query('nutrition_recommendations', ['select', '*'], ['eq', 'athlete_id', 'athlete-1'], ['single']),
  query('team_members', ['select', 'team_id'], ['eq', 'athlete_id', 'athlete-1']),
]
const teamQuery = query('teams', ['select', 'id, name, sport'], ['in', 'id', ['team-1']])
const scanQuery = (id = 'athlete-1') => query('biometric_scans', ['select', '*'], ['eq', 'athlete_id', id], ['order', 'scan_date', { ascending: true }])
function expectQueries(harness, expected) {
  const sort = values => [...values].sort((a, b) => a.table.localeCompare(b.table))
  assert.deepEqual(sort(harness.queries), sort(expected), 'Identical projections, filters, ordering, single-row scopes and request counts')
  assert.equal(harness.authCalls(), 1, 'Identity validation is retained')
}
const profileState = {
  ...initial.profile, setLoading: false, setProfile: profile, setAthlete: athlete, setRecs: recs,
  setCurrentTeams: teams, setCycleEnabled: true, setLastPeriodStart: '2026-12-01', setShareWithCoach: true,
}

for (const page of ['profile', 'progress']) {
  test(`${page}: independent identity queries overlap; dependent reads and loading still wait`, async () => {
    const h = loader(page, { block: ['profiles', 'athletes'] })
    const pending = h.run()
    await flush()
    expectQueries(h, identityQueries(page))
    assert.equal(h.state.setLoading, true)
    h.release('athletes')
    await flush()
    expectQueries(h, identityQueries(page))
    assert.equal(h.state.setLoading, true)
    h.release('profiles')
    await pending
    assert.equal(h.state.setLoading, false)
  })
  test(`${page}: validated user must resolve before any private reads`, async () => {
    const h = loader(page, { blockAuth: true })
    const pending = h.run()
    await flush()
    assert.deepEqual(h.queries, [])
    assert.deepEqual(h.routes, [])
    h.releaseAuth()
    await pending
    assert.equal(h.state.setLoading, false)
  })
  test(`${page}: absent user redirects without querying or changing initial state`, async () => {
    const h = loader(page, { noUser: true })
    await h.run()
    expectQueries(h, [])
    assert.deepEqual(h.state, initial[page])
    assert.deepEqual(h.routes, ['/login'])
  })
  test(`${page}: thrown query still rejects without invented error handling or redirect`, async () => {
    const h = loader(page, { throwTable: 'athletes' })
    await assert.rejects(h.run(), /athletes rejected/)
    expectQueries(h, identityQueries(page))
    assert.equal(h.state.setLoading, true)
    assert.deepEqual(h.routes, [])
  })
}
test('profile: recommendations and memberships overlap; teams and final loading wait', async () => {
  const h = loader('profile', { block: ['nutrition_recommendations', 'team_members', 'teams'] })
  const pending = h.run()
  await flush()
  expectQueries(h, [...identityQueries('profile'), ...athleteQueries])
  assert.equal(h.state.setLoading, true)
  h.release('nutrition_recommendations')
  await flush()
  assert.ok(!h.queries.some(item => item.table === 'teams'))
  h.release('team_members')
  await flush()
  expectQueries(h, [...identityQueries('profile'), ...athleteQueries, teamQuery])
  assert.equal(h.state.setLoading, true)
  h.release('teams')
  await pending
  assert.deepEqual(h.state, profileState)
})
for (const [label, options, expectedState, expectedQueries] of [
  ['populated', {}, profileState, [...identityQueries('profile'), ...athleteQueries, teamQuery]],
  ['missing athlete', { noAthlete: true }, { ...initial.profile, setLoading: false, setProfile: profile }, identityQueries('profile')],
  ['empty memberships', { emptyMemberships: true }, { ...profileState, setCurrentTeams: [] }, [...identityQueries('profile'), ...athleteQueries]],
  ['profile error result', { errorTable: 'profiles' }, { ...profileState, setProfile: null }, [...identityQueries('profile'), ...athleteQueries, teamQuery]],
  ['athlete error result', { errorTable: 'athletes' }, { ...initial.profile, setLoading: false, setProfile: profile }, identityQueries('profile')],
  ['recommendations error result', { errorTable: 'nutrition_recommendations' }, { ...profileState, setRecs: null }, [...identityQueries('profile'), ...athleteQueries, teamQuery]],
  ['memberships error result', { errorTable: 'team_members' }, { ...profileState, setCurrentTeams: [] }, [...identityQueries('profile'), ...athleteQueries]],
  ['teams error result', { errorTable: 'teams' }, { ...profileState, setCurrentTeams: [] }, [...identityQueries('profile'), ...athleteQueries, teamQuery]],
]) {
  test(`profile: ${label} retains final state and exact query scopes`, async () => {
    const h = loader('profile', options)
    await h.run()
    expectQueries(h, expectedQueries)
    assert.deepEqual(h.state, expectedState)
    assert.deepEqual(h.routes, [])
  })
}
for (const [label, options, expectedState, id = 'athlete-1'] of [
  ['populated', {}, { setScans: [mappedScan], setAthleteName: 'Alex' }],
  ['missing athlete fallback', { noAthlete: true }, { setScans: [mappedScan], setAthleteName: 'Alex' }, 'user-1'],
  ['profile error result', { errorTable: 'profiles' }, { setScans: [mappedScan] }],
  ['athlete error result fallback', { errorTable: 'athletes' }, { setScans: [mappedScan], setAthleteName: 'Alex' }, 'user-1'],
  ['scan error result', { errorTable: 'biometric_scans' }, { setError: 'biometric_scans denied', setAthleteName: 'Alex' }],
  ['empty scans', { data: { biometric_scans: null } }, { setAthleteName: 'Alex' }],
  ['full-name fallback', { data: { profiles: { full_name: 'Alex Athlete' } } }, { setScans: [mappedScan], setAthleteName: 'Alex Athlete' }],
  ['legacy scan mapping', { data: { biometric_scans: [{ body_fat_percent: 12, body_fat_lbs: 15, visceral_fat_level: 4 }] } }, { setScans: [{ body_fat_percent: 12, body_fat_lbs: 15, visceral_fat_level: 4 }], setAthleteName: 'Alex' }],
]) {
  test(`progress: ${label} retains final state and exact query scopes`, async () => {
    const h = loader('progress', options)
    await h.run()
    expectQueries(h, [...identityQueries('progress'), scanQuery(id)])
    assert.deepEqual(h.state, { ...initial.progress, setLoading: false, ...expectedState })
    assert.deepEqual(h.routes, [])
  })
}
test('progress: scans remain pending without exposing a finished loading state', async () => {
  const h = loader('progress', { block: ['biometric_scans'] })
  const pending = h.run()
  await flush()
  expectQueries(h, [...identityQueries('progress'), scanQuery()])
  assert.equal(h.state.setAthleteName, 'Alex')
  assert.equal(h.state.setLoading, true)
  assert.deepEqual(h.state.setScans, [])
  h.release('biometric_scans')
  await pending
  assert.deepEqual(h.state.setScans, [mappedScan])
  assert.equal(h.state.setLoading, false)
})
function reset(options = {}) {
  const gate = deferred(), routes = [], updates = [], events = []
  const state = { error: '', loading: false, success: false }
  let prevented = 0
  const run = compile('reset', {
    password: options.password ?? 'valid-password', confirmPassword: options.confirmPassword ?? 'valid-password',
    supabase: { auth: { updateUser: value => { updates.push(value); return gate.promise } } },
    setError: value => { state.error = value }, setLoading: value => { state.loading = value },
    setSuccess: value => { state.success = value; events.push('success') },
    router: { push: value => { routes.push(value); events.push('redirect') } },
    setTimeout: () => assert.fail('No cosmetic redirect timer should be scheduled'),
  })
  return {
    run: () => run({ preventDefault() { prevented++ } }),
    gate, routes, updates, events, state, prevented: () => prevented,
  }
}
for (const error of [null, { message: 'Update denied' }]) {
  test(`reset: pending update never redirects; ${error ? 'error stays on page' : 'success redirects immediately after confirmation'}`, async () => {
    const h = reset()
    const pending = h.run()
    await flush()
    assert.equal(h.prevented(), 1)
    assert.deepEqual(h.updates, [{ password: 'valid-password' }])
    assert.deepEqual(h.state, { error: '', loading: true, success: false })
    assert.deepEqual(h.routes, [])
    h.gate.resolve({ error })
    await pending
    assert.deepEqual(h.state, { error: error?.message || '', loading: false, success: !error })
    assert.deepEqual(h.routes, error ? [] : ['/login'])
    assert.deepEqual(h.events, error ? [] : ['success', 'redirect'])
  })
}
for (const [label, options, message] of [
  ['short password', { password: 'short', confirmPassword: 'short' }, 'Password must be at least 6 characters'],
  ['mismatched passwords', { confirmPassword: 'different-password' }, 'Passwords do not match'],
]) {
  test(`reset: ${label} blocks updates and redirects`, async () => {
    const h = reset(options)
    await h.run()
    assert.equal(h.prevented(), 1)
    assert.deepEqual(h.updates, [])
    assert.deepEqual(h.routes, [])
    assert.deepEqual(h.state, { error: message, loading: false, success: false })
  })
}
