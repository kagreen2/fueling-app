import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  loadAdminCore, loadAdminInsights,
  type AdminReadOptions,
} from '../lib/performance/admin-data.ts'

// Offline only: no network, credentials, auth, writes, browser or database access.
type Operation = { method: string; args: unknown[] }
type Query = { table: string; operations: Operation[] }
type Row = Record<string, unknown>
type Result = { data: Row[] | null; error: { message: string } | null }
function mockClient(
  run: (query: Query) => Result | Promise<Result>,
  construct?: (table: string) => void,
) {
  const queries: Query[] = []
  const client = {
    from(table: string) {
      construct?.(table)
      const query: Query = { table, operations: [] }
      const builder: unknown = new Proxy({}, {
        get(_target, method) {
          if (method === 'then') {
            return (resolve: (value: Result) => unknown, reject: (error: unknown) => unknown) => {
              queries.push(query)
              return Promise.resolve().then(() => run(query)).then(resolve, reject)
            }
          }
          return (...args: unknown[]) => {
            query.operations.push({ method: String(method), args })
            return builder
          }
        },
      })
      return builder
    },
  } as unknown as SupabaseClient
  return { client, queries }
}
function rows(data: Row[] = []): Result { return { data, error: null } }
function failure(message = 'RLS read failed'): Result { return { data: null, error: { message } } }
function gate<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail })
  return { promise, resolve, reject }
}
const tick = () => new Promise(resolve => setImmediate(resolve))
function options(): AdminReadOptions {
  return { signal: new AbortController().signal, isCurrent: () => true }
}
function op(query: Query, method: string, column?: string) {
  return query.operations.find(item => item.method === method && (column === undefined || item.args[0] === column))
}
const coreTables = ['profiles', 'teams', 'team_members', 'athletes', 'athlete_coach_assignments']
const insightTables = ['nutrition_recommendations', 'meal_logs', 'daily_checkins', 'admin_settings', 'supplements', 'subscriptions']
const coreFields = ['profiles', 'teams', 'teamMembers', 'athletes', 'coachAssignments'] as const
const insightFields = ['nutritionRecs', 'mealLogs', 'checkins', 'settings', 'pendingSupplements', 'pastDueSubscriptions'] as const

const expectedColumns: Record<string, string> = {
  profiles: 'id, full_name, email, phone, role, subscription_status, created_at',
  teams: 'id, name, sport, invite_code, coach_id, created_at',
  team_members: 'team_id, athlete_id',
  athletes: 'id, profile_id, sport, position, weight_lbs, goal_phase, season_phase',
  athlete_coach_assignments: 'id, athlete_id, coach_id',
  nutrition_recommendations: 'athlete_id, daily_calories, daily_protein_g, daily_carbs_g, daily_fat_g',
  meal_logs: 'id, athlete_id, date, calories, protein',
  daily_checkins: 'athlete_id, date, energy, stress, soreness, sleep_hours, hydration_status',
  admin_settings: 'setting_key, setting_value',
  supplements: 'id, athlete_id',
  subscriptions: 'id, athlete_id, status, updated_at, created_at',
}

test('all five core queries start concurrently and return without waiting for insights', async () => {
  const coreGate = gate<Result>()
  const insightsGate = gate<Result>()
  const mock = mockClient(query => coreTables.includes(query.table) ? coreGate.promise : insightsGate.promise)
  const readOptions = options()
  let insightsFinished = false
  const corePromise = loadAdminCore(mock.client, readOptions)
  const insightsPromise = loadAdminInsights(mock.client, readOptions).then(result => {
    insightsFinished = true
    return result
  })
  await tick()
  assert.deepEqual(mock.queries.map(query => query.table), [...coreTables, ...insightTables])
  assert.equal(insightsFinished, false)
  coreGate.resolve(rows())
  const core = await corePromise
  assert.ok(core)
  for (const field of coreFields) assert.deepEqual(core[field], [])
  assert.equal(insightsFinished, false)
  insightsGate.resolve(rows())
  const insights = await insightsPromise
  assert.ok(insights)
  for (const field of insightFields) assert.deepEqual(insights[field], [])
  assert.deepEqual(insights.failedSections, [])
})

test('every query uses the exact minimal projection, caller signal and existing filters/orders/caps', async () => {
  const mock = mockClient(() => rows())
  const readOptions = options()
  await Promise.all([loadAdminCore(mock.client, readOptions), loadAdminInsights(mock.client, readOptions)])
  assert.equal(mock.queries.length, 11)
  const allowedMethods = new Set(['select', 'order', 'eq', 'limit', 'abortSignal', 'returns'])
  for (const query of mock.queries) {
    assert.deepEqual(op(query, 'select')?.args, [expectedColumns[query.table]])
    assert.equal(String(op(query, 'select')?.args[0]).includes('*'), false)
    assert.deepEqual(op(query, 'abortSignal')?.args, [readOptions.signal])
    assert.ok(query.operations.every(operation => allowedMethods.has(operation.method)))
    if (query.table === 'meal_logs' || query.table === 'daily_checkins') {
      assert.deepEqual(op(query, 'limit')?.args, [200])
      assert.deepEqual(op(query, 'order')?.args, ['date', { ascending: false }])
    } else {
      assert.equal(op(query, 'limit'), undefined)
    }
    if (query.table === 'profiles') assert.deepEqual(op(query, 'order')?.args, ['created_at', { ascending: false }])
    if (query.table === 'teams') assert.deepEqual(op(query, 'order')?.args, ['name'])
    if (query.table === 'supplements') {
      assert.deepEqual(op(query, 'eq')?.args, ['status', 'pending'])
      assert.deepEqual(op(query, 'order')?.args, ['created_at', { ascending: false }])
    } else if (query.table === 'subscriptions') {
      assert.deepEqual(op(query, 'eq')?.args, ['status', 'past_due'])
      assert.equal(op(query, 'order'), undefined)
    } else {
      assert.equal(op(query, 'eq'), undefined)
    }
  }
})

test('core preserves all profile/team/membership/assignment rows but only athlete/member athlete records', async () => {
  const profiles = [
    { id: 'p-athlete', role: 'athlete', full_name: 'Athlete', email: 'athlete@example.invalid' },
    { id: 'p-member', role: 'member', full_name: 'Member', email: 'member@example.invalid' },
    { id: 'p-coach', role: 'coach', full_name: 'Coach', email: 'coach@example.invalid' },
    { id: 'p-admin', role: 'super_admin', full_name: 'Admin', email: 'admin@example.invalid' },
  ]
  const athletes = [...profiles.map(profile => ({ id: `a-${profile.id}`, profile_id: profile.id })), { id: 'orphan', profile_id: 'missing' }]
  const teams = [{ id: 't-1' }]
  const teamMembers = [{ team_id: 't-1', athlete_id: 'a-p-athlete' }, { team_id: 't-2', athlete_id: 'a-p-athlete' }]
  const coachAssignments = [{ id: 'assignment', athlete_id: 'a-p-athlete', coach_id: 'p-coach' }]
  const data: Record<string, Row[]> = { profiles, athletes, teams, team_members: teamMembers, athlete_coach_assignments: coachAssignments }
  const mock = mockClient(query => rows(data[query.table]))
  const result = await loadAdminCore(mock.client, options())
  assert.ok(result)
  assert.deepEqual(result.profiles, profiles)
  assert.deepEqual(result.teams, teams)
  assert.deepEqual(result.teamMembers, teamMembers)
  assert.deepEqual(result.coachAssignments, coachAssignments)
  assert.deepEqual(result.athletes, athletes.slice(0, 2))
})

test('insights preserve rows, valid empty arrays and successful null-data responses without reporting failure', async () => {
  const settings = [{ setting_key: 'allow_coach_recommendation_adjustments', setting_value: 'true' }]
  const supplements = [{ id: 'supplement', athlete_id: 'athlete' }]
  const subscriptions = [{ id: 'subscription', athlete_id: 'athlete', status: 'past_due', updated_at: null, created_at: '2026-12-01' }]
  const mock = mockClient(query => {
    if (query.table === 'admin_settings') return rows(settings)
    if (query.table === 'supplements') return rows(supplements)
    if (query.table === 'subscriptions') return rows(subscriptions)
    if (query.table === 'nutrition_recommendations') return { data: null, error: null }
    return rows()
  })
  const result = await loadAdminInsights(mock.client, options())
  assert.ok(result)
  assert.deepEqual(result.nutritionRecs, [])
  assert.deepEqual(result.mealLogs, [])
  assert.deepEqual(result.checkins, [])
  assert.deepEqual(result.settings, settings)
  assert.deepEqual(result.pendingSupplements, supplements)
  assert.deepEqual(result.pastDueSubscriptions, subscriptions)
  assert.deepEqual(result.failedSections, [])
})

test('genuine required-query errors and rejected requests throw instead of returning an incomplete core', async () => {
  for (const table of coreTables) {
    const mock = mockClient(query => query.table === table ? failure(`${table} failed`) : rows())
    await assert.rejects(loadAdminCore(mock.client, options()), new RegExp(`${table} failed`))
    assert.equal(mock.queries.length, 5)
  }
  const mock = mockClient(query => query.table === 'teams' ? Promise.reject(new Error('network rejected')) : rows())
  await assert.rejects(loadAdminCore(mock.client, options()), /network rejected/)
})

test('optional query errors, rejected requests and synchronous construction exceptions do not hide successful siblings', async () => {
  const settings = [{ setting_key: 'allow_coach_recommendation_adjustments', setting_value: true }]
  const mock = mockClient(query => {
    if (query.table === 'nutrition_recommendations') return failure('recommendations unavailable')
    if (query.table === 'meal_logs') return Promise.reject(new Error('network rejected'))
    if (query.table === 'admin_settings') return rows(settings)
    return rows()
  }, table => {
    if (table === 'daily_checkins') throw new Error('construction failed')
  })
  const result = await loadAdminInsights(mock.client, options())
  assert.ok(result)
  assert.equal(result.nutritionRecs, null)
  assert.equal(result.mealLogs, null)
  assert.equal(result.checkins, null)
  assert.deepEqual(result.settings, settings)
  assert.deepEqual(result.pendingSupplements, [])
  assert.deepEqual(result.pastDueSubscriptions, [])
  assert.deepEqual(result.failedSections, ['nutritionRecs', 'mealLogs', 'checkins'])
  assert.deepEqual(mock.queries.map(query => query.table), insightTables.filter(table => table !== 'daily_checkins'))
})

test('each optional field reports its own failure distinctly from a valid empty field', async () => {
  for (const [index, table] of insightTables.entries()) {
    const mock = mockClient(query => query.table === table ? failure() : rows())
    const result = await loadAdminInsights(mock.client, options())
    assert.ok(result)
    assert.deepEqual(result.failedSections, [insightFields[index]])
    for (const [fieldIndex, field] of insightFields.entries()) {
      assert.deepEqual(result[field], fieldIndex === index ? null : [])
    }
  }
})

test('insight failure does not finish the batch before slower successful sections settle', async () => {
  const settingsGate = gate<Result>()
  const mock = mockClient(query => {
    if (query.table === 'meal_logs') return Promise.reject(new Error('failed first'))
    if (query.table === 'admin_settings') return settingsGate.promise
    return rows()
  })
  let finished = false
  const pending = loadAdminInsights(mock.client, options()).then(result => { finished = true; return result })
  await tick()
  assert.equal(mock.queries.length, 6)
  assert.equal(finished, false)
  settingsGate.resolve(rows([{ setting_key: 'allow_coach_recommendation_adjustments', setting_value: false }]))
  const result = await pending
  assert.ok(result)
  assert.deepEqual(result.failedSections, ['mealLogs'])
  assert.equal(result.settings?.length, 1)
})

for (const [name, load] of [['core', loadAdminCore], ['insights', loadAdminInsights]] as const) {
  test(`${name}: an already aborted or stale lifetime issues no queries`, async () => {
    const mock = mockClient(() => { throw new Error('must not query') })
    const controller = new AbortController()
    controller.abort()
    assert.equal(await load(mock.client, { signal: controller.signal, isCurrent: () => true }), null)
    assert.equal(await load(mock.client, { signal: new AbortController().signal, isCurrent: () => false }), null)
    assert.equal(mock.queries.length, 0)
  })

  test(`${name}: late success, query errors and rejected requests are discarded on abort or staleness`, async () => {
    for (const cancellation of ['abort', 'stale']) {
      for (const outcome of ['success', 'query-error', 'rejection']) {
        const responseGate = gate<Result>()
        const controller = new AbortController()
        let current = true
        const mock = mockClient(() => responseGate.promise)
        const pending = load(mock.client, { signal: controller.signal, isCurrent: () => current })
        await tick()
        assert.equal(mock.queries.length, name === 'core' ? 5 : 6)
        if (cancellation === 'abort') controller.abort()
        else current = false
        if (outcome === 'rejection') responseGate.reject(new Error('late rejection'))
        else responseGate.resolve(outcome === 'query-error' ? failure('late error') : rows([{ id: 'obsolete' }]))
        assert.equal(await pending, null, `${cancellation}: ${outcome}`)
      }
    }
  })
}

test('separate clients and repeated invocations do not share cached directory or insight data', async () => {
  const first = mockClient(query => rows(query.table === 'profiles' ? [{ id: 'first', role: 'athlete' }]
    : query.table === 'admin_settings' ? [{ setting_key: 'first', setting_value: true }] : []))
  const second = mockClient(query => rows(query.table === 'profiles' ? [{ id: 'second', role: 'member' }]
    : query.table === 'admin_settings' ? [{ setting_key: 'second', setting_value: false }] : []))
  const [firstCore, secondCore, firstInsights, secondInsights] = await Promise.all([
    loadAdminCore(first.client, options()), loadAdminCore(second.client, options()),
    loadAdminInsights(first.client, options()), loadAdminInsights(second.client, options()),
  ])
  assert.equal(firstCore?.profiles[0].id, 'first')
  assert.equal(secondCore?.profiles[0].id, 'second')
  assert.equal(firstInsights?.settings?.[0].setting_key, 'first')
  assert.equal(secondInsights?.settings?.[0].setting_key, 'second')
  await Promise.all([loadAdminCore(first.client, options()), loadAdminInsights(first.client, options())])
  assert.equal(first.queries.length, 22)
  assert.equal(second.queries.length, 11)
})
