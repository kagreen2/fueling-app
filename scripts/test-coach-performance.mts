import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  buildCoachConversations, getCoachDateRange, groupCoachRowsByAthlete,
  loadCoachInbox, loadCoachPendingSupplements, loadCoachRangeData,
  loadCoachRecommendations, loadCoachRoster, loadCoachUnread,
  mergeCoachMemberships, readAllCoachRows, readScopedCoachRows,
  type CoachAthlete, type CoachChatSummaryRow, type CoachPageResult,
} from '../lib/performance/coach-data.ts'

// No network, auth credentials, writes, browser or database are used by this suite.
type Operation = { method: string; args: unknown[] }
type Query = { table: string; operations: Operation[] }
type Row = Record<string, unknown>
function mockClient(run: (query: Query) => Promise<CoachPageResult<Row>> | CoachPageResult<Row>) {
  const queries: Query[] = []
  const client = {
    from(table: string) {
      const query: Query = { table, operations: [] }
      const builder: unknown = new Proxy({}, {
        get(_target, method) {
          if (method === 'then') {
            return (resolve: (value: CoachPageResult<Row>) => unknown, reject: (error: unknown) => unknown) => {
              queries.push(query)
              return Promise.resolve().then(() => run(query)).then(resolve, reject)
            }
          }
          return (...args: unknown[]) => { query.operations.push({ method: String(method), args }); return builder }
        },
      })
      return builder
    },
  } as unknown as SupabaseClient
  return { client, queries }
}
const tick = () => new Promise(resolve => setImmediate(resolve))
function gate<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}
function op(query: Query, method: string, column?: string) {
  return query.operations.find(item => item.method === method && (column === undefined || item.args[0] === column))
}
function rows(data: Row[]): CoachPageResult<Row> { return { data, error: null, count: data.length } }
function athlete(id: string): CoachAthlete {
  return {
    id, profile_id: `profile-${id}`, sport: null, position: null, weight_lbs: null,
    goal_phase: null, season_phase: null, user_type: 'athlete', activity_level: null,
    training_style: null, created_at: null, profile: { full_name: id, email: `${id}@example.invalid` },
  }
}

test('pagination crosses server caps without skipping rows and avoids a final request with an exact count', async () => {
  const source = Array.from({ length: 1203 }, (_, id) => ({ id }))
  const offsets: number[] = []
  const result = await readAllCoachRows((from, to) => {
    offsets.push(from)
    assert.equal(to - from + 1, 500)
    return Promise.resolve({ data: source.slice(from, from + 137), error: null, count: from === 0 ? source.length : null })
  })
  assert.deepEqual(result, source)
  assert.deepEqual(offsets, [0, 137, 274, 411, 548, 685, 822, 959, 1096])
})

test('pagination works without counts, propagates partial failures and rejects invalid sizes', async () => {
  const source = [{ id: 1 }, { id: 2 }, { id: 3 }]
  const offsets: number[] = []
  const result = await readAllCoachRows(from => {
    offsets.push(from)
    return Promise.resolve({ data: source.slice(from, from + 2), error: null })
  })
  assert.deepEqual(result, source)
  assert.deepEqual(offsets, [0, 2, 3])
  await assert.rejects(readAllCoachRows(from => Promise.resolve(from === 0
    ? { data: source, error: null }
    : { data: null, error: { message: 'RLS read failed' } })), /RLS read failed/)
  await assert.rejects(readAllCoachRows(() => Promise.resolve({ data: [], error: null }), {}, 0), /Invalid coach page size/)
})

test('a canceled or obsolete read returns no partial dataset and issues no extra page', async () => {
  let current = true
  let calls = 0
  const result = await readAllCoachRows(() => {
    calls++
    current = false
    return Promise.resolve({ data: [{ id: 1 }], error: null })
  }, { isCurrent: () => current })
  assert.equal(result, null)
  assert.equal(calls, 1)
  const controller = new AbortController()
  controller.abort()
  assert.equal(await readAllCoachRows(() => { throw new Error('Must not query') }, { signal: controller.signal }), null)
})

test('scoped requests deduplicate IDs, bound chunks/concurrency and never query empty scopes', async () => {
  assert.deepEqual(await readScopedCoachRows([], () => { throw new Error('Unfiltered query') }), [])
  const ids = Array.from({ length: 375 }, (_, i) => `athlete-${i}`)
  let active = 0
  let peak = 0
  const seen: string[][] = []
  const result = await readScopedCoachRows([...ids, ...ids], async (chunk, from, to) => {
    assert.equal(from, 0)
    assert.equal(to, 499)
    assert.ok(chunk.length <= 100)
    seen.push(chunk)
    active++
    peak = Math.max(peak, active)
    await tick()
    active--
    return { data: chunk.map(id => ({ id })), error: null, count: chunk.length }
  })
  assert.equal(peak, 3)
  assert.deepEqual(seen.map(chunk => chunk.length), [100, 100, 100, 75])
  assert.deepEqual(result, ids.map(id => ({ id })))
})

test('a failed scope stops additional chunks and cannot masquerade as complete results', async () => {
  let calls = 0
  await assert.rejects(readScopedCoachRows(Array.from({ length: 10 }, (_, i) => `${i}`), () => {
    calls++
    return Promise.resolve({ data: null, error: { message: 'scope failed' } })
  }, {}, 1, 1), /scope failed/)
  assert.equal(calls, 1)
})

test('membership merging preserves every team, de-duplicates assignments and skips inaccessible joins', () => {
  const result = mergeCoachMemberships([
    { athlete_id: 'a', team_id: 'team-1', athlete: athlete('a') },
    { athlete_id: 'a', team_id: 'team-2', athlete: athlete('a') },
    { athlete_id: 'a', team_id: 'team-1', athlete: athlete('a') },
    { athlete_id: 'hidden', team_id: 'team-1', athlete: null },
  ], [
    { athlete_id: 'a', athlete: athlete('a') },
    { athlete_id: 'b', athlete: athlete('b') },
    { athlete_id: 'b', athlete: athlete('b') },
    { athlete_id: 'hidden', athlete: null },
  ])
  assert.equal(result.length, 2)
  assert.deepEqual(result[0].team_ids, ['team-1', 'team-2'])
  assert.deepEqual(result[1].team_ids, ['direct_assignment'])
  assert.equal(result.filter(member => member.team_ids.includes('team-2')).length, 1)
})

test('coach roster starts teams and assignments together and membership does not wait on assignments', async () => {
  const assignmentGate = gate<CoachPageResult<Row>>()
  const mock = mockClient(query => {
    if (query.table === 'athlete_coach_assignments') return assignmentGate.promise
    if (query.table === 'teams') return rows([{ id: 'team-1', name: 'First', sport: null, invite_code: 'example' }])
    assert.equal(query.table, 'team_members')
    return rows([{ athlete_id: 'a', team_id: 'team-1', athlete: athlete('a') }])
  })
  const pending = loadCoachRoster(mock.client, 'coach-1', false)
  await tick()
  assert.deepEqual(mock.queries.map(query => query.table), ['teams', 'athlete_coach_assignments', 'team_members'])
  for (const query of mock.queries.filter(query => query.table !== 'team_members')) {
    assert.deepEqual(op(query, 'eq', 'coach_id')?.args, ['coach_id', 'coach-1'])
    assert.ok(op(query, 'range'))
    assert.ok(op(query, 'order'))
  }
  assert.deepEqual(op(mock.queries[2], 'in')?.args, ['team_id', ['team-1']])
  assignmentGate.resolve(rows([{ athlete_id: 'b', athlete: athlete('b') }]))
  const result = await pending
  assert.deepEqual(result?.athleteIds, ['a', 'b'])
  assert.equal(result?.teamNames.direct_assignment, 'Direct Assignment')
})

test('admin roster remains RLS-bound without a coach restriction; direct-only rosters do not query all members', async () => {
  const mock = mockClient(query => query.table === 'teams' ? rows([]) : rows([{ athlete_id: 'b', athlete: athlete('b') }]))
  const result = await loadCoachRoster(mock.client, 'admin-1', true)
  assert.deepEqual(result?.athleteIds, ['b'])
  assert.deepEqual(result?.teams, [])
  assert.equal(mock.queries.some(query => query.table === 'team_members'), false)
  assert.equal(mock.queries.some(query => op(query, 'eq', 'coach_id')), false)
  for (const query of mock.queries) assert.ok(op(query, 'range'))
})

test('custom historical ranges include wellness history and preset selection ignores old custom dates', () => {
  const now = new Date('2026-12-02T12:00:00')
  const custom = getCoachDateRange(1, true, '2026-08-01', '2026-08-04', now)
  assert.equal(custom.wellnessStartStr, '2026-08-01')
  assert.equal(custom.effectiveRangeDays, 4)
  assert.equal(custom.effectiveEndStr, '2026-08-04')
  assert.equal(custom.singleDay, false)
  const today = getCoachDateRange(1, false, '2026-08-01', '2026-08-04', now)
  assert.equal(today.rangeStartStr, '2026-12-02')
  assert.equal(today.effectiveEndStr, '2026-12-02')
  assert.equal(today.singleDay, true)
  const seven = getCoachDateRange(7, false, '', '', now)
  assert.equal(seven.rangeStartStr, '2026-11-25') // Existing preset window semantics preserved.
  assert.equal(seven.wellnessStartStr, '2026-11-18')
  assert.throws(() => getCoachDateRange(1, true, '2026-08-05', '2026-08-01', now), /valid date range/)
})

test('meal/wellness range reads start in parallel with bounded, explicitly scoped projections', async () => {
  const mealGate = gate<CoachPageResult<Row>>()
  const wellnessGate = gate<CoachPageResult<Row>>()
  const mock = mockClient(query => query.table === 'coach_meal_summary' ? mealGate.promise : wellnessGate.promise)
  const range = getCoachDateRange(1, false, '', '', new Date('2026-12-02T12:00:00'))
  const pending = loadCoachRangeData(mock.client, ['a'], range)
  await tick()
  assert.deepEqual(mock.queries.map(query => query.table), ['coach_meal_summary', 'coach_wellness_summary'])
  for (const query of mock.queries) {
    assert.deepEqual(op(query, 'in')?.args, ['athlete_id', ['a']])
    assert.ok(op(query, 'gte', 'date'))
    assert.deepEqual(op(query, 'lte', 'date')?.args, ['date', '2026-12-02'])
    assert.ok(op(query, 'range'))
    assert.ok(op(query, 'abortSignal'))
    assert.equal(String(op(query, 'select')?.args[0]).includes('*'), false)
  }
  mealGate.resolve(rows([]))
  wellnessGate.resolve(rows([]))
  assert.equal((await pending)?.range.effectiveEndStr, '2026-12-02')
})

test('target and pending-supplement requests are chunked and carry only the necessary columns', async () => {
  const mock = mockClient(() => rows([]))
  const ids = Array.from({ length: 205 }, (_, i) => `athlete-${i}`)
  await Promise.all([
    loadCoachRecommendations(mock.client, ids),
    loadCoachPendingSupplements(mock.client, ids),
  ])
  assert.equal(mock.queries.length, 6)
  for (const query of mock.queries) {
    assert.ok((op(query, 'in')?.args[1] as string[]).length <= 100)
    assert.ok(op(query, 'range'))
    assert.equal(String(op(query, 'select')?.args[0]).includes('*'), false)
    if (query.table === 'supplements') {
      assert.equal(op(query, 'select')?.args[0], 'id, athlete_id')
      assert.deepEqual(op(query, 'eq', 'status')?.args, ['status', 'pending'])
    }
  }
})

test('unread badge reads every page while recent inbox stays capped at 100 messages', async () => {
  const unread = Array.from({ length: 1205 }, (_, i) => ({ id: `message-${i}`, athlete_id: 'a' }))
  const mock = mockClient(query => {
    if (op(query, 'limit')) return rows([])
    const [from] = op(query, 'range')!.args as number[]
    return { data: unread.slice(from, from + 200), error: null, count: from === 0 ? unread.length : null }
  })
  const [allUnread] = await Promise.all([loadCoachUnread(mock.client, 'coach-1'), loadCoachInbox(mock.client, 'coach-1')])
  assert.equal(allUnread?.length, 1205)
  const inboxQuery = mock.queries.find(query => op(query, 'limit'))!
  assert.deepEqual(op(inboxQuery, 'limit')?.args, [100])
  assert.deepEqual(op(inboxQuery, 'or')?.args, ['receiver_id.eq.coach-1,sender_id.eq.coach-1'])
  for (const query of mock.queries.filter(query => !op(query, 'limit'))) {
    assert.deepEqual(op(query, 'eq', 'receiver_id')?.args, ['receiver_id', 'coach-1'])
    assert.deepEqual(op(query, 'eq', 'read')?.args, ['read', false])
  }
})

test('conversation folding retains latest preview and exact unread totals even outside the preview window', () => {
  const messages: CoachChatSummaryRow[] = [
    { athlete_id: 'a', message: 'latest', created_at: '2026-12-02T12:00:00Z', receiver_id: 'a', read: true },
    { athlete_id: 'b', message: 'reply', created_at: '2026-12-02T11:00:00Z', receiver_id: 'coach', read: false },
    { athlete_id: 'a', message: 'older', created_at: '2026-12-01T12:00:00Z', receiver_id: 'coach', read: false },
  ]
  const unread = Array.from({ length: 105 }, (_, i) => ({ id: String(i), athlete_id: 'a' }))
  const result = buildCoachConversations(messages, unread, new Map([['a', 'Athlete A']]))
  assert.equal(result.length, 2)
  assert.equal(result[0].last_message, 'latest')
  assert.equal(result[0].athlete_name, 'Athlete A')
  assert.equal(result[0].unread_count, 105)
  assert.equal(result[0].total_count, 2)
  assert.equal(result[1].athlete_name, 'Unknown')
  assert.equal(groupCoachRowsByAthlete(messages).get('a')?.length, 2)
})

test('separate clients cannot reuse another coach roster or query scope', async () => {
  const first = mockClient(query => query.table === 'teams' ? rows([]) : rows([{ athlete_id: 'a', athlete: athlete('a') }]))
  const second = mockClient(query => query.table === 'teams' ? rows([]) : rows([{ athlete_id: 'b', athlete: athlete('b') }]))
  const [one, two] = await Promise.all([loadCoachRoster(first.client, 'coach-a', false), loadCoachRoster(second.client, 'coach-b', false)])
  assert.deepEqual(one?.athleteIds, ['a'])
  assert.deepEqual(two?.athleteIds, ['b'])
  for (const query of first.queries) assert.deepEqual(op(query, 'eq', 'coach_id')?.args, ['coach_id', 'coach-a'])
  for (const query of second.queries) assert.deepEqual(op(query, 'eq', 'coach_id')?.args, ['coach_id', 'coach-b'])
})

test('dashboard wiring preserves guards, independently refreshes ranges and never blocks core rendering on optional data', () => {
  const source = readFileSync(new URL('../app/coach/dashboard/page.tsx', import.meta.url), 'utf8')
  const effectStart = source.indexOf('// Roster/identity')
  const effectEnd = source.indexOf('}, [supabase, router, refreshVersion])', effectStart)
  const bootstrap = source.slice(effectStart, effectEnd)
  const guard = bootstrap.indexOf("!['coach', 'super_admin', 'admin'].includes(profile.role)")
  assert.ok(guard > 0)
  assert.ok(bootstrap.indexOf('await supabase.auth.getUser()') < guard)
  assert.ok(bootstrap.indexOf('loadCoachRoster(supabase') > guard)
  assert.ok(bootstrap.indexOf('loadCoachUnread(supabase') > guard)
  assert.ok(bootstrap.includes('setLoading(false)'))
  assert.ok(bootstrap.includes('void Promise.all([supplementsPromise, conversationsPromise, schedulesPromise])'))
  assert.ok(!bootstrap.includes('await loadCoachRangeData'))
  assert.ok(source.includes('[supabase, roster, timeRange, customMode, customStart, customEnd]'))
  assert.ok(source.includes('controller.abort()'))
  assert.ok(source.includes('subscription.unsubscribe()'))
  assert.ok(source.includes('a.teamIds.includes(selectedTeam)'))
  assert.ok(source.includes("if (teams.length === 0 && athletes.length === 0)"))
  assert.ok(source.includes('<CoachMessagesWorkspace'))
  assert.ok(!source.includes(".select('*')"))
})
